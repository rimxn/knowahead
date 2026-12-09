// KnowAhead source understanding: asks Gemini to explain one source for a learner.
// Free-tier key, short output, hard per-instance cap so a demo cannot run away.

const MODEL = process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';
let calls = 0;
const MAX_CALLS_PER_INSTANCE = 300;

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ error: 'AI not configured' });
  if (++calls > MAX_CALLS_PER_INSTANCE) return res.status(429).json({ error: 'demo limit reached' });

  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const f = (k, n = 600) => String(b[k] || '').slice(0, n);
  const goal = { basics: 'understand the basics', practical: 'find practical projects', research: 'explore research', all: 'see all perspectives' }[b.goal] || 'understand the basics';

  const prompt = `You are KnowAhead, a learning guide. A learner searching for "${f('query', 120)}" wants to ${goal}.
Explain this ONE source honestly, using only the information given. If the information is thin, say what is unknown instead of inventing it.

Source type: ${f('resourceType', 80)} (from ${f('sourceName', 40)})
Title: ${f('title', 200)}
Details: ${f('meta', 200)}
Description/abstract: ${f('summary', 1200)}
URL: ${f('url', 300)}

Reply as JSON only with these keys, each 1-2 short plain sentences:
{"covers": "what this source covers", "gain": "what the learner will gain", "limitations": "what is missing or risky", "howToUse": "a concrete way to use it", "nextStep": "what to learn next after this", "difficulty": "Beginner|Intermediate|Advanced", "fitScore": 1-10 integer for how well it fits the learner's goal}`;

  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 400, responseMimeType: 'application/json' },
      }),
    });
    const d = await r.json();
    if (!r.ok) return res.status(502).json({ error: d.error?.message || 'AI error' });
    const text = d.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '{}';
    const out = JSON.parse(text.replace(/^```json|```$/g, '').trim());
    const clean = (s) => String(s || '').replace(/</g, '&lt;').replace(/>/g, '&gt;').slice(0, 400);
    res.status(200).json({
      model: MODEL,
      covers: clean(out.covers), gain: clean(out.gain), limitations: clean(out.limitations),
      howToUse: clean(out.howToUse), nextStep: clean(out.nextStep),
      difficulty: ['Beginner', 'Intermediate', 'Advanced'].includes(out.difficulty) ? out.difficulty : null,
      fitScore: Math.max(1, Math.min(10, parseInt(out.fitScore, 10) || 5)),
    });
  } catch (e) {
    res.status(502).json({ error: 'AI unavailable' });
  }
};
