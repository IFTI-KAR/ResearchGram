import crypto from 'node:crypto';
import { cached } from '../cache/cache.js';
import { isLlmConfigured, llmJson, resolveProvider } from './llm.js';
import { buildFocusedPaperContext, fetchFullPaper } from './paperText.js';

export type SimplifyLevel = 'eli5' | 'student' | 'expert';

export interface SimplifyResult {
  eli5: string;
  studentLevel: string;
  expertLevel: string;
  dataset: string;
  keyTakeaways: string[];
  whyItMatters: string;
  limitations: string[];
  usedFullText: boolean;
  fullTextSource?: string;
}

export interface SimplifyResponse extends Partial<SimplifyResult> {
  available: boolean;
  provider?: string;
  model?: string;
  message?: string;
}

const SYSTEM = `You are an expert science communicator helping university students and researchers understand papers accurately.
Given a paper's title, abstract, and (when available) full-paper sections (datasets, methodology, experiments, results, limitations), return STRICT JSON matching this exact schema:
{
  "eli5": "2-3 crystal-clear sentences explaining the paper in plain everyday language with an intuitive analogy if helpful (no jargon).",
  "studentLevel": "3-4 sentences tailored to an undergraduate/graduate student: problem, core method, dataset/evaluation, and headline result.",
  "expertLevel": "2-3 concise technical sentences highlighting methodological novelty, experimental setup/datasets, and quantitative empirical findings.",
  "dataset": "Concise 1-2 sentence summary naming the exact datasets, benchmarks, corpora, sample sizes, or study cohorts used (or 'Not specified in abstract' if only abstract is provided and no dataset is mentioned).",
  "keyTakeaways": ["3 to 4 crisp bullet points"],
  "whyItMatters": "1-2 sentences explaining real-world or scientific impact.",
  "limitations": ["2 to 3 honest caveats, scope limits, or open questions grounded in the provided text (never invent fake numbers)."]
}
Stay strictly faithful to the provided text; never fabricate dataset names, sample sizes, or metrics.`;

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    promise.catch(() => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]);
}

/**
 * Generates and caches multi-level AI summaries by paper ID (1 hour TTL),
 * automatically enriching with open-access full text (arXiv HTML, PMC, or OA PDF) when available.
 */
export async function simplifyPaper(input: {
  paperId?: string;
  title: string;
  abstract: string;
  doi?: string | null;
  pdfUrl?: string | null;
  url?: string | null;
  customFullText?: string | null;
}): Promise<SimplifyResponse> {
  if (!isLlmConfigured()) {
    return {
      available: false,
      message:
        'Set LLM_API_KEY (and optional LLM_MODEL) in your environment to enable AI Simplify across ELI5, Student, and Expert levels.',
    };
  }

  const { provider, model } = resolveProvider();
  const customHash = input.customFullText
    ? crypto.createHash('md5').update(input.customFullText.slice(0, 500)).digest('hex').slice(0, 8)
    : '';
  const key = `simplify:v4:${input.paperId || input.title.slice(0, 80)}:${customHash}`;

  const result = await cached<SimplifyResult>(key, 60 * 60, async () => {
    const full = await withTimeout(
      fetchFullPaper({
        paperId: input.paperId,
        title: input.title,
        doi: input.doi,
        pdfUrl: input.pdfUrl,
        url: input.url,
        customFullText: input.customFullText,
      }),
      6000,
    );
    const fullExcerpt = full?.available
      ? buildFocusedPaperContext(full, 20_000, 'dataset benchmark size method results limitations')
      : '';

    const prompt = `Title: ${input.title}

Abstract:
${input.abstract}${
      fullExcerpt
        ? `\n\nFull Paper Excerpts (Datasets, Methods, Results & Limitations — via ${full!.sourceLabel}):\n${fullExcerpt}`
        : '\n\n(Only the abstract is available for this paper.)'
    }`;

    const raw = await llmJson<Partial<SimplifyResult>>(SYSTEM, prompt, {
      maxTokens: 2500,
      temperature: 0.25,
    });

    return {
      eli5: String(raw.eli5 ?? '').trim(),
      studentLevel: String(raw.studentLevel ?? '').trim(),
      expertLevel: String(raw.expertLevel ?? '').trim(),
      dataset: String(raw.dataset ?? '').trim(),
      keyTakeaways: Array.isArray(raw.keyTakeaways)
        ? raw.keyTakeaways
            .map((x) => String(x).trim())
            .filter(Boolean)
            .slice(0, 5)
        : [],
      whyItMatters: String(raw.whyItMatters ?? '').trim(),
      limitations: Array.isArray(raw.limitations)
        ? raw.limitations
            .map((x) => String(x).trim())
            .filter(Boolean)
            .slice(0, 4)
        : [],
      usedFullText: Boolean(fullExcerpt),
      fullTextSource: fullExcerpt ? full!.sourceLabel : undefined,
    };
  });

  return { available: true, provider, model, ...result };
}
