// KnowAhead route: GET /api/path?q=topic&goal=basics
// Searches the live sources itself, then asks Gemini for an overview, key terms, a 4-stop route,
// starter questions and a 5-question quiz, grounded only in those sources. Cached at the CDN for a day.

const { searchAll } = require('./search.js');
const MODEL = process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';
let calls = 0;

const KIND = { guides: 'Guide / Wikipedia', github: 'Code / GitHub', arxiv: 'Research / arXiv', crossref: 'Research / Crossref', rss: 'Blog / DEV', hn: 'Discussion / Hacker News' };
const plain = (s) => String(s || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const clean = (s, n = 300) => String(s || '').replace(/</g, '&lt;').replace(/>/g, '&gt;').slice(0, n);

module.exports = async (req, res) => {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ error: 'AI not configured' });
  if (++calls > 400) return res.status(429).json({ error: 'demo limit reached' });
  const topic = String(req.query.q || '').trim().toLowerCase().slice(0, 120);
  const goalId = ['basics', 'practical', 'research'].includes(req.query.goal) ? req.query.goal : 'basics';
  if (!topic) return res.status(400).json({ error: 'q required' });

  const { items } = await searchAll(topic, goalId);
  const pick = items.filter((i) => i.group !== 'Metadata-only Leads' && i.relevance >= 0.5).slice(0, 14);
  if (!pick.length) { res.setHeader('Cache-Control', 'no-store'); return res.status(404).json({ error: 'no sources' }); }

  const goal = { basics: 'understand the basics', practical: 'build practical projects', research: 'explore the research' }[goalId];
  const list = pick.map((s, i) => `[${i}] (${KIND[s.source]}) ${plain(s.title).slice(0, 140)} — ${plain(s.summary).slice(0, 220)}`).join('\n');
  const prompt = `You are KnowAhead, a learning coach. A learner wants to ${goal} of "${topic}".
Here are live sources we found (index in brackets):
${list}

Build a short learning route using ONLY these sources. Order stops from easiest to hardest.
Use only sources that are clearly about ${topic} itself; skip anything about a different subject that merely shares a word.
${goalId === 'research' ? 'Prefer research papers.' : goalId === 'practical' ? 'Prefer code repositories and hands-on blog posts; at most one research paper.' : 'Start with a guide, prefer guides, blogs and beginner code; at most one research paper, and only as the last stop.'}
Reply as JSON only:
{"overview": "2-3 plain sentences explaining what ${topic} is and why it matters, for a newcomer",
 "terms": [{"term": "key term", "meaning": "plain one-sentence meaning"}] (4 terms),
 "summary": "one sentence starting with 'You will be able to', addressed to the learner",
 "steps": [{"title": "short stop name", "why": "one sentence why this stop comes now", "source": index number, "task": "one concrete hands-on task (under 25 words)"}] (4 steps),
 "questions": ["3 short questions a newcomer would ask about ${topic}"],
 "quiz": [{"q": "question about ${topic}", "options": ["a","b","c","d"], "answer": index 0-3, "explain": "one sentence"}] (5 questions, factual, beginner-to-intermediate, answers spread across positions)}`;

  async function gen(temp) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: temp, maxOutputTokens: 3000, responseMimeType: 'application/json' } }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error?.message || 'AI error ' + r.status);
    return JSON.parse((d.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '{}').replace(/^```json|```$/g, '').trim());
  }
  try {
    let out;
    try { out = await gen(0.3); } catch (e) { await new Promise((ok) => setTimeout(ok, 1200)); out = await gen(0.5); }
    const steps = (out.steps || []).slice(0, 5).map((s) => {
      const it = Number.isInteger(s.source) ? pick[s.source] : null;
      return { title: clean(s.title, 80), why: clean(s.why), task: clean(s.task), url: it ? it.url : null, srcTitle: it ? it.title : null, srcKind: it ? it.source : null };
    });
    if (!steps.length) throw new Error('empty');
    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
    res.status(200).json({
      model: MODEL, topic, goal: goalId,
      overview: clean(out.overview, 600),
      terms: (out.terms || []).slice(0, 5).map((x) => ({ term: clean(x.term, 60), meaning: clean(x.meaning, 200) })),
      summary: clean(out.summary),
      steps,
      questions: (out.questions || []).slice(0, 3).map((q) => clean(q, 120)),
      quiz: (out.quiz || []).slice(0, 5).map((q) => ({ q: clean(q.q), options: (q.options || []).slice(0, 4).map((o) => clean(o, 120)), answer: Math.max(0, Math.min(3, parseInt(q.answer, 10) || 0)), explain: clean(q.explain) })),
    });
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'AI unavailable' });
  }
};
