// KnowAhead learning path: turns the live sources into an ordered plan, a practice task per step,
// and a 3-question quick check. One Gemini call, grounded in the given sources only.

const MODEL = process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';
let calls = 0;

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ error: 'AI not configured' });
  if (++calls > 300) return res.status(429).json({ error: 'demo limit reached' });

  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const topic = String(b.topic || '').slice(0, 120);
  const goal = { basics: 'understand the basics', practical: 'build practical projects', research: 'explore the research' }[b.goal] || 'understand the basics';
  const sources = (Array.isArray(b.sources) ? b.sources : []).slice(0, 14).map((s, i) =>
    `[${i}] (${String(s.kind || '').slice(0, 30)}) ${String(s.title || '').slice(0, 140)} — ${String(s.summary || '').slice(0, 220)}`).join('\n');

  const prompt = `You are KnowAhead, a learning coach. A learner wants to ${goal} of "${topic}".
Here are live sources we found (index in brackets):
${sources}

Build a short learning path using ONLY these sources. Order steps from easiest to hardest. Skip sources that are off-topic.
Reply as JSON only:
{"summary": "one sentence: what the learner will be able to do at the end",
 "steps": [{"title": "short step name", "why": "one sentence why this step comes now", "source": index number, "task": "one concrete hands-on task (under 25 words)"}] (4 steps),
 "quiz": [{"q": "question about ${topic}", "options": ["a","b","c","d"], "answer": index 0-3, "explain": "one sentence"}] (3 questions, factual, beginner-to-intermediate)}`;

  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.3, maxOutputTokens: 1200, responseMimeType: 'application/json' } }),
    });
    const d = await r.json();
    if (!r.ok) return res.status(502).json({ error: d.error?.message || 'AI error' });
    const out = JSON.parse((d.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '{}').replace(/^```json|```$/g, '').trim());
    const t = (s, n = 300) => String(s || '').replace(/</g, '&lt;').replace(/>/g, '&gt;').slice(0, n);
    res.status(200).json({
      model: MODEL,
      summary: t(out.summary),
      steps: (out.steps || []).slice(0, 5).map((s) => ({ title: t(s.title, 80), why: t(s.why), task: t(s.task), source: Number.isInteger(s.source) ? s.source : null })),
      quiz: (out.quiz || []).slice(0, 3).map((q) => ({ q: t(q.q), options: (q.options || []).slice(0, 4).map((o) => t(o, 120)), answer: Math.max(0, Math.min(3, parseInt(q.answer, 10) || 0)), explain: t(q.explain) })),
    });
  } catch (e) {
    res.status(502).json({ error: 'AI unavailable' });
  }
};
