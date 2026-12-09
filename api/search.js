// KnowAhead live discovery: queries six free public sources in parallel,
// normalizes results into one shape, and ranks them by the learner's goal.

const UA = 'KnowAhead/13 (hackathon demo)';
const TIMEOUT_MS = 9000;

async function getJSON(url, headers = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json', ...headers }, signal: ctrl.signal });
    if (!r.ok) throw new Error(url.split('?')[0] + ' ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

async function getText(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: ctrl.signal });
    if (!r.ok) throw new Error(url.split('?')[0] + ' ' + r.status);
    return await r.text();
  } finally { clearTimeout(t); }
}

const clip = (s, n = 260) => {
  s = String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
};
const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const num = (n) => (n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'k' : String(n || 0));

function difficultyFrom(text, source) {
  const t = text.toLowerCase();
  if (/(beginner|introduction|intro to|getting started|tutorial|basics|for dummies|crash course|101|exercises|learn )/.test(t)) return 'Beginner';
  if (source === 'arxiv' || source === 'crossref' || /(theorem|optimi[sz]ation|benchmark|novel|framework for|we propose)/.test(t)) return 'Advanced';
  return 'Intermediate';
}

// ---------- providers ----------
async function github(q) {
  const headers = process.env.GITHUB_TOKEN ? { Authorization: 'Bearer ' + process.env.GITHUB_TOKEN } : {};
  const d = await getJSON('https://api.github.com/search/repositories?per_page=6&sort=stars&q=' + encodeURIComponent(q), headers);
  return (d.items || []).map((r) => ({
    source: 'github', title: r.full_name, url: r.html_url, domain: 'github.com/' + r.owner.login,
    meta: '★ ' + num(r.stargazers_count) + (r.language ? ' · ' + r.language : '') + ' · updated ' + (r.pushed_at || '').slice(0, 10),
    summary: clip(r.description || 'No description provided by the repository owner.'),
    resourceType: /(awesome|list|roadmap|curated)/i.test(r.name + r.description) ? 'Curated Resource List' : /(tutorial|course|exercise|learn|example|book)/i.test(r.name + r.description) ? 'Practical Coding Material' : 'Implementation / Library',
    signal: Math.log10((r.stargazers_count || 0) + 10), hasAbstract: !!r.description, topicsRaw: r.topics || [],
  }));
}

async function arxiv(q) {
  const xml = await getText('https://export.arxiv.org/api/query?max_results=5&sortBy=relevance&search_query=all:' + encodeURIComponent(q));
  const entries = xml.split('<entry>').slice(1);
  return entries.map((e) => {
    const pick = (tag) => (e.match(new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>')) || [])[1] || '';
    const authors = [...e.matchAll(/<name>([^<]+)<\/name>/g)].map((m) => m[1]);
    const id = pick('id').trim();
    return {
      source: 'arxiv', title: clip(pick('title'), 160), url: id.replace('http://', 'https://'), domain: 'arxiv.org',
      meta: (authors[0] || 'Unknown') + (authors.length > 1 ? ' et al.' : '') + ' · ' + pick('published').slice(0, 4),
      summary: clip(pick('summary')), resourceType: 'Research Paper (preprint)', signal: 2, hasAbstract: true,
    };
  });
}

async function crossref(q) {
  const d = await getJSON('https://api.crossref.org/works?rows=5&select=DOI,title,abstract,author,issued,container-title,is-referenced-by-count,type&query=' + encodeURIComponent(q));
  return (d.message?.items || []).filter((w) => w.title?.[0]).map((w) => ({
    source: 'crossref', title: clip(w.title[0], 160), url: 'https://doi.org/' + w.DOI, domain: 'doi.org/' + w.DOI,
    meta: (w.author?.[0]?.family || 'Unknown') + (w.author?.length > 1 ? ' et al.' : '') + ' · ' + (w.issued?.['date-parts']?.[0]?.[0] || 'n.d.') + ' · cited ' + num(w['is-referenced-by-count']),
    summary: w.abstract ? clip(w.abstract) : 'Metadata-only lead: Crossref has no abstract for this ' + (w.type || 'work').replace(/-/g, ' ') + (w['container-title']?.[0] ? ' in ' + w['container-title'][0] : '') + '.',
    resourceType: w.type === 'book' || w.type === 'book-chapter' ? 'Book / Chapter' : 'Peer-reviewed Publication',
    signal: Math.log10((w['is-referenced-by-count'] || 0) + 10), hasAbstract: !!w.abstract,
  }));
}

async function hn(q) {
  const d = await getJSON('https://hn.algolia.com/api/v1/search?tags=story&hitsPerPage=6&query=' + encodeURIComponent(q));
  return (d.hits || []).filter((h) => h.title).map((h) => ({
    source: 'hn', title: clip(h.title, 160), url: h.url || 'https://news.ycombinator.com/item?id=' + h.objectID,
    domain: h.url ? new URL(h.url).hostname.replace(/^www\./, '') : 'news.ycombinator.com',
    meta: num(h.points) + ' points · ' + num(h.num_comments) + ' comments · ' + (h.created_at || '').slice(0, 4),
    summary: clip(h.story_text || 'Community discussion on Hacker News with ' + (h.num_comments || 0) + ' comments. Read the thread for practitioner opinions and real-world trade-offs.'),
    resourceType: /^(show hn|ask hn)/i.test(h.title) ? h.title.split(':')[0] + ' Thread' : 'Community Discussion',
    signal: Math.log10((h.points || 0) + 10), hasAbstract: !!h.story_text, discussion: 'https://news.ycombinator.com/item?id=' + h.objectID,
  }));
}

async function guides(q) {
  const STOP = /\b(tutorials?|beginners?|for|guides?|introduction|intro|basics|how|to|the|a|an|course)\b/gi;
  const core = q.replace(STOP, ' ').replace(/\s+/g, ' ').trim() || q;
  const words = core.toLowerCase().split(' ').filter((w) => w.length > 2);
  const d = await getJSON('https://en.wikipedia.org/w/rest.php/v1/search/page?limit=5&q=' + encodeURIComponent(core));
  const OFF = /(song|album|film|band|comed|novel|television|tv series|genus|species|snake|surname|given name|disambiguation|footballer|singer|rapper|video game|troupe)/i;
  const TECH = /(software|programming|computing|computer|algorithm|learning|data|network|framework|library|language|protocol|database|model|engineering|web|cloud)/i;
  const pages = (d.pages || [])
    .filter((p) => {
      const t = (p.title + ' ' + (p.description || '')).toLowerCase();
      const hits = words.filter((w) => t.includes(w)).length;
      return hits && !OFF.test(t) && (hits === words.length || (words.length > 2 && hits >= words.length - 1 && TECH.test(t)));
    })
    .sort((a, b) => (TECH.test(b.title + ' ' + (b.description || '')) ? 1 : 0) - (TECH.test(a.title + ' ' + (a.description || '')) ? 1 : 0))
    .slice(0, 3);
  if (!pages.length) return [];
  try {
    const ex = await getJSON('https://en.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&exsentences=3&redirects=1&format=json&titles=' + encodeURIComponent(pages.map((p) => p.title).join('|')));
    const byTitle = {};
    Object.values(ex.query?.pages || {}).forEach((pg) => { if (pg.extract) byTitle[pg.title] = pg.extract; });
    pages.forEach((p) => { if (byTitle[p.title]) { p.excerpt = byTitle[p.title]; p.description = ''; } });
  } catch (e) {}
  return pages.map((p) => ({
    source: 'guides', title: p.title + ' — overview', url: 'https://en.wikipedia.org/wiki/' + encodeURIComponent(p.key), domain: 'en.wikipedia.org',
    meta: 'Encyclopedia overview', summary: clip(p.excerpt + (p.description ? ' — ' + p.description : '')),
    resourceType: 'Concept Guide', signal: 2.5, hasAbstract: true,
  }));
}

async function rss(q) {
  // DEV Community publishes every tag as an RSS feed; its JSON API gives the same articles.
  const tag = q.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(' ').filter((w) => w.length > 2).sort((a, b) => b.length - a.length)[0] || 'programming';
  const d = await getJSON('https://dev.to/api/articles?per_page=4&top=365&tag=' + encodeURIComponent(tag));
  return (d || []).map((a) => ({
    source: 'rss', title: clip(a.title, 160), url: a.url, domain: 'dev.to/' + (a.user?.username || ''),
    meta: num(a.positive_reactions_count) + ' reactions · ' + (a.reading_time_minutes || '?') + ' min read', summary: clip(a.description),
    resourceType: 'Engineering Blog Post', signal: Math.log10((a.positive_reactions_count || 0) + 10), hasAbstract: !!a.description,
  }));
}

const PROVIDERS = { github, arxiv, crossref, hn, guides, rss };
const GOAL_PRIORITY = {
  basics: ['guides', 'rss', 'github', 'hn', 'arxiv', 'crossref'],
  practical: ['github', 'guides', 'rss', 'hn', 'arxiv', 'crossref'],
  research: ['arxiv', 'crossref', 'guides', 'rss', 'github', 'hn'],
  all: ['guides', 'github', 'arxiv', 'crossref', 'hn', 'rss'],
};

function why(item, goal, q) {
  const kind = item.resourceType.toLowerCase();
  return {
    basics: item.source === 'guides' ? 'Start here: a plain overview of ' + q + ' and its key terms.' : item.difficulty === 'Beginner' ? 'Beginner-friendly ' + kind + ' — a gentle entry point into ' + q + '.' : (/^[aeiou]/.test(kind) ? 'An ' : 'A ') + kind + ' on ' + q + '; open it after an overview to see where the basics lead.',
    practical: item.source === 'github' ? 'Real code you can clone and run to practise ' + q + '.' : 'Use it as background, then pair with a hands-on repository.',
    research: item.source === 'arxiv' || item.source === 'crossref' ? 'Primary research on ' + q + ' — useful for the state of the art.' : 'Context that helps you read the research on ' + q + '.',
    all: 'Adds the ' + (GOAL_LABEL[item.source] || item.source) + ' perspective on ' + q + '.',
  };
}
const GOAL_LABEL = { github: 'hands-on code', arxiv: 'research', crossref: 'peer-reviewed', hn: 'practitioner', guides: 'conceptual', rss: 'engineering-blog' };

function inspector(item, q) {
  const s = item.source;
  return {
    covers: item.hasAbstract ? item.summary : 'Only metadata is available (title, authors, year). Open the original to see the content.',
    gain: { github: 'Working code for ' + q + ' you can read, run and modify.', arxiv: 'The method, results and evidence behind a research idea in ' + q + '.', crossref: 'A citable, peer-reviewed reference on ' + q + '.', hn: 'Practitioner opinions, pitfalls and alternatives around ' + q + '.', guides: 'A clear mental model and vocabulary for ' + q + '.', rss: 'A practical write-up from an engineer who used ' + q + '.' }[s],
    limitations: { github: 'Stars measure popularity, not teaching quality; docs may be thin.', arxiv: 'Preprint — not necessarily peer-reviewed; assumes background knowledge.', crossref: item.hasAbstract ? 'May sit behind a paywall; academic tone.' : 'Metadata-only lead: no abstract, so relevance is unverified until opened.', hn: 'Opinions, not curriculum; quality varies by comment.', guides: 'Broad overview; not hands-on and may skip practical detail.', rss: 'Single author view; check the date for freshness.' }[s],
    howToUse: { github: 'Read the README, run the examples, then change one thing and see what breaks.', arxiv: 'Read abstract → figures → conclusion first; only then the method.', crossref: 'Use it as a citation or deep dive after you know the basics.', hn: 'Read the top comments for trade-offs and links to better resources.', guides: 'Read once, write down 5 key terms, then move to a practical source.', rss: 'Follow along in your own editor as you read.' }[s],
    nextStep: item.difficulty === 'Beginner' ? 'Try a hands-on repository or the Practice Lab.' : 'Compare it with a second source using Compare Sources.',
  };
}

async function searchAll(q, goal, keys) {
  keys = keys && keys.length ? keys : Object.keys(PROVIDERS);
  const settled = await Promise.allSettled(keys.map((k) => PROVIDERS[k](q).then((items) => ({ k, items }))));
  const status = {};
  let items = [];
  settled.forEach((r, i) => {
    const k = keys[i];
    if (r.status === 'fulfilled') { status[k] = r.value.items.length; items.push(...r.value.items); }
    else status[k] = 'error';
  });

  const qWords = q.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  const seen = new Set();
  items = items.filter((it) => (seen.has(it.url) ? false : seen.add(it.url))).map((it, idx) => {
    const text = (it.title + ' ' + it.summary).toLowerCase();
    const relevance = qWords.length ? qWords.filter((w) => text.includes(w)).length / qWords.length : 1;
    const goalRank = 6 - GOAL_PRIORITY[goal].indexOf(it.source);
    const difficulty = difficultyFrom(it.title + ' ' + it.summary, it.source);
    const score = relevance * 3 + goalRank * 1.2 + it.signal * 0.4 + (it.hasAbstract ? 0.5 : -1);
    const group = !it.hasAbstract ? 'Metadata-only Leads' : relevance >= 0.5 && score >= 5 ? 'Recommended Sources' : 'Additional Context';
    const base = { ...it, difficulty };
    return {
      id: 'live-' + it.source + '-' + Buffer.from(it.url).toString('base64').replace(/[^a-zA-Z0-9]/g, '').slice(-12), live: true, source: it.source, difficulty, resourceType: it.resourceType, group,
      title: esc(it.title), domain: esc(it.domain), meta: esc(it.meta), summary: esc(it.summary),
      whyByGoal: why(base, goal, esc(q)), inspector: Object.fromEntries(Object.entries(inspector(base, esc(q))).map(([k, v]) => [k, k === 'covers' ? esc(v) : v])),
      url: it.url, score: Math.round(score * 100) / 100, relevance,
    };
  }).filter((it) => it.relevance > 0 || it.source === 'guides').sort((a, b) => b.score - a.score);
  return { status, items };
}

module.exports = async (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase().slice(0, 120);
  const goal = GOAL_PRIORITY[req.query.goal] ? req.query.goal : 'basics';
  if (!q) return res.status(400).json({ error: 'q required' });
  const keys = String(req.query.sources || '').split(',').filter((k) => PROVIDERS[k]);
  const started = Date.now();
  const { status, items } = await searchAll(q, goal, keys);
  const failed = Object.values(status).includes('error');
  res.setHeader('Cache-Control', failed ? 'no-store' : 's-maxage=86400, stale-while-revalidate=604800');
  res.status(200).json({ q, goal, ms: Date.now() - started, status, count: items.length, items });
};
module.exports.searchAll = searchAll;
module.exports.GOAL_PRIORITY = GOAL_PRIORITY;
