import { Router, type Request, type Response, type NextFunction } from 'express';
import { rateLimit } from 'express-rate-limit';
import { cached, cacheStats } from '../cache/cache.js';
import { config } from '../config.js';
import { fetchArxivById } from '../services/arxiv.js';
import { generateDigest } from '../services/digest.js';
import { fetchEuropePmcById } from '../services/europepmc.js';
import { getExplore, getTrending } from '../services/explore.js';
import {
  fetchCrossrefByEncodedDoi,
  fetchDoajById,
  fetchEricById,
  fetchHalById,
  fetchOsfPreprintById,
  fetchPlosBySlug,
  fetchZenodoById,
} from '../services/extraSources.js';
import { getFeed } from '../services/feed.js';
import { FIELDS } from '../services/fields.js';
import { getCitationGraph } from '../services/graph.js';
import { isLlmConfigured, llmStream, resolveProvider, type ChatMessage } from '../services/llm.js';
import { fetchOpenAlexWork, fetchRelatedOpenAlex } from '../services/openalex.js';
import {
  extractPdfBuffer,
  fetchFullPaper,
  fetchOpenAccessFullText,
} from '../services/paperText.js';
import { fetchPubMedById } from '../services/pubmed.js';
import { enrichWithTldr, fetchS2Paper } from '../services/semanticScholar.js';
import { simplifyPaper } from '../services/simplify.js';
import {
  buildLiteratureReview,
  generateStudyDeck,
  lookupGlossary,
  translatePaper,
} from '../services/toolkit.js';
import { lookupUnpaywall } from '../services/unpaywall.js';
import type { Paper, SortMode, SourceFilter } from '../types.js';

export const api = Router();

const SOURCES: SourceFilter[] = [
  'all',
  'openalex',
  'arxiv',
  'semanticscholar',
  'ieee',
  'acm',
  'springer',
  'nature',
  'elsevier',
  'wiley',
  'science',
  'mdpi',
  'frontiers',
  'tandf',
  'oxford',
  'cambridge',
  'acs',
  'aps',
  'sage',
  'iop',
  'pubmed',
  'biorxiv',
  'medrxiv',
  'chemrxiv',
  'techrxiv',
  'psyarxiv',
  'socarxiv',
  'eartharxiv',
  'researchsquare',
  'preprintsorg',
  'ssrn',
  'osf',
  'crossref',
  'doaj',
  'hal',
  'plos',
  'zenodo',
  'eric',
];
const SORTS: SortMode[] = ['latest', 'cited', 'trending', 'relevance'];

const str = (v: unknown, max = 200): string =>
  typeof v === 'string' ? v.trim().slice(0, max) : '';

const listParam = (v: unknown, maxItems = 6): string[] =>
  str(v, 800)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, maxItems);

const strList = (v: unknown, maxItems = 10, maxLen = 120): string[] =>
  Array.isArray(v)
    ? v
        .map((x) => str(x, maxLen))
        .filter(Boolean)
        .slice(0, maxItems)
    : [];

const wrap =
  (fn: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

/** Dedicated stricter rate limiter for AI / LLM-backed endpoints. */
const llmLimiter = rateLimit({
  windowMs: 60_000,
  limit: config.llmRateLimit,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'AI rate limit reached — please wait a moment and try again.' },
});

api.get('/health', (_req, res) => {
  const resolved = isLlmConfigured() ? resolveProvider() : null;
  res.json({
    ok: true,
    uptime: process.uptime(),
    llmConfigured: isLlmConfigured(),
    llmProvider: resolved?.provider ?? null,
    llmModel: resolved?.model ?? null,
    groqKeyPoolSize: config.groqApiKeys.length,
    geminiFallbackConfigured: config.geminiApiKey.length > 0,
    cache: cacheStats(),
  });
});

api.get('/fields', (_req, res) => {
  res.json({ fields: FIELDS.map(({ slug, label }) => ({ slug, label })) });
});

/** /api/feed?source=&topic=&authors=&journals=&keywords=&cursor=&q=&sort=&limit= */
api.get(
  '/feed',
  wrap(async (req, res) => {
    const sourceRaw = str(req.query.source) as SourceFilter;
    const source: SourceFilter = SOURCES.includes(sourceRaw) ? sourceRaw : 'all';
    const q = str(req.query.q);
    const sortRaw = str(req.query.sort) as SortMode;
    const sort: SortMode = SORTS.includes(sortRaw) ? sortRaw : q ? 'relevance' : 'latest';
    const topics = listParam(req.query.topic ?? req.query.topics, 6);
    const authors = listParam(req.query.authors, 4);
    const journals = listParam(req.query.journals, 4);
    const keywords = listParam(req.query.keywords, 6);
    const limitNum = Number.parseInt(str(req.query.limit, 4), 10);
    const limit = Number.isFinite(limitNum) ? Math.min(30, Math.max(5, limitNum)) : 20;
    const parseYear = (v: unknown) => {
      const n = Number.parseInt(str(v, 4), 10);
      return Number.isFinite(n) && n >= 1900 && n <= 2030 ? n : undefined;
    };
    let yearFrom = parseYear(req.query.yearFrom);
    let yearTo = parseYear(req.query.yearTo);
    if (yearFrom && yearTo && yearFrom > yearTo) {
      [yearFrom, yearTo] = [yearTo, yearFrom];
    }
    const minCitRaw = Number.parseInt(str(req.query.minCitations, 7), 10);
    const minCitations =
      Number.isFinite(minCitRaw) && minCitRaw > 0 ? Math.min(1_000_000, minCitRaw) : undefined;
    const oaOnly = req.query.oa === 'true' || req.query.oa === '1';
    const excludeRetracted = req.query.noRetracted === 'true' || req.query.noRetracted === '1';
    const rawType = str(req.query.type, 20);
    const pubType = rawType === 'peer-reviewed' || rawType === 'preprint' ? rawType : undefined;
    const author = str(req.query.author, 100) || undefined;
    const journal = str(req.query.journal, 120) || undefined;
    const result = await getFeed({
      source,
      topics,
      authors,
      journals,
      keywords,
      q,
      sort,
      cursor: str(req.query.cursor, 2000),
      limit,
      yearFrom,
      yearTo,
      oaOnly: oaOnly || undefined,
      pubType,
      minCitations,
      author,
      journal,
      excludeRetracted: excludeRetracted || undefined,
    });
    res.json(result);
  }),
);

export async function loadPaper(id: string): Promise<Paper | null> {
  return cached(`paper:v2:${id}`, config.cacheTtl * 3, async () => {
    let paper: Paper | null = null;
    if (id.startsWith('arxiv:')) paper = await fetchArxivById(id.slice(6));
    else if (id.startsWith('s2:')) paper = await fetchS2Paper(id.slice(3));
    else if (id.startsWith('pubmed:')) paper = await fetchPubMedById(id.slice(7));
    else if (id.startsWith('epmc:')) {
      const [, src, ...rest] = id.split(':');
      if (src && rest.length) paper = await fetchEuropePmcById(src, rest.join(':'));
    } else if (id.startsWith('cr:')) paper = await fetchCrossrefByEncodedDoi(id.slice(3));
    else if (id.startsWith('doaj:')) paper = await fetchDoajById(id.slice(5));
    else if (id.startsWith('hal:')) paper = await fetchHalById(id.slice(4));
    else if (id.startsWith('plos:')) paper = await fetchPlosBySlug(id.slice(5));
    else if (id.startsWith('zenodo:')) paper = await fetchZenodoById(id.slice(7));
    else if (id.startsWith('eric:')) paper = await fetchEricById(id.slice(5));
    else if (id.startsWith('osf:')) paper = await fetchOsfPreprintById(id.slice(4));
    else if (/^W\d+$/.test(id)) paper = await fetchOpenAlexWork(id);
    if (!paper) return null;

    const [enrichedList, unpaywall] = await Promise.all([
      enrichWithTldr([paper]),
      paper.doi && !paper.pdfUrl ? lookupUnpaywall(paper.doi) : Promise.resolve(null),
    ]);
    const out = enrichedList[0] ?? paper;
    if (unpaywall) {
      return {
        ...out,
        isOpenAccess: Boolean(out.isOpenAccess || unpaywall.isOa),
        oaStatus: out.oaStatus ?? unpaywall.oaStatus,
        pdfUrl: out.pdfUrl ?? unpaywall.pdfUrl,
        oaUrl: out.oaUrl ?? unpaywall.pdfUrl ?? unpaywall.landingUrl,
      };
    }
    return out;
  });
}

export const VALID_PAPER_ID =
  /^(W\d+|arxiv:[\w./-]+|s2:[a-f0-9]+|pubmed:\d+|epmc:[A-Z]+:[\w.-]+|cr:[A-Za-z0-9_-]+|doaj:[a-f0-9]+|hal:[\w.-]+|plos:[\w.-]+|zenodo:\d+|eric:(ED|EJ)\d+|osf:[\w-]+)$/i;

api.get(
  '/paper/:id',
  wrap(async (req, res) => {
    const id = str(req.params.id, 180);
    if (!VALID_PAPER_ID.test(id)) {
      res.status(400).json({ error: 'Invalid paper id' });
      return;
    }
    const paper = await loadPaper(id);
    if (!paper) {
      res.status(404).json({ error: 'Paper not found or has no abstract' });
      return;
    }
    res.json({ paper });
  }),
);

api.get(
  '/paper/:id/oa',
  wrap(async (req, res) => {
    const id = str(req.params.id, 120);
    const paper = await loadPaper(id);
    if (!paper) {
      res.status(404).json({ error: 'Paper not found' });
      return;
    }
    const info = paper.doi ? await lookupUnpaywall(paper.doi) : null;
    res.json({
      isOa: Boolean(paper.isOpenAccess || info?.isOa),
      oaStatus: info?.oaStatus ?? paper.oaStatus ?? 'closed',
      pdfUrl: info?.pdfUrl ?? paper.pdfUrl ?? null,
      landingUrl: info?.landingUrl ?? paper.oaUrl ?? null,
    });
  }),
);

api.get(
  '/paper/:id/related',
  wrap(async (req, res) => {
    const id = str(req.params.id, 120);
    const paper = await loadPaper(id);
    if (!paper) {
      res.status(404).json({ error: 'Paper not found' });
      return;
    }
    const related = await cached(`related:${id}`, config.cacheTtl * 3, () =>
      fetchRelatedOpenAlex(paper),
    );
    res.json({ papers: related });
  }),
);

api.get(
  '/paper/:id/fulltext',
  wrap(async (req, res) => {
    const id = str(req.params.id, 180);
    if (!VALID_PAPER_ID.test(id)) {
      res.status(400).json({ error: 'Invalid paper id' });
      return;
    }
    const paper = await loadPaper(id);
    if (!paper) {
      res.status(404).json({ error: 'Paper not found' });
      return;
    }
    const full = await fetchFullPaper({
      paperId: paper.id,
      title: paper.title,
      doi: paper.doi,
      pdfUrl: paper.pdfUrl ?? paper.oaUrl,
      url: paper.url,
    });
    if (!full.available) {
      res.setHeader('Cache-Control', 'no-store');
    }
    res.json(full);
  }),
);

/** Extracts clean structured sections from a user-uploaded PDF (ephemeral, never stored). */
api.post(
  '/extract-pdf',
  wrap(async (req, res) => {
    const buf = Buffer.isBuffer(req.body) ? new Uint8Array(req.body) : null;
    if (!buf || buf.byteLength < 100) {
      res.status(400).json({ error: 'Upload a valid PDF file (max 4 MB).' });
      return;
    }
    const parsed = await extractPdfBuffer(buf, 'user', 'Uploaded PDF');
    if (!parsed) {
      res.status(422).json({
        error: 'Could not extract readable text from this PDF (it may be scanned or encrypted).',
      });
      return;
    }
    res.json(parsed);
  }),
);

api.get(
  '/paper/:id/graph',
  wrap(async (req, res) => {
    const id = str(req.params.id, 120);
    const paper = await loadPaper(id);
    if (!paper) {
      res.status(404).json({ error: 'Paper not found' });
      return;
    }
    const graph = await getCitationGraph(paper);
    res.json(graph);
  }),
);

api.get(
  '/explore',
  wrap(async (_req, res) => {
    res.json(await getExplore());
  }),
);

api.get(
  '/trending',
  wrap(async (_req, res) => {
    res.json({ papers: await getTrending(8) });
  }),
);

/** AI Simplify: returns ELI5, Student, Expert summaries, dataset extraction, takeaways, impact & limitations. */
api.post(
  '/simplify',
  llmLimiter,
  wrap(async (req, res) => {
    const body = (req.body ?? {}) as {
      paperId?: string;
      title?: string;
      abstract?: string;
      doi?: string | null;
      pdfUrl?: string | null;
      url?: string | null;
      customFullText?: string;
    };
    const title = str(body.title, 500);
    const abstract = str(body.abstract, 6000);
    if (!title || !abstract) {
      res.status(400).json({ error: 'title and abstract are required' });
      return;
    }
    const paperId = str(body.paperId, 120) || undefined;
    let doi = str(body.doi, 200) || null;
    let pdfUrl = str(body.pdfUrl, 500) || null;
    let url = str(body.url, 500) || null;
    if (paperId && !doi && !pdfUrl && VALID_PAPER_ID.test(paperId)) {
      const loaded = await loadPaper(paperId).catch(() => null);
      if (loaded) {
        doi = loaded.doi;
        pdfUrl = loaded.pdfUrl ?? loaded.oaUrl ?? null;
        url = loaded.url;
      }
    }
    const result = await simplifyPaper({
      paperId,
      title,
      abstract,
      doi,
      pdfUrl,
      url,
      customFullText: str(body.customFullText, 60_000) || null,
    });
    res.json(result);
  }),
);

/** Ask This Paper: streaming SSE chat using abstract + full paper text (arXiv HTML, PMC, OA PDF, or uploaded PDF). */
api.post('/chat', llmLimiter, async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as {
    paperId?: string;
    title?: string;
    authors?: string[];
    journal?: string;
    year?: number | null;
    doi?: string | null;
    pdfUrl?: string | null;
    url?: string | null;
    abstract?: string;
    customFullText?: string;
    messages?: { role?: string; content?: string }[];
  };
  const title = str(body.title, 500);
  const abstract = str(body.abstract, 6000);
  const history: ChatMessage[] = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map((m) => ({
      role: m.role as 'user' | 'assistant',
      content: m.content!.trim().slice(0, 2000),
    }))
    .filter((m) => m.content.length > 0)
    .slice(-12);

  if (!title || !abstract || history.length === 0) {
    res.status(400).json({ error: 'title, abstract, and at least one message are required' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const send = (payload: Record<string, unknown>) => {
    if (!res.writableEnded) res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  if (!isLlmConfigured()) {
    send({
      available: false,
      message:
        'Ask This Paper requires an LLM provider. Set LLM_API_KEY (and optional LLM_MODEL) in .env or Vercel Environment Variables to chat with papers.',
    });
    res.end();
    return;
  }

  const ac = new AbortController();
  req.on('close', () => ac.abort());

  try {
    const paperId = str(body.paperId, 120) || undefined;
    let doi = str(body.doi, 200) || null;
    let pdfUrl = str(body.pdfUrl, 500) || null;
    let url = str(body.url, 500) || null;
    if (paperId && !doi && !pdfUrl && VALID_PAPER_ID.test(paperId)) {
      const loaded = await loadPaper(paperId).catch(() => null);
      if (loaded) {
        doi = loaded.doi;
        pdfUrl = loaded.pdfUrl ?? loaded.oaUrl ?? null;
        url = loaded.url;
      }
    }
    const lastUserQuestion = [...history].reverse().find((m) => m.role === 'user')?.content;
    const fullText = await fetchOpenAccessFullText(
      {
        paperId,
        title,
        doi,
        pdfUrl,
        url,
        customFullText: str(body.customFullText, 60_000) || null,
      },
      32_000,
      lastUserQuestion,
    );
    const authorsLine = strList(body.authors, 8, 80).join(', ');
    const system = `You are a careful academic research assistant answering questions about ONE specific research paper.
Base your answers strictly on the provided paper content. Pay special attention to exact dataset names, sample sizes, splits, methodology, metrics, and limitations. If a detail is not in the provided text, say so explicitly rather than guessing. Be concise, clear, and well-structured using clean Markdown bullet points (use compact tables only when directly comparing items).

Paper Title: ${title}
Authors: ${authorsLine || 'Unknown'}
Venue: ${str(body.journal, 160)} (${body.year ?? 'n.d.'})
Abstract:
${abstract}
${fullText ? `\nFull Paper Excerpts (via ${fullText.sourceLabel}):\n${fullText.text}` : '\n(Only the abstract is available for this paper.)'}`;

    send({
      meta: {
        usedFullText: Boolean(fullText),
        fullTextSource: fullText?.sourceLabel,
      },
    });
    await llmStream(system, history, (delta) => send({ delta }), ac.signal);
    send({
      done: true,
      usedFullText: Boolean(fullText),
      fullTextSource: fullText?.sourceLabel,
    });
  } catch (err) {
    if (!ac.signal.aborted) {
      send({ error: err instanceof Error ? err.message : 'Chat stream failed' });
    }
  } finally {
    if (!res.writableEnded) res.end();
  }
});

/** Literature Review Builder: full-text + abstract comparison matrix, Related Work & research gaps across 2-20 papers. */
api.post(
  '/review',
  llmLimiter,
  wrap(async (req, res) => {
    const body = (req.body ?? {}) as {
      papers?: unknown;
      focus?: string;
      customFullTexts?: Record<string, unknown>;
    };
    const rawPapers = body.papers;
    if (!Array.isArray(rawPapers) || rawPapers.length < 2) {
      res.status(400).json({ error: 'Select at least 2 papers to generate a literature review.' });
      return;
    }
    const papers = rawPapers
      .filter((p): p is Paper =>
        Boolean(p && typeof p === 'object' && 'title' in p && 'abstract' in p),
      )
      .slice(0, 20);
    if (papers.length < 2) {
      res.status(400).json({ error: 'At least 2 valid papers with abstracts are required.' });
      return;
    }
    const focus = str(body.focus, 240) || undefined;
    const customFullTexts: Record<string, string> = {};
    if (body.customFullTexts && typeof body.customFullTexts === 'object') {
      for (const [k, v] of Object.entries(body.customFullTexts).slice(0, 20)) {
        const cleaned = str(v, 60_000);
        if (cleaned.length >= 200) customFullTexts[k] = cleaned;
      }
    }
    res.json(
      await buildLiteratureReview(
        papers,
        focus,
        Object.keys(customFullTexts).length ? customFullTexts : undefined,
      ),
    );
  }),
);

/** Glossary definition for technical terms (LLM contextual or Wikipedia REST fallback). */
api.post(
  '/glossary',
  llmLimiter,
  wrap(async (req, res) => {
    const body = (req.body ?? {}) as { term?: string; context?: string };
    const term = str(body.term, 80);
    if (term.length < 2) {
      res.status(400).json({ error: 'term is required' });
      return;
    }
    res.json(await lookupGlossary(term, str(body.context, 1200) || undefined));
  }),
);

/** Flashcards & multiple-choice quiz generator (abstract + open-access full text). */
api.post(
  '/flashcards',
  llmLimiter,
  wrap(async (req, res) => {
    const body = (req.body ?? {}) as {
      paperId?: string;
      title?: string;
      abstract?: string;
      doi?: string | null;
      pdfUrl?: string | null;
      url?: string | null;
      customFullText?: string;
    };
    const title = str(body.title, 500);
    const abstract = str(body.abstract, 6000);
    if (!title || !abstract) {
      res.status(400).json({ error: 'title and abstract are required' });
      return;
    }
    res.json(
      await generateStudyDeck({
        paperId: str(body.paperId, 120) || undefined,
        title,
        abstract,
        doi: str(body.doi, 200) || null,
        pdfUrl: str(body.pdfUrl, 500) || null,
        url: str(body.url, 500) || null,
        customFullText: str(body.customFullText, 60_000) || null,
      }),
    );
  }),
);

/** Side-by-side abstract translation (Bangla, Hindi, Arabic, etc.) via LLM or MyMemory fallback. */
api.post(
  '/translate',
  llmLimiter,
  wrap(async (req, res) => {
    const body = (req.body ?? {}) as {
      paperId?: string;
      title?: string;
      abstract?: string;
      targetLang?: string;
    };
    const title = str(body.title, 500);
    const abstract = str(body.abstract, 6000);
    const targetLang = str(body.targetLang, 12) || 'bn';
    if (!title || !abstract) {
      res.status(400).json({ error: 'title and abstract are required' });
      return;
    }
    res.json(
      await translatePaper({
        paperId: str(body.paperId, 120) || undefined,
        title,
        abstract,
        targetLang,
      }),
    );
  }),
);

/** Weekly / daily research digest generator (plus optional Resend email delivery). */
api.post(
  '/digest',
  wrap(async (req, res) => {
    const body = (req.body ?? {}) as {
      topics?: unknown;
      authors?: unknown;
      journals?: unknown;
      keywords?: unknown;
      period?: string;
      email?: string;
    };
    const period = body.period === 'daily' ? 'daily' : 'weekly';
    const emailRaw = str(body.email, 160);
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw) ? emailRaw : undefined;
    const digest = await generateDigest({
      topics: strList(body.topics, 6, 80),
      authors: strList(body.authors, 6, 100),
      journals: strList(body.journals, 6, 120),
      keywords: strList(body.keywords, 6, 80),
      period,
      email,
    });
    res.json(digest);
  }),
);
