# Researchgram

> **Scroll, simplify, compare, and cite live research papers across 37 academic sources — Instagram style.**

[![Live App](https://img.shields.io/badge/Live%20App-researchgram.vercel.app-6366f1?style=for-the-badge)](https://researchgram.vercel.app/)
[![Sources](https://img.shields.io/badge/Live%20Sources-37%20Academic%20APIs-10b981?style=for-the-badge)](https://researchgram.vercel.app/topics)
[![Citation Formats](https://img.shields.io/badge/Citations-9%20Formats-f59e0b?style=for-the-badge)](https://researchgram.vercel.app/)
[![License: MIT](https://img.shields.io/badge/License-MIT-3b82f6?style=for-the-badge)](LICENSE)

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
  - [6. Full Paper Reader & Ask This Paper (Streaming Full-Text AI Chat)](#6-full-paper-reader--ask-this-paper-streaming-full-text-ai-chat)
  - [7. Interactive Citation Graph (`d3-force`)](#7-interactive-citation-graph-d3-force)
  - [8. Study, Reading, Library & SEO Extras](#8-study-reading-library--seo-extras)
- [All 37 Live Research Sources](#all-37-live-research-sources)
- [AI Tools, Models & Public APIs Disclosure](#ai-tools-models--public-apis-disclosure)
- [License](#license)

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

| Format              | Example Output                                                                                                                                              |
| :------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **In-text (APA)**   | `(Vaswani et al., 2017)` · IEEE: `[1]` · MLA: `(Vaswani et al.)` · Vancouver: `(1)`                                                                         |
| **APA**             | `Vaswani, A., Shazeer, N., & Parmar, N. (2017). Attention Is All You Need. NeurIPS. https://doi.org/10.48550/arXiv.1706.03762`                              |
| **IEEE**            | `A. Vaswani, N. Shazeer, and N. Parmar, "Attention Is All You Need," NeurIPS, 2017, doi: 10.48550/arXiv.1706.03762.`                                        |
| **MLA**             | `Vaswani, Ashish, et al. "Attention Is All You Need." NeurIPS, 2017, https://doi.org/10.48550/arXiv.1706.03762.`                                            |
| **Chicago**         | `Vaswani, Ashish, Noam Shazeer, and Niki Parmar. "Attention Is All You Need." NeurIPS (2017). https://doi.org/10.48550/arXiv.1706.03762.`                   |
| **Harvard**         | `Vaswani, A., Shazeer, N. and Parmar, N. (2017) 'Attention Is All You Need', NeurIPS. doi:10.48550/arXiv.1706.03762.`                                       |
| **Vancouver**       | `Vaswani A, Shazeer N, Parmar N. Attention Is All You Need. NeurIPS. 2017. doi:10.48550/arXiv.1706.03762`                                                   |
| **BibTeX (`.bib`)** | `@article{vaswani2017attention, ... eprint = {1706.03762}, archivePrefix = {arXiv} }` (auto-deduplicates keys in bulk exports & uses `@misc` for preprints) |
| **RIS (`.ris`)**    | `TY  - JOUR` / `TY  - UNPB` entries ready for Zotero, EndNote & Mendeley                                                                                    |
| **CSL-JSON & CSV**  | Standards-compliant `.csl.json` for Pandoc/Quarto/Zotero + UTF-8 BOM `.csv` for Excel/Sheets                                                                |

---

### 4. 37 Live Research Sources & Advanced Search Filters

Search across **all 37 academic publishers, preprint servers, and scholarly databases** — with real sorting (`Top`, `Latest`, `Most cited`) and full filter controls:

- **Filters**: Source/Publisher (all 37), Year presets + custom `From`–`To` range, Open Access only, Peer-reviewed vs. Preprints, Author, Journal/Venue (with acronym resolution for _Nature_, _Lancet_, _NeurIPS_, _ICML_, _ICLR_, _NEJM_, _PNAS_), Minimum Citations, Research Field, and Hide Retracted.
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

- _"What exact dataset and sample size did the authors evaluate?"_
- _"Summarize the experimental methodology step-by-step."_
- _"What limitations or failure cases do the authors acknowledge?"_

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

| Category                                | Sources                                                                                                                                                                                |
| :-------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Publishers & Digital Libraries (16)** | IEEE Xplore, ACM, Springer Nature, Nature, Elsevier, Wiley, Science (AAAS), MDPI, Frontiers, Taylor & Francis, Oxford, Cambridge, ACS (Chemistry), APS (Physics), SAGE, IOP Publishing |
| **Preprint Servers (12)**               | arXiv, bioRxiv, medRxiv, ChemRxiv, TechRxiv, PsyArXiv, SocArXiv, EarthArXiv, SSRN, Research Square, Preprints.org, OSF Preprints                                                       |
| **Indexes & Domain Databases (9)**      | OpenAlex, Semantic Scholar, Crossref, DOAJ, HAL, Zenodo, PubMed (NCBI E-utilities), PLOS, ERIC                                                                                         |

---

## AI Tools, Models & Public APIs Disclosure

In the spirit of full transparency, Researchgram discloses all AI models, development tools, and public APIs used:

- **Runtime AI / LLM APIs**:
  - **Groq API** (`openai/gpt-oss-120b` primary inference) and **Google Gemini API** (`gemini-2.5-flash` automatic fallback; also supports OpenAI & Anthropic via environment configuration) power **AI Simplify**, **Ask This Paper** streaming chat, **Literature Review Builder**, **Flashcards & Quizzes**, **Contextual Glossary**, and **AI Translation**.
  - All AI outputs are strictly grounded in live paper abstracts and legal open-access full text (arXiv HTML, PubMed Central BioC, or Open-Access PDFs parsed via `unpdf`). No synthetic or hardcoded papers are ever generated.
- **Public Scholarly & Utility APIs**:
  - **OpenAlex**, **arXiv**, **NCBI PubMed E-utilities & PMC BioC**, **Semantic Scholar**, **Unpaywall**, **Crossref**, **DOAJ**, **HAL**, **PLOS**, **Zenodo**, **ERIC**, **OSF Preprints**, **Wikipedia REST API** (glossary fallback), and **MyMemory API** (translation fallback).
- **Development Assistance**:
  - AI coding assistance (**Google Antigravity**) was used during architecture, UI iteration, testing, and documentation review. All code, API integrations, and deployments were reviewed and verified with automated TypeScript, ESLint, and Vitest test suites.

---

## License

Released under the **[MIT License](LICENSE)** — free to use, modify, and distribute.
