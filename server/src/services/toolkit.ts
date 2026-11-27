import crypto from 'node:crypto';
import { cached } from '../cache/cache.js';
import type { Paper } from '../types.js';
import { cleanText } from '../utils/abstract.js';
import { fetchJson } from '../utils/http.js';
import { isLlmConfigured, llmJson, llmText } from './llm.js';
import { buildFocusedPaperContext, fetchFullPaper } from './paperText.js';

/* ---------- 1. Literature Review Builder ---------- */

export interface ReviewRow {
  paperId: string;
  title: string;
  citation: string;
  problem: string;
  method: string;
  dataset: string;
  results: string;
  limitations: string;
  usedFullText?: boolean;
  fullTextSource?: string;
}

export interface ReviewResult {
  available: boolean;
  table: ReviewRow[];
  relatedWork: string;
  themes: string[];
  gaps?: string[];
  focus?: string;
  fullTextCount?: number;
  message?: string;
}

async function mapPool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    promise.catch(() => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]);
}

function shortCitation(p: Pick<Paper, 'authors' | 'year'>): string {
  const first = p.authors[0]?.split(/\s+/).pop() ?? 'Unknown';
  const suffix =
    p.authors.length > 2
      ? ' et al.'
      : p.authors.length === 2
        ? ` & ${p.authors[1]!.split(/\s+/).pop()}`
        : '';
  return `${first}${suffix} (${p.year ?? 'n.d.'})`;
}

function deterministicFallbackTable(papers: Paper[]): ReviewRow[] {
  return papers.map((p) => ({
    paperId: p.id,
    title: p.title,
    citation: shortCitation(p),
    problem: p.topics.slice(0, 2).join(', ') || p.field,
    method: 'Configure LLM_API_KEY for automated method extraction',
    dataset: p.journal,
    results: p.tldr || `${p.abstract.slice(0, 160)}…`,
    limitations: `${p.citations} citations · ${p.year ?? 'n.d.'}`,
  }));
}

export async function buildLiteratureReview(
  papers: Paper[],
  focus?: string,
  customFullTexts?: Record<string, string>,
): Promise<ReviewResult> {
  const list = papers.slice(0, 20);
  const cleanFocus = focus?.trim().slice(0, 240) || '';
  if (!isLlmConfigured()) {
    return {
      available: false,
      table: deterministicFallbackTable(list),
      relatedWork: '',
      themes: [...new Set(list.flatMap((p) => p.topics.slice(0, 2)))].slice(0, 6),
      gaps: [],
      focus: cleanFocus || undefined,
      fullTextCount: 0,
      message:
        'Set LLM_API_KEY in your environment to synthesize full AI comparison matrices and draft Related Work paragraphs. Showing a structured metadata matrix below.',
    };
  }

  const customKey = customFullTexts
    ? Object.entries(customFullTexts)
        .filter(([, v]) => typeof v === 'string' && v.trim().length > 100)
        .map(([k, v]) => `${k}:${v.length}`)
        .sort()
        .join(',')
    : '';

  const hash = crypto
    .createHash('sha256')
    .update(
      `${cleanFocus.toLowerCase()}::${customKey}::${list
        .map((p) => p.id)
        .sort()
        .join('|')}`,
    )
    .digest('hex')
    .slice(0, 16);

  const generated = await cached<{
    table: ReviewRow[];
    relatedWork: string;
    themes: string[];
    gaps: string[];
    fullTextCount: number;
  }>(`review:v4:${hash}`, 60 * 60, async () => {
    // Scale per-paper full-text excerpt budget so 2–20 papers fit comfortably in context with rich dataset details.
    const perPaperBudget = list.length <= 4 ? 6000 : list.length <= 9 ? 3000 : 1500;

    // Fetch legal open-access full text (or user-attached PDF text) in parallel with bounded timeout.
    const enriched = await mapPool(list, 4, async (p) => {
      const full = await withTimeout(
        fetchFullPaper({
          paperId: p.id,
          title: p.title,
          doi: p.doi,
          pdfUrl: p.pdfUrl,
          url: p.url,
          customFullText: customFullTexts?.[p.id],
        }),
        6000,
      );
      const excerpt = full?.available
        ? buildFocusedPaperContext(
            full,
            perPaperBudget,
            `dataset benchmark sample size ${cleanFocus}`,
          )
        : '';
      return {
        paper: p,
        usedFullText: Boolean(excerpt),
        fullTextSource: excerpt ? full!.sourceLabel : undefined,
        excerpt,
      };
    });

    const fullTextCount = enriched.filter((e) => e.usedFullText).length;
    const metaById = new Map(enriched.map((e) => [e.paper.id, e]));

    const digest = enriched
      .map(
        ({ paper: p, excerpt, fullTextSource }, i) =>
          `[${i + 1}] id=${p.id} | cite=${shortCitation(p)} | title=${p.title} | journal=${p.journal} | coverage=${excerpt ? `FULL PAPER (${fullTextSource})` : 'ABSTRACT ONLY'}\nAbstract: ${p.abstract.slice(0, 950)}${
            excerpt
              ? `\nFull-Paper Excerpts (Datasets, Methods, Results, Limitations):\n${excerpt}`
              : ''
          }`,
      )
      .join('\n\n---\n\n');

    const system = `You are an academic research assistant writing a rigorous systematic literature review.
Return STRICT JSON matching:
{
  "themes": ["3 to 5 cross-cutting research themes"],
  "gaps": ["2 to 4 concrete open research gaps or future directions grounded across these papers"],
  "table": [
    {
      "paperId": "exact id from input",
      "title": "shortened clear title",
      "citation": "Author et al. (Year)",
      "problem": "research gap/problem addressed",
      "method": "concrete approach/architecture/study design",
      "dataset": "exact datasets, benchmarks, corpora, sample sizes, or splits from full paper/abstract (only write 'Not specified in available text' if genuinely absent)",
      "results": "main quantitative metrics or qualitative findings",
      "limitations": "key limitations or open gaps"
    }
  ],
  "relatedWork": "2-3 cohesive academic paragraphs synthesizing these papers with inline Author (Year) citations, contrasting methods, datasets, and remaining research gaps."
}
Prioritize exact dataset names, sample sizes, and quantitative numbers from Full-Paper Excerpts whenever provided. Never invent facts not supported by the provided text.`;

    const userPrompt = cleanFocus
      ? `Research focus / question: ${cleanFocus}\n\nSynthesize these ${list.length} papers with special attention to that focus:\n\n${digest}`
      : `Synthesize these ${list.length} papers:\n\n${digest}`;

    const raw = await llmJson<{
      table?: Partial<ReviewRow>[];
      relatedWork?: string;
      themes?: string[];
      gaps?: string[];
    }>(system, userPrompt, {
      maxTokens: 4600,
      temperature: 0.25,
    });

    const byId = new Map(list.map((p) => [p.id, p]));
    const table: ReviewRow[] = (raw.table ?? []).map((r, idx) => {
      const p = (r.paperId && byId.get(r.paperId)) || list[idx] || list[0]!;
      const info = metaById.get(p.id);
      const missing = info?.usedFullText
        ? 'Not specified in full text'
        : 'Not specified in abstract';
      return {
        paperId: p.id,
        title: String(r.title || p.title),
        citation: String(r.citation || shortCitation(p)),
        problem: String(r.problem || missing),
        method: String(r.method || missing),
        dataset: String(r.dataset || missing),
        results: String(r.results || missing),
        limitations: String(r.limitations || missing),
        usedFullText: Boolean(info?.usedFullText),
        fullTextSource: info?.fullTextSource,
      };
    });

    return {
      table: table.length ? table : deterministicFallbackTable(list),
      relatedWork: String(raw.relatedWork ?? '').trim(),
      themes: Array.isArray(raw.themes) ? raw.themes.map(String).filter(Boolean).slice(0, 6) : [],
      gaps: Array.isArray(raw.gaps) ? raw.gaps.map(String).filter(Boolean).slice(0, 5) : [],
      fullTextCount,
    };
  });

  return { available: true, focus: cleanFocus || undefined, ...generated };
}

/* ---------- 2. Glossary Tooltips (LLM + Live Wikipedia REST fallback) ---------- */

export interface GlossaryResult {
  term: string;
  definition: string;
  inContext?: string;
  source: 'ai' | 'wikipedia' | 'unavailable';
  url?: string;
}

export async function lookupGlossary(term: string, context?: string): Promise<GlossaryResult> {
  const clean = cleanText(term).slice(0, 80);
  const key = `glossary:${clean.toLowerCase()}:${isLlmConfigured() ? 'ai' : 'wiki'}:${context ? crypto.createHash('md5').update(context.slice(0, 200)).digest('hex').slice(0, 6) : ''}`;

  return cached<GlossaryResult>(key, 60 * 60 * 6, async () => {
    if (isLlmConfigured()) {
      try {
        const raw = await llmJson<{ definition?: string; inContext?: string }>(
          'Define the scientific or technical term clearly for a university student in STRICT JSON: { "definition": "1-2 sentence plain definition", "inContext": "1 sentence explaining how it is used in the given abstract (omit if no context)" }.',
          `Term: ${clean}${context ? `\n\nAbstract excerpt: ${context.slice(0, 800)}` : ''}`,
          { maxTokens: 900, temperature: 0.2 },
        );
        if (raw.definition) {
          return {
            term: clean,
            definition: raw.definition.trim(),
            inContext: raw.inContext?.trim(),
            source: 'ai',
          };
        }
      } catch {
        /* fall through to Wikipedia */
      }
    }

    // Free public fallback: Wikipedia REST Summary API
    try {
      const slug = encodeURIComponent(clean.replace(/\s+/g, '_'));
      const wiki = await fetchJson<{
        title?: string;
        extract?: string;
        content_urls?: { desktop?: { page?: string } };
      }>(`https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`, {
        service: 'Wikipedia',
        timeoutMs: 4000,
        retries: 0,
      });
      if (wiki.extract) {
        const sentences = wiki.extract
          .split(/(?<=[.!?])\s+/)
          .slice(0, 2)
          .join(' ');
        return {
          term: wiki.title || clean,
          definition: sentences,
          source: 'wikipedia',
          url: wiki.content_urls?.desktop?.page,
        };
      }
    } catch {
      /* not found */
    }

    return {
      term: clean,
      definition: `No quick definition found for “${clean}”. Configure LLM_API_KEY for paper-contextual AI glossary definitions.`,
      source: 'unavailable',
    };
  });
}

/* ---------- 3. Flashcards & Quiz Generator ---------- */

export interface Flashcard {
  front: string;
  back: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

export interface StudyDeckResult {
  available: boolean;
  cards: Flashcard[];
  quiz: QuizQuestion[];
  message?: string;
}

export async function generateStudyDeck(input: {
  paperId?: string;
  title: string;
  abstract: string;
  doi?: string | null;
  pdfUrl?: string | null;
  url?: string | null;
  customFullText?: string | null;
}): Promise<StudyDeckResult> {
  if (!isLlmConfigured()) {
    return {
      available: false,
      cards: [],
      quiz: [],
      message:
        'Set LLM_API_KEY in your environment to auto-generate flashcards and multiple-choice quizzes for exam and journal club prep.',
    };
  }

  const key = `study:v2:${input.paperId || input.title.slice(0, 80)}`;
  const deck = await cached<{ cards: Flashcard[]; quiz: QuizQuestion[] }>(
    key,
    60 * 60,
    async () => {
      const full = await withTimeout(
        fetchFullPaper({
          paperId: input.paperId,
          title: input.title,
          doi: input.doi,
          pdfUrl: input.pdfUrl,
          url: input.url,
          customFullText: input.customFullText,
        }),
        5000,
      );
      const excerpt = full?.available ? buildFocusedPaperContext(full, 12_000) : '';
      const raw = await llmJson<{ cards?: Flashcard[]; quiz?: QuizQuestion[] }>(
        `Create study materials from this research paper for exam and journal-club prep.
Return STRICT JSON:
{
  "cards": [{ "front": "concise question or concept", "back": "clear 1-2 sentence answer grounded in the paper" }],
  "quiz": [{ "question": "conceptual multiple-choice question (can cover methods, datasets, or findings)", "options": ["A", "B", "C", "D"], "answerIndex": 0, "explanation": "1 sentence explaining why" }]
}
Generate 4 flashcards and 3 quiz questions. Stay strictly faithful to the provided paper text.`,
        `Title: ${input.title}\n\nAbstract:\n${input.abstract}${excerpt ? `\n\nFull Paper Excerpts:\n${excerpt}` : ''}`,
        { maxTokens: 2400, temperature: 0.3 },
      );
      return {
        cards: (raw.cards ?? []).filter((c) => c?.front && c?.back).slice(0, 6),
        quiz: (raw.quiz ?? [])
          .filter((q) => q?.question && Array.isArray(q.options) && q.options.length >= 2)
          .map((q) => ({
            question: String(q.question),
            options: q.options.map(String).slice(0, 4),
            answerIndex: Math.min(q.options.length - 1, Math.max(0, Number(q.answerIndex) || 0)),
            explanation: String(q.explanation ?? ''),
          }))
          .slice(0, 5),
      };
    },
  );

  return { available: true, ...deck };
}

/* ---------- 4. Side-by-Side Abstract Translation (LLM + MyMemory fallback) ---------- */

const LANG_NAMES: Record<string, string> = {
  bn: 'Bangla (Bengali)',
  hi: 'Hindi',
  ar: 'Arabic',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  pt: 'Portuguese',
  'zh-CN': 'Simplified Chinese',
  ja: 'Japanese',
  ko: 'Korean',
  tr: 'Turkish',
  id: 'Indonesian',
};

export interface TranslateResult {
  targetLang: string;
  languageLabel: string;
  translatedTitle: string;
  translatedAbstract: string;
  provider: 'ai' | 'mymemory';
}

function splitChunks(text: string, maxLen = 450): string[] {
  const sentences = text.split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  let cur = '';
  for (const s of sentences) {
    if ((cur + ' ' + s).trim().length > maxLen) {
      if (cur) chunks.push(cur.trim());
      cur = s.slice(0, maxLen);
    } else {
      cur = `${cur} ${s}`.trim();
    }
  }
  if (cur) chunks.push(cur.trim());
  return chunks.slice(0, 6);
}

export async function translatePaper(input: {
  paperId?: string;
  title: string;
  abstract: string;
  targetLang: string;
}): Promise<TranslateResult> {
  const lang = input.targetLang.trim() || 'bn';
  const languageLabel = LANG_NAMES[lang] ?? lang;
  const key = `translate:${input.paperId || input.title.slice(0, 60)}:${lang}:${isLlmConfigured() ? 'ai' : 'mm'}`;

  return cached<TranslateResult>(key, 60 * 60 * 6, async () => {
    if (isLlmConfigured()) {
      try {
        const raw = await llmText(
          `Translate this academic paper title and abstract accurately into ${languageLabel}. Preserve technical clarity and natural academic tone. Reply in this exact plain-text format (no markdown, no extra commentary):
TITLE: <translated title>
ABSTRACT:
<translated abstract>`,
          `Title: ${input.title}\n\nAbstract:\n${input.abstract}`,
          { maxTokens: 3200, temperature: 0.2 },
        );
        const titleMatch = raw.match(/TITLE:\s*(.+)/i);
        const absMatch = raw.match(/ABSTRACT:\s*([\s\S]+)/i);
        const translatedAbstract = (absMatch?.[1] ?? raw).trim();
        const translatedTitle = (titleMatch?.[1] ?? input.title).trim();
        if (translatedAbstract.length > 10) {
          return {
            targetLang: lang,
            languageLabel,
            translatedTitle,
            translatedAbstract,
            provider: 'ai',
          };
        }
      } catch {
        /* fall through to MyMemory */
      }
    }

    // Free public fallback: MyMemory translation API (chunked to respect 500-char limit)
    const translateChunk = async (q: string) => {
      const params = new URLSearchParams({ q, langpair: `en|${lang}` });
      const res = await fetchJson<{ responseData?: { translatedText?: string } }>(
        `https://api.mymemory.translated.net/get?${params}`,
        { service: 'MyMemory', timeoutMs: 6000, retries: 0 },
      );
      return cleanText(res.responseData?.translatedText || q);
    };

    const chunks = splitChunks(input.abstract, 440);
    const [tTitle, ...tParts] = await Promise.all([
      translateChunk(input.title.slice(0, 440)),
      ...chunks.map(translateChunk),
    ]);
    return {
      targetLang: lang,
      languageLabel,
      translatedTitle: tTitle,
      translatedAbstract: tParts.join(' '),
      provider: 'mymemory',
    };
  });
}
