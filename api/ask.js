// KnowAhead tutor: answers a learner's question using only the sources found for the topic,
// citing them by number so every claim can be checked.

const MODEL = process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';
let calls = 0;
const plain = (s) => String(s || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ error: 'AI not configured' });
  if (++calls > 400) return res.status(429).json({ error: 'demo limit reached' });

  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const topic = String(b.topic || '').slice(0, 120);
  const question = String(b.question || '').trim().slice(0, 300);
  if (!question) return res.status(400).json({ error: 'question required' });
  const sources = (Array.isArray(b.sources) ? b.sources : []).slice(0, 12)
    .map((s, i) => `[${i + 1}] ${plain(s.title).slice(0, 140)} — ${plain(s.summary).slice(0, 300)}`).join('\n');

  const prompt = `You are KnowAhead, a patient tutor helping someone learn "${topic}".
Sources found for this topic (numbered):
${sources}

Question: ${question}

Answer in under 110 words, in plain language a newcomer understands. Cite the sources you rely on with their numbers in square brackets, like [2].
If the sources do not cover the question, answer briefly from general knowledge and say "(general knowledge, not from these sources)".
Reply as JSON only: {"answer": "...", "followUp": "one short next question the learner could ask"}`;

  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.3, maxOutputTokens: 500, responseMimeType: 'application/json' } }),
    });
    const d = await r.json();
    if (!r.ok) return res.status(502).json({ error: d.error?.message || 'AI error' });
    const out = JSON.parse((d.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '{}').replace(/^```json|```$/g, '').trim());
    const clean = (s, n) => String(s || '').replace(/</g, '&lt;').replace(/>/g, '&gt;').slice(0, n);
    res.status(200).json({ answer: clean(out.answer, 1200), followUp: clean(out.followUp, 160) });
  } catch (e) {
    res.status(502).json({ error: 'AI unavailable' });
  }
};
