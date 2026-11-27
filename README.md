# Researchgram

> **Scroll, simplify, compare, and cite live research papers across 37 academic sources — Instagram style.**

[![Live App](https://img.shields.io/badge/Live%20App-researchgram.vercel.app-6366f1?style=for-the-badge)](https://researchgram.vercel.app/)
[![Sources](https://img.shields.io/badge/Live%20Sources-37%20Academic%20APIs-10b981?style=for-the-badge)](https://researchgram.vercel.app/topics)
[![Citation Formats](https://img.shields.io/badge/Citations-9%20Formats-f59e0b?style=for-the-badge)](https://researchgram.vercel.app/)
[![PWA Ready](https://img.shields.io/badge/Mobile-PWA%20Ready-ec4899?style=for-the-badge)](https://researchgram.vercel.app/)

**Researchgram** is an open-source, responsive full-stack web app and **AI Research Toolkit** for discovering, understanding, organizing, and synthesizing real scientific literature. Every single paper is fetched live from **37 publishers, preprint servers, and scholarly databases** (IEEE Xplore, ACM, Nature, Springer Nature, Elsevier, arXiv, PubMed, Semantic Scholar, OpenAlex, Crossref, and more) — zero hardcoded or fake data.

**[Try Researchgram Live → https://researchgram.vercel.app/](https://researchgram.vercel.app/)**

![Researchgram Desktop Home Feed](docs/screenshots/01-home-feed.png)

---

## Table of Contents

- [Feature Showcase & Screenshots](#feature-showcase--screenshots)
  - [1. Instagram-Style Feed, Research Stories & Mobile PWA](#1-instagram-style-feed-research-stories--mobile-pwa)
  - [2. 1-Tap AI Simplify (ELI5 / Student / Expert)](#2-1-tap-ai-simplify-eli5--student--expert)
  - [3. 9-Format Citation Generator & Bulk Bibliography Export](#3-9-format-citation-generator--bulk-bibliography-export)
  - [4. 37 Live Research Sources & Advanced Search Filters](#4-37-live-research-sources--advanced-search-filters)
  - [5. AI Literature Review Builder (`/review`)](#5-ai-literature-review-builder-review)
  - [6. Ask This Paper (Streaming Full-Text AI Chat)](#6-ask-this-paper-streaming-full-text-ai-chat)
  - [7. Interactive Citation Graph (`d3-force`)](#7-interactive-citation-graph-d3-force)
  - [8. Study, Reading, Library & SEO Extras](#8-study-reading-library--seo-extras)
- [All 37 Live Research Sources](#all-37-live-research-sources)
- [Quick Start](#quick-start)
- [Environment Variables](#environment-variables)
- [API Endpoints](#api-endpoints)
- [Project Structure](#project-structure)
- [Deploying to Vercel](#deploying-to-vercel)

---

## Feature Showcase & Screenshots

### 1. Instagram-Style Feed, Research Stories & Mobile PWA

Scroll live academic literature with the speed and ergonomics of a social feed — built for both desktop and mobile phones:

- **14 Research Field Stories**: Swipeable gradient-ring stories (`AI`, `Medicine`, `Physics`, `Biology`, `Chemistry`, `Economics`, `Climate`, `Neuroscience`, `Math`, `Psychology`, `Space`, `Engineering`, `Materials`, `Society`) with an auto-advancing Story viewer and one-tap feed filtering.
- **5 Personalized Feed Tabs**: `For You`, `New for you` (followed topics + authors + journals + keywords), `Latest`, `Most Cited`, and `Following`.
- **Quality & Open Access Signals**: Live citation badges (`516 cit · 2026`), `Peer-reviewed` / `Preprint` / `Open Access` badges, free legal **PDF** links via Unpaywall, and prominent **Retracted** paper banners.
- **Mobile-First & Installable PWA**: Safe-area insets, bottom navigation bar, mobile bottom sheets, pull-to-refresh, dark/light themes, keyboard shortcuts (`J`/`K`/`L`/`S`), and offline service-worker caching.

<p align="center">
  <img src="docs/screenshots/08-mobile-view.png" alt="Researchgram Mobile View" width="320" />
</p>

---

### 2. 1-Tap AI Simplify (ELI5 / Student / Expert)

Tap the **Sparkles (`AI Simplify`)** button directly on any feed card or inside a paper page to expand an instant multi-level breakdown — cached across the app (`1h` TanStack Query cache) with **Copy** and **Listen (Text-to-Speech)** controls.

![Inline AI Simplify Panel](docs/screenshots/02-ai-simplify.png)

**Example `POST /api/simplify` response:**

```json
{
  "available": true,
  "provider": "groq",
  "eli5": "Imagine a super-smart assistant that reads millions of cybersecurity alerts...",
  "studentLevel": "This systematic literature review evaluates 185 studies on applying LLMs to vulnerability detection, threat intelligence, and incident response...",
  "expertLevel": "Across 47,135 screened records (185 included via PRISMA), the authors benchmark instruction-tuned and RAG-augmented LLMs on CVE triage...",
  "keyTakeaways": [
    "Benchmarks 185 peer-reviewed studies across offensive and defensive security tasks.",
    "Identifies hallucination and prompt-injection risks in automated SOC pipelines."
  ],
  "whyItMatters": "Gives security engineers a grounded map of where LLMs reliably accelerate triage versus where human verification remains mandatory.",
  "limitations": [
    "Rapid model turnover outpaces static benchmark datasets.",
    "Limited real-world enterprise deployment evaluations."
  ]
}
```

---

### 3. 9-Format Citation Generator & Bulk Bibliography Export

Tap **Cite & Export** on any feed card, paper page, Saved folder, or Literature Review to copy **in-text citations**, formatted bibliographies, or download reference-manager files ready for **Zotero, Mendeley, EndNote, Overleaf, Pandoc, and Word**.

![9-Format Citation & Export Modal](docs/screenshots/03-citation-export.png)

**Supported Formats (with real output examples):**

| Format | Example Output |
| :--- | :--- |
| **In-text (APA)** | `(Vaswani et al., 2017)` · IEEE: `[1]` · MLA: `(Vaswani et al.)` · Vancouver: `(1)` |
| **APA** | `Vaswani, A., Shazeer, N., & Parmar, N. (2017). Attention Is All You Need. NeurIPS. https://doi.org/10.48550/arXiv.1706.03762` |
| **IEEE** | `A. Vaswani, N. Shazeer, and N. Parmar, "Attention Is All You Need," NeurIPS, 2017, doi: 10.48550/arXiv.1706.03762.` |
| **MLA** | `Vaswani, Ashish, et al. "Attention Is All You Need." NeurIPS, 2017, https://doi.org/10.48550/arXiv.1706.03762.` |
| **Chicago** | `Vaswani, Ashish, Noam Shazeer, and Niki Parmar. "Attention Is All You Need." NeurIPS (2017). https://doi.org/10.48550/arXiv.1706.03762.` |
| **Harvard** | `Vaswani, A., Shazeer, N. and Parmar, N. (2017) 'Attention Is All You Need', NeurIPS. doi:10.48550/arXiv.1706.03762.` |
| **Vancouver** | `Vaswani A, Shazeer N, Parmar N. Attention Is All You Need. NeurIPS. 2017. doi:10.48550/arXiv.1706.03762` |
| **BibTeX (`.bib`)** | `@article{vaswani2017attention, ... eprint = {1706.03762}, archivePrefix = {arXiv} }` (auto-deduplicates keys in bulk exports & uses `@misc` for preprints) |
| **RIS (`.ris`)** | `TY  - JOUR` / `TY  - UNPB` entries ready for Zotero, EndNote & Mendeley |
| **CSL-JSON & CSV** | Standards-compliant `.csl.json` for Pandoc/Quarto/Zotero + UTF-8 BOM `.csv` for Excel/Sheets |

---

### 4. 37 Live Research Sources & Advanced Search Filters

Search across **all 37 academic publishers, preprint servers, and scholarly databases** — with real sorting (`Top`, `Latest`, `Most cited`) and full filter controls:

- **Filters**: Source/Publisher (all 37), Year presets + custom `From`–`To` range, Open Access only, Peer-reviewed vs. Preprints, Author, Journal/Venue (with acronym resolution for *Nature*, *Lancet*, *NeurIPS*, *ICML*, *ICLR*, *NEJM*, *PNAS*), Minimum Citations, Research Field, and Hide Retracted.
- **Dedicated Source Pages**: Jump directly to any source at `/source/ieee`, `/source/arxiv`, `/source/pubmed`, `/source/nature`, `/source/acm`, etc.

![37-Source Search & Filters](docs/screenshots/04-search-37-sources.png)

**Example search queries:**

```text
/search?q=transformer&source=ieee&yearFrom=2023&sort=cited
/search?q=crispr+clinical+trial&source=pubmed&oa=1&noRetracted=1
/api/feed?q=retrieval+augmented+generation&source=arxiv&yearFrom=2024&minCitations=20&sort=cited
```

---

### 5. AI Literature Review Builder (`/review`)

Go from topic to publishable synthesis in under a minute — **works even with zero saved papers** thanks to built-in live search across all 37 sources, and **automatically reads full open-access papers** (arXiv HTML, PubMed Central BioC, and Open-Access PDFs via `unpdf`, plus optional local PDF upload for paywalled papers) with section prioritization on **Datasets, Methods, Results & Limitations**:

1. **Search & Add Live Papers** directly inside `/review` (or quick-select any Saved collection, 2–20 papers).
2. **Set an Optional Research Focus / Question** (e.g. `"Compare methods, accuracy, and benchmarks"`).
3. **Generate Review** to produce:
   - **Key Themes** tags
   - **Structured Comparison Matrix** (`Paper | Problem | Method | Dataset / Sample | Results | Limitations`) — responsive table on desktop, stacked cards on mobile
   - **Draft Related Work** narrative with inline citations
   - **Open Research Gaps & Future Directions**
4. **Pick a Reference Style** (`APA`, `IEEE`, `MLA`, `Chicago`, `Harvard`, `Vancouver`) and export to **Word (`.docx`)**, **Markdown (`.md`)**, **LaTeX (`.tex`)** (`booktabs` `table*` + `thebibliography`), **CSV (`.csv`)**, or bulk **Citations (`.bib` / `.ris` / `CSL-JSON`)**.

![Literature Review Builder](docs/screenshots/05-lit-review-builder.png)

**Example LaTeX (`.tex`) export snippet:**

```latex
% Generated with Researchgram — requires \usepackage{booktabs,array}
\section{Related Work}
...
\begin{table*}[t]
\centering
\caption{Comparison of Selected Literature}
\small
\begin{tabular}{@{}p{2.6cm}p{2.4cm}p{2.6cm}p{2.2cm}p{2.8cm}p{2.4cm}@{}}
\toprule
\textbf{Paper} & \textbf{Problem} & \textbf{Method} & \textbf{Dataset} & \textbf{Results} & \textbf{Limitations} \\
\midrule
\textbf{Peng et al. (2025)} Graph RAG Survey & Multi-hop reasoning gaps & Entity-graph retrieval & HotpotQA, MuSiQue & +14\% F1 over flat RAG & High graph indexing latency \\
\bottomrule
\end{tabular}
\end{table*}
```

---

### 6. Full Paper Reader & Ask This Paper (Streaming Full-Text AI Chat)

Open the **Full Paper** tab on any paper to read structured full-paper sections (auto-extracted from **arXiv HTML**, **PubMed Central**, or **Open-Access PDFs**, with section jump pills highlighting **Datasets / Methods / Results**, search-within-paper, and local PDF upload / paste fallback for paywalled papers). Switch to **Ask Paper** to chat via streaming SSE grounded in both the abstract and full text.

![Ask This Paper Streaming Chat](docs/screenshots/06-ask-paper-chat.png)

**Example questions you can ask:**
- *"What exact dataset and sample size did the authors evaluate?"*
- *"Summarize the experimental methodology step-by-step."*
- *"What limitations or failure cases do the authors acknowledge?"*

---

### 7. Interactive Citation Graph (`d3-force`)

Open the **Graph** tab on any paper to visually explore **References** (orange), **Cited By** (green), and **Similar Papers** (blue) around the selected paper in an interactive `d3-force` SVG network with zoom, hover tooltips, click-to-open navigation, and tabbed lists.

![Interactive Citation Graph](docs/screenshots/07-citation-graph.png)

---

### 8. Study, Reading, Library & SEO Extras

- **Study Deck (`Study` tab)**: Generate AI **Flashcards** & **Multiple-Choice Quizzes** (`POST /api/flashcards`) from any paper.
- **Interactive Glossary**: Toggle Glossary mode on any abstract to tap technical acronyms/terms for contextual definitions (LLM or live Wikipedia REST fallback).
- **Side-by-Side Translation**: Translate any title & abstract side-by-side into Bangla, Hindi, Arabic (RTL), Spanish, French, German, Chinese, Japanese, and more (`POST /api/translate`, LLM or MyMemory fallback).
- **Read Mode & Text-to-Speech**: Distraction-free serif reader with adjustable font size (`14px`–`36px`) and built-in browser Listen (TTS).
- **Library, Notes, Highlights & Reading Streaks**: Organize papers into custom folders, track status (`To read / Reading / Done`), highlight abstract quotes, build **Daily/Weekly Research Digests** (`POST /api/digest`, Markdown/HTML + optional Resend email), and track reading streaks & weekly goals in Profile.
- **Search Engine & Scholar Ready**: Server-rendered SEO metadata, `ScholarlyArticle` + Highwire Press (`citation_*`) tags on `/paper/:id`, dynamic `/sitemap.xml`, live `/feed.xml` RSS, `/opensearch.xml`, `/llms.txt`, and IndexNow support.

---

## All 37 Live Research Sources

| Category | Sources |
| :--- | :--- |
| **Publishers & Digital Libraries (16)** | IEEE Xplore, ACM, Springer Nature, Nature, Elsevier, Wiley, Science (AAAS), MDPI, Frontiers, Taylor & Francis, Oxford, Cambridge, ACS (Chemistry), APS (Physics), SAGE, IOP Publishing |
| **Preprint Servers (12)** | arXiv, bioRxiv, medRxiv, ChemRxiv, TechRxiv, PsyArXiv, SocArXiv, EarthArXiv, SSRN, Research Square, Preprints.org, OSF Preprints |
| **Indexes & Domain Databases (9)** | OpenAlex, Semantic Scholar, Crossref, DOAJ, HAL, Zenodo, PubMed (NCBI E-utilities), PLOS, ERIC |

---

## Quick Start

### Prerequisites

- **Node.js 20+** and **npm 10+**

### 1. Clone & install dependencies

```bash
git clone https://github.com/IFTI-KAR/ResearchGram.git
cd ResearchGram
npm install
```

### 2. Configure environment variables

```bash
cp .env.example .env
```

Edit `.env` to add your LLM API key (e.g. free Groq or Gemini key) to unlock AI Simplify, Ask This Paper, Literature Review Builder, Flashcards, and AI Translation. Core paper search, browsing, citation export, and citation graphs work out of the box with zero keys.

### 3. Run in development

```bash
npm run dev
```

Starts the Express API (`http://localhost:8787`) and Vite client (`http://localhost:5173`) concurrently.

---

## Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `8787` | Express API port (Vite proxies `/api` here in dev) |
| `OPENALEX_MAILTO` | `researchgram@example.com` | Contact email for OpenAlex polite pool |
| `OPENALEX_API_KEY` | _(empty)_ | Optional free key from [openalex.org/settings/api](https://openalex.org/settings/api) for dedicated quota |
| `SEMANTIC_SCHOLAR_KEY` | _(empty)_ | Optional key for higher Semantic Scholar TL;DR rate limits |
| `UNPAYWALL_EMAIL` | `contact@researchgram.app` | Contact email for Unpaywall free Open Access PDF lookups |
| `LLM_API_KEY` / `GROQ_API_KEY` | _(empty)_ | Primary LLM key (supports Groq, Gemini, OpenAI, Anthropic, or OpenAI-compatible endpoints) |
| `GROQ_API_KEYS` | _(empty)_ | Optional comma-separated Groq API key pool with automatic rotation |
| `GEMINI_API_KEY` | _(empty)_ | Optional automatic Gemini fallback (`gemini-2.5-flash`) |
| `LLM_PROVIDER` | `auto` | `auto`, `groq`, `gemini`, `openai`, or `anthropic` |
| `LLM_MODEL` | `openai/gpt-oss-120b` | Default model ID (`openai/gpt-oss-120b`, `gemini-2.5-flash`, `gpt-4o-mini`, `claude-3-5-haiku-latest`) |
| `LLM_BASE_URL` | _(auto)_ | Optional custom OpenAI-compatible base URL |
| `DIGEST_EMAIL_ENABLED` | `false` | Set `true` with `RESEND_API_KEY` to enable weekly digest email delivery |
| `RESEND_API_KEY` | _(empty)_ | Resend API key when `DIGEST_EMAIL_ENABLED=true` |
| `CACHE_TTL_SECONDS` | `600` | In-memory response cache TTL (seconds) |
| `RATE_LIMIT_PER_MINUTE` | `120` | General `/api` per-IP rate limit |
| `LLM_RATE_LIMIT_PER_MINUTE` | `20` | Dedicated stricter per-IP rate limit for AI endpoints |

---

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start backend and frontend in watch mode (`concurrently`) |
| `npm run build` | Build production server (`server/dist`) and client (`client/dist`) |
| `npm start` | Run the production Express server (serves `/api` and SPA with SSR SEO tags) |
| `npm test` | Run all Vitest unit tests (`server` + `client`) |
| `npm run typecheck` | Run strict TypeScript checks across both workspaces |
| `npm run lint` | Run ESLint across `server`, `client`, and `api` |
| `npm run format` | Format all files with Prettier |

---

## API Endpoints

| Method & Path | Purpose |
| :--- | :--- |
| `GET /api/feed` | Unified deduplicated paper stream across all 37 sources (`q`, `source`, `topic`, `sort`, `yearFrom`, `yearTo`, `oa`, `type`, `minCitations`, `author`, `journal`, `noRetracted`, `cursor`, `limit`) |
| `GET /api/paper/:id` | Single paper lookup across all sources, enriched with Semantic Scholar TL;DR & Unpaywall OA PDF |
| `GET /api/paper/:id/fulltext` | Structured open-access full-paper extraction (arXiv HTML → PubMed Central BioC → OA PDF via `unpdf`) |
| `POST /api/extract-pdf` | Ephemeral local PDF text & section extraction (up to 4 MB, never stored) for paywalled papers |
| `GET /api/paper/:id/oa` | Unpaywall Open Access PDF lookup |
| `GET /api/paper/:id/related` | Related papers via OpenAlex |
| `GET /api/paper/:id/graph` | Citation graph (`center`, `references`, `citedBy`, `similar`) |
| `GET /api/explore`, `/api/trending`, `/api/fields`, `/api/health` | Explore mosaics, trending papers, fields metadata, health & LLM pool status |
| `POST /api/simplify` | Multi-level AI summary (`eli5`, `studentLevel`, `expertLevel`, `keyTakeaways`, `whyItMatters`, `limitations`) |
| `POST /api/chat` | Streaming SSE Q&A grounded in abstract + open-access full text |
| `POST /api/review` | Literature review comparison matrix, themes, draft Related Work, and open research gaps (accepts optional `focus`) |
| `POST /api/glossary` | Contextual term definition (LLM or live Wikipedia REST fallback) |
| `POST /api/flashcards` | Flashcards & multiple-choice quiz generator |
| `POST /api/translate` | Side-by-side abstract translation (LLM or live MyMemory fallback) |
| `POST /api/digest` | Daily/weekly digest generator (Markdown, HTML, optional email via Resend) |
| `GET /sitemap.xml`, `GET /feed.xml` | Dynamic XML sitemap (100+ URLs) and live RSS 2.0 feed |

---

## Project Structure

```text
ResearchGram/
├── api/index.ts              # Vercel serverless function entry (wraps Express app)
├── client/                   # React 19 + TypeScript + Vite + Tailwind + TanStack Query + Zustand
│   ├── public/               # PWA manifest, service worker, icons, og-image, robots.txt, llms.txt, opensearch.xml
│   └── src/
│       ├── components/       # PostCard, PaperDetail, AbstractTools, CitationModal, CitationGraph, PaperChat, etc.
│       ├── lib/              # citation.ts (9 formats), reviewExport.ts (.docx/.tex/.md/.csv), sources.ts (37 sources)
│       ├── pages/            # HomePage, SearchPage, ReviewPage, SavedPage, ExplorePage, TopicsPage, TopicPage, SourcePage, ProfilePage
│       └── store/            # Persisted library, notes, collections, reading streaks & UI settings
├── server/                   # Express + TypeScript API & SSR SEO layer
│   └── src/
│       ├── routes/           # api.ts, seo.ts (sitemap, RSS, SSR meta + ScholarlyArticle JSON-LD), static.ts
│       └── services/         # openalex, arxiv, pubmed, extraSources, semanticScholar, unpaywall, llm, simplify, toolkit, graph, digest
├── docs/screenshots/         # Live feature screenshots used in README
└── vercel.json               # Edge headers & rewrites for SPA, API, SSR SEO routes, sitemap & RSS
```

---

## Deploying to Vercel

This repo includes [`vercel.json`](vercel.json) and [`api/index.ts`](api/index.ts), which serve the Vite SPA from Vercel's Edge CDN and run the Express API + SSR SEO routes as a Vercel Node Function:

```bash
vercel deploy --prod
```

Configure optional env vars (`OPENALEX_MAILTO`, `OPENALEX_API_KEY`, `UNPAYWALL_EMAIL`, `LLM_API_KEY`, `GROQ_API_KEYS`, `GEMINI_API_KEY`, `LLM_MODEL`, etc.) via `vercel env add` or **Vercel Dashboard → Project Settings → Environment Variables**.
