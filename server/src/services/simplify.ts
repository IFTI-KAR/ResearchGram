import { cached } from '../cache/cache.js';
import { isLlmConfigured, llmJson, resolveProvider } from './llm.js';

export type SimplifyLevel = 'eli5' | 'student' | 'expert';

export interface SimplifyResult {
  eli5: string;
  studentLevel: string;
  expertLevel: string;
  keyTakeaways: string[];
  whyItMatters: string;
  limitations: string[];
}

export interface SimplifyResponse extends Partial<SimplifyResult> {
  available: boolean;
  provider?: string;
  model?: string;
  message?: string;
}

const SYSTEM = `You are an expert science communicator helping university students and researchers understand papers accurately.
Given a paper's title and abstract, return STRICT JSON matching this exact schema:
{
  "eli5": "2-3 crystal-clear sentences explaining the paper in plain everyday language with an intuitive analogy if helpful (no jargon).",
  "studentLevel": "3-4 sentences tailored to an undergraduate/graduate student: problem, core method, and headline result.",
  "expertLevel": "2-3 concise technical sentences highlighting methodological novelty, positioning, and empirical findings.",
  "keyTakeaways": ["3 to 4 crisp bullet points"],
  "whyItMatters": "1-2 sentences explaining real-world or scientific impact.",
  "limitations": ["2 to 3 honest caveats, scope limits, or open questions grounded in the abstract (never invent fake numbers)."]
}
Stay faithful to the abstract; never fabricate metrics or claims.`;

/**
 * Generates and caches multi-level AI summaries by paper ID (1 hour TTL).
 * Returns `{ available: false }` cleanly when `LLM_API_KEY` is not set.
 */
export async function simplifyPaper(input: {
  paperId?: string;
  title: string;
  abstract: string;
}): Promise<SimplifyResponse> {
  if (!isLlmConfigured()) {
    return {
      available: false,
      message:
        'Set LLM_API_KEY (and optional LLM_MODEL) in your environment to enable AI Simplify across ELI5, Student, and Expert levels.',
    };
  }

  const { provider, model } = resolveProvider();
  const key = `simplify:v2:${input.paperId || input.title.slice(0, 80)}`;
  const result = await cached<SimplifyResult>(key, 60 * 60, async () => {
    const raw = await llmJson<Partial<SimplifyResult>>(
      SYSTEM,
      `Title: ${input.title}\n\nAbstract:\n${input.abstract}`,
      { maxTokens: 2200, temperature: 0.25 },
    );
    return {
      eli5: String(raw.eli5 ?? '').trim(),
      studentLevel: String(raw.studentLevel ?? '').trim(),
      expertLevel: String(raw.expertLevel ?? '').trim(),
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
    };
  });

  return { available: true, provider, model, ...result };
}
