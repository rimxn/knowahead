# KnowAhead V13 — Discover. Understand. Apply.

**Live demo:** https://knowahead-two.vercel.app

KnowAhead turns scattered information into a learning journey. Search any topic and it pulls **live** results from six free sources, explains each source with AI, and links it to learning roadmaps, hands-on practice and progress tracking.

**Discover → Understand → Practice → Assess → Track**

## What is real in this build
| Feature | How it works |
|---|---|
| Live multi-source discovery | `/api/search` queries GitHub, arXiv, Crossref, Hacker News, Wikipedia (concept guides) and DEV Community (blog RSS) in parallel; results stream in per source |
| Goal-based ranking | Score = keyword relevance + goal priority (basics / practical / research / all) + source signal (stars, citations, points) − penalty for metadata-only items |
| Honest grouping | Recommended Sources · Additional Context · Metadata-only Leads (no abstract → flagged, never dressed up) |
| AI source understanding | `/api/explain` asks Gemini Flash-Lite what the source covers, what you gain, limitations, how to use it, what next, plus a goal-fit score — grounded only in the live metadata |
| Roadmaps, Practice Lab, progress | Curated paths (Web Dev, Python, RAG), interactive exercises, XP and progress saved in the browser |

## Run locally
```
npm i -g vercel
GEMINI_API_KEY=... vercel dev
```
No other keys needed (all sources are free public APIs). Optional `GITHUB_TOKEN` raises the GitHub rate limit.

## Stack
Front end: HTML, Tailwind, vanilla JS · Back end: Vercel serverless functions (Node) · AI: Google Gemini Flash-Lite (free tier)

## Next
Semantic (embedding) ranking · AI-generated roadmaps for any topic · generated exercises · account sync across devices
