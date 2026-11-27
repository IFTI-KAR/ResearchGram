import { describe, expect, it } from 'vitest';
import { collectGroqKeys } from '../config.js';
import type { Paper } from '../types.js';
import { renderDigestHtml, renderDigestMarkdown } from './digest.js';
import { GROQ_BASE_URL, parseLlmJson, pickGroqKeys, resolveProvider } from './llm.js';

const samplePaper: Paper = {
  id: 'W99',
  title: 'Test Paper <1>',
  abstract: 'We evaluate a novel approach for fast inference on biological graphs.',
  authors: ['Ada Lovelace', 'Grace Hopper'],
  institutions: ['Analytical U'],
  journal: 'Nature',
  year: 2026,
  date: '2026-11-20',
  citations: 12,
  doi: '10.1000/test',
  pdfUrl: 'https://example.org/p.pdf',
  url: 'https://doi.org/10.1000/test',
  topics: ['Biology'],
  source: 'openalex',
  field: 'biology',
  isOpenAccess: true,
  publicationType: 'peer-reviewed',
  retracted: false,
};

describe('parseLlmJson', () => {
  it('parses raw JSON, fenced JSON, trailing commas, and JSON surrounded by prose', () => {
    expect(parseLlmJson<{ a: number }>('{"a": 1}')).toEqual({ a: 1 });
    expect(parseLlmJson<{ a: number }>('```json\n{"a": 2}\n```')).toEqual({ a: 2 });
    expect(parseLlmJson<{ a: number }>('Here is the JSON:\n{"a": 3,}\nDone.')).toEqual({ a: 3 });
  });

  it('throws on invalid JSON', () => {
    expect(() => parseLlmJson('not json at all')).toThrow();
  });
});

describe('resolveProvider', () => {
  it('routes openai/gpt-oss-120b and gsk_ keys to Groq automatically', () => {
    expect(
      resolveProvider({
        explicit: 'auto',
        model: 'openai/gpt-oss-120b',
        apiKey: 'gsk_test',
        baseUrl: '',
      }),
    ).toEqual({
      provider: 'groq',
      model: 'openai/gpt-oss-120b',
      baseUrl: GROQ_BASE_URL,
    });
  });

  it('detects Gemini and Anthropic providers from model names', () => {
    expect(
      resolveProvider({
        explicit: 'auto',
        model: 'gemini-2.5-flash',
        apiKey: 'AIzaTest',
        baseUrl: '',
      }).provider,
    ).toBe('gemini');
    expect(
      resolveProvider({
        explicit: 'auto',
        model: 'claude-3-5-haiku-latest',
        apiKey: 'sk-ant-test',
        baseUrl: '',
      }).provider,
    ).toBe('anthropic');
  });

  it('collects, deduplicates, orders, and rotates Groq key pools', () => {
    const keys = collectGroqKeys({
      GROQ_API_KEY: 'gsk_a',
      GROQ_API_KEY_1: 'gsk_a',
      GROQ_API_KEY_2: 'gsk_b',
      GROQ_API_KEY_10: 'gsk_c',
      GROQ_API_KEYS: 'gsk_d, gsk_b',
    });
    expect(keys).toEqual(['gsk_d', 'gsk_b', 'gsk_a', 'gsk_c']);
    const first = pickGroqKeys(keys, 2);
    const second = pickGroqKeys(keys, 2);
    expect(first).toHaveLength(2);
    expect(second).toHaveLength(2);
    expect(first[0]).not.toBe(second[0]);
  });
});

describe('digest renderers', () => {
  it('renders Markdown and escaped HTML digests', () => {
    const sections = [{ kind: 'topic' as const, label: 'Biology', papers: [samplePaper] }];
    const md = renderDigestMarkdown(sections, 'weekly');
    expect(md).toContain('# Researchgram Weekly Research Digest');
    expect(md).toContain('Test Paper <1>');
    expect(md).toContain('Ada Lovelace et al.');

    const html = renderDigestHtml(sections, 'daily');
    expect(html).toContain('Researchgram Daily Research Digest');
    expect(html).toContain('Test Paper &lt;1&gt;');
  });
});
