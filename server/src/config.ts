import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const here = path.dirname(fileURLToPath(import.meta.url));
export const rootDir = path.resolve(here, '../..');
dotenv.config({ path: path.join(rootDir, '.env') });

const int = (v: string | undefined, d: number) => {
  const n = Number.parseInt(v ?? '', 10);
  return Number.isFinite(n) && n > 0 ? n : d;
};

const rawMailto = process.env.OPENALEX_MAILTO?.trim() || 'researchgram@example.com';
const rawUnpaywall = process.env.UNPAYWALL_EMAIL?.trim() || '';
const unpaywallEmail =
  rawUnpaywall && !rawUnpaywall.endsWith('@example.com')
    ? rawUnpaywall
    : !rawMailto.endsWith('@example.com')
      ? rawMailto
      : 'contact@researchgram.app';

export type LlmProviderName = 'auto' | 'groq' | 'gemini' | 'openai' | 'anthropic';

/** Collect deduplicated Groq keys from GROQ_API_KEYS, GROQ_API_KEY, GROQ_API_KEY_1..N, and LLM_API_KEY. */
export function collectGroqKeys(env: Record<string, string | undefined>): string[] {
  const raw: string[] = [];
  if (env.GROQ_API_KEYS) {
    raw.push(...env.GROQ_API_KEYS.split(/[\s,]+/));
  }
  if (env.GROQ_API_KEY) raw.push(env.GROQ_API_KEY);
  const numbered = Object.keys(env)
    .filter((k) => /^GROQ_API_KEY_\d+$/.test(k))
    .sort((a, b) => Number(a.split('_').pop()) - Number(b.split('_').pop()));
  for (const k of numbered) {
    if (env[k]) raw.push(env[k]!);
  }
  if (env.LLM_API_KEY?.trim().startsWith('gsk_')) raw.push(env.LLM_API_KEY);
  return [...new Set(raw.map((s) => s.trim()).filter(Boolean))];
}

const groqApiKeys = collectGroqKeys(process.env);
const geminiApiKey =
  process.env.GEMINI_API_KEY?.trim() ||
  (process.env.LLM_API_KEY?.trim().startsWith('AIza') ||
  process.env.LLM_API_KEY?.trim().startsWith('AQ.')
    ? process.env.LLM_API_KEY.trim()
    : '');

export const config = {
  port: int(process.env.PORT, 8787),
  mailto: rawMailto,
  openAlexKey: process.env.OPENALEX_API_KEY?.trim() || '',
  s2Key: process.env.SEMANTIC_SCHOLAR_KEY?.trim() || '',
  unpaywallEmail,
  groqApiKeys,
  geminiApiKey,
  llmApiKey: process.env.LLM_API_KEY?.trim() || groqApiKeys[0] || geminiApiKey || '',
  llmProvider: (process.env.LLM_PROVIDER?.trim().toLowerCase() || 'auto') as LlmProviderName,
  llmModel: process.env.LLM_MODEL?.trim() || 'openai/gpt-oss-120b',
  geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
  llmBaseUrl: process.env.LLM_BASE_URL?.trim().replace(/\/+$/, '') || '',
  digestEmailEnabled: process.env.DIGEST_EMAIL_ENABLED === 'true',
  resendApiKey: process.env.RESEND_API_KEY?.trim() || '',
  digestFromEmail:
    process.env.DIGEST_FROM_EMAIL?.trim() || 'Researchgram <digest@researchgram.app>',
  cacheTtl: int(process.env.CACHE_TTL_SECONDS, 600),
  rateLimit: int(process.env.RATE_LIMIT_PER_MINUTE, 120),
  llmRateLimit: int(process.env.LLM_RATE_LIMIT_PER_MINUTE, 20),
  corsOrigins: (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  isProd: process.env.NODE_ENV === 'production',
  clientDist: path.join(rootDir, 'client/dist'),
};

export const userAgent = `Researchgram/1.0 (mailto:${config.mailto})`;
