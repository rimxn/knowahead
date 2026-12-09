# KnowAhead: how it works

**What it is:** a website that helps you learn any topic in the right order. Type something you want to learn, like "machine learning", and KnowAhead finds the best material on the internet, explains what each piece is worth, gives you a step-by-step plan, tests you at the end, and has a tutor you can ask questions at any time.

**The problem:** to learn something today you jump between Google, YouTube, GitHub, research papers and ChatGPT. The information is everywhere, but it's hard to tell which source is good, what to read first, and what to do next.

## What happens when you search

1. **You choose a goal:** understand it, build with it, or read the research. The results change to suit that goal.
2. **It searches six places at once:** Wikipedia for explanations, GitHub for code, DEV for blog posts, Hacker News for discussions, and arXiv and Crossref for research papers. Results appear as each one replies.
3. **It ranks what it found:** each result is scored on how closely it matches your topic, how well its type suits your goal, and how popular it is (stars, citations, upvotes). Off-topic results are removed.
4. **AI turns the results into a lesson:** Google's Gemini model reads the best results and writes a short plain explanation, 4 key words with meanings, a 4-stop route (each stop with a small task and the source to use) and a 5-question quiz.

## The four tabs on a topic page

| Tab | What you do there |
|---|---|
| Overview | Read what the topic is, learn the key words, see the best source of each kind |
| Sources | Browse everything found, filter by type, press "Explain this source" for what it covers, what you'll gain, what to watch out for, and a fit score out of 10 |
| Route | Follow the 4 stops in order and tick each one off |
| Quiz | Answer 5 questions one at a time and see your score |

**The tutor** sits on the right of every tab (a button on phones). Ask it anything about the topic. It answers only from the sources KnowAhead found, and each claim has a small number that links to its source. If the sources don't cover the question, it says so.

**Your progress is saved** in your own browser: topics searched, stops ticked, best quiz score and tutor chat. "My routes" lists them.

## How it differs from Google or ChatGPT

- Google gives you links but doesn't tell you which ones matter or what order to use them in.
- ChatGPT answers from memory, and you can't easily check it.
- KnowAhead finds live sources, tells you honestly what each is worth, puts them in order, and backs every tutor answer with a link.

## Under the hood (simply)

- **Website:** one web page that runs in your browser.
- **Server side:** four small programs on Vercel. One searches the six sources, one builds the route and quiz, one runs the tutor, one explains a single source.
- **AI:** Google Gemini (free version).
- **Speed:** results for a topic are remembered for a day, so popular topics open in about 0.2 s. A brand-new topic takes about 8 s.
- **Cost:** the six sources and the AI are on free plans.

## Honest limits

- Each source has a free usage limit. arXiv was temporarily blocking us after heavy testing.
- The AI can still pick a weak source now and then.
- Progress is saved in one browser only; it doesn't sync across devices yet.

**Try it:** https://knowahead-two.vercel.app · **Code:** https://github.com/rimxn/knowahead · **Backend chart:** [docs/backend.html](docs/backend.html)

## Run it yourself

```
npm i -g vercel
GEMINI_API_KEY=your-key vercel dev
```

No other keys are needed: all six sources are free public APIs. An optional `GITHUB_TOKEN` raises the GitHub search limit.

| File | What it does |
|---|---|
| `public/index.html` | The whole interface: Home, the four tabs, tutor, My routes |
| `api/search.js` | Calls the six sources, scores and filters results |
| `api/path.js` | Overview, key terms, 4-stop route, starter questions, quiz |
| `api/ask.js` | Tutor answers with numbered source links |
| `api/explain.js` | What one source is worth for your goal |
| `scripts/warm.sh` | Pre-loads popular topics after a deploy |
