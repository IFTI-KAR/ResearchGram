import { XMLParser } from 'fast-xml-parser';
import { fetchText } from '../utils/http.js';
import { cleanText } from '../utils/abstract.js';
import { arxivCategoryName, fieldSlugFromArxiv } from './fields.js';
import type { Paper, SortMode } from '../types.js';

const BASE = 'https://export.arxiv.org/api/query';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  isArray: (name) => ['entry', 'author', 'category', 'link'].includes(name),
});

export const DEFAULT_ARXIV_CATS = [
  'cs.AI',
  'cs.LG',
  'cs.CL',
  'cs.CV',
  'cs.RO',
  'cs.CR',
  'stat.ML',
  'physics.*',
  'quant-ph',
  'astro-ph.*',
  'math.*',
  'q-bio.*',
  'econ.*',
  'cond-mat.*',
  'hep-th',
];

interface RawLink {
  '@_href'?: string;
  '@_rel'?: string;
  '@_title'?: string;
  '@_type'?: string;
}
interface RawEntry {
  id?: string;
  title?: string;
  summary?: string;
  published?: string;
  author?: { name?: string; 'arxiv:affiliation'?: string | { '#text'?: string } }[];
  category?: { '@_term'?: string }[];
  link?: RawLink[];
  'arxiv:primary_category'?: { '@_term'?: string };
  'arxiv:journal_ref'?: string | { '#text'?: string };
  'arxiv:doi'?: string | { '#text'?: string };
}

const text = (v: string | { '#text'?: string } | undefined): string =>
  typeof v === 'string' ? v : (v?.['#text'] ?? '');

const https = (u: string) => u.replace(/^http:\/\//, 'https://');

/** `http://arxiv.org/abs/2611.34942v1` -> `2611.34942` (also old-style `hep-th/9901001`). */
export function arxivIdFromUrl(url: string): string {
  return url.replace(/^https?:\/\/arxiv\.org\/abs\//, '').replace(/v\d+$/, '');
}

export function normalizeArxivEntry(e: RawEntry, maxAuthors = 40): Paper | null {
  const title = cleanText(e.title ?? '');
  const abstract = cleanText(e.summary ?? '');
  if (!title || !abstract || !e.id) return null;

  const aid = arxivIdFromUrl(e.id);
  const cats = (e.category ?? []).map((c) => c['@_term'] ?? '').filter(Boolean);
  const primary = e['arxiv:primary_category']?.['@_term'] ?? cats[0] ?? '';
  const links = e.link ?? [];
  const pdf = links.find((l) => l['@_title'] === 'pdf' || l['@_type'] === 'application/pdf');
  const abs = links.find((l) => l['@_rel'] === 'alternate');
  const journalRef = cleanText(text(e['arxiv:journal_ref']));
  const institutions = [
    ...new Set(
      (e.author ?? []).map((a) => cleanText(text(a['arxiv:affiliation']))).filter(Boolean),
    ),
  ];
  const topics = [...new Set(cats.map(arxivCategoryName))].slice(0, 5);
  const published = e.published ?? null;
  // arXiv DataCite DOI: lets us de-duplicate against OpenAlex's copy of the same preprint
  const doi = cleanText(text(e['arxiv:doi'])) || `10.48550/arXiv.${aid}`;

  return {
    id: `arxiv:${aid}`,
    title,
    abstract,
    authors: (e.author ?? [])
      .map((a) => cleanText(a.name ?? ''))
      .filter(Boolean)
      .slice(0, maxAuthors),
    institutions,
    journal: journalRef || `arXiv${primary ? ` · ${primary}` : ''}`,
    year: published ? Number.parseInt(published.slice(0, 4), 10) : null,
    date: published,
    citations: 0,
    doi,
    pdfUrl: https(pdf?.['@_href'] ?? `https://arxiv.org/pdf/${aid}`),
    url: https(abs?.['@_href'] ?? `https://arxiv.org/abs/${aid}`),
    topics,
    source: 'arxiv',
    field: fieldSlugFromArxiv(primary),
    isOpenAccess: true,
    oaStatus: 'green',
    oaUrl: https(pdf?.['@_href'] ?? `https://arxiv.org/pdf/${aid}`),
    publicationType: 'preprint',
    retracted: false,
  };
}

export function parseArxivFeed(xml: string, maxAuthors = 40): { papers: Paper[]; total: number } {
  const doc = parser.parse(xml) as {
    feed?: { entry?: RawEntry[]; 'opensearch:totalResults'?: number | string };
  };
  const entries = doc.feed?.entry ?? [];
  const papers = entries
    .map((e) => normalizeArxivEntry(e, maxAuthors))
    .filter((p): p is Paper => p !== null);
  const total = Number(doc.feed?.['opensearch:totalResults'] ?? 0) || 0;
  return { papers, total };
}

/** arXiv asks for ≤1 request / 3 s. Calls are serialised with a minimum gap. */
let chain: Promise<unknown> = Promise.resolve();
let lastCall = 0;
function throttled<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(async () => {
    const wait = Math.max(0, lastCall + 3000 - Date.now());
    if (wait) await new Promise((r) => setTimeout(r, wait));
    lastCall = Date.now();
    return fn();
  });
  chain = run.catch(() => undefined);
  return run;
}

const quote = (s: string) => `"${s.replace(/["()]/g, ' ').trim()}"`;

export function buildArxivQuery(opts: {
  cats: string[];
  texts: string[];
  q?: string;
  yearFrom?: number;
  yearTo?: number;
}): string {
  const catPart = opts.cats.length ? `(${opts.cats.map((c) => `cat:${c}`).join(' OR ')})` : '';
  const words = (opts.q ?? '')
    .split(/\s+/)
    .map((w) => w.replace(/[^\w-]/g, ''))
    .filter(Boolean);
  let textPart = '';
  if (words.length) textPart = `(${words.map((w) => `all:${w}`).join(' AND ')})`;
  else if (opts.texts.length)
    textPart = `(${opts.texts.map((t) => `all:${quote(t)}`).join(' OR ')})`;
  const base =
    catPart && textPart
      ? opts.q
        ? `${textPart} AND ${catPart}`
        : `${catPart} OR ${textPart}`
      : catPart || textPart;
  if (opts.yearFrom || opts.yearTo) {
    const from = `${opts.yearFrom ?? 1991}01010000`;
    const to = `${opts.yearTo ?? new Date().getFullYear()}12312359`;
    const datePart = `submittedDate:[${from} TO ${to}]`;
    return base ? `(${base}) AND ${datePart}` : datePart;
  }
  return base;
}

export async function fetchArxivPage(opts: {
  query: string;
  start: number;
  max: number;
  sort?: SortMode;
  hasTextQuery?: boolean;
  timeoutMs?: number;
}): Promise<{ papers: Paper[]; total: number }> {
  const sortBy = opts.sort === 'relevance' && opts.hasTextQuery ? 'relevance' : 'submittedDate';
  const params = new URLSearchParams({
    search_query: opts.query,
    start: String(opts.start),
    max_results: String(opts.max),
    sortBy,
    sortOrder: 'descending',
  });
  const xml = await throttled(() =>
    fetchText(`${BASE}?${params}`, {
      service: 'arXiv',
      timeoutMs: opts.timeoutMs ?? 6000,
      retries: 0,
    }),
  );
  return parseArxivFeed(xml);
}

export async function fetchArxivById(aid: string): Promise<Paper | null> {
  const params = new URLSearchParams({ id_list: aid, max_results: '1' });
  const xml = await throttled(() =>
    fetchText(`${BASE}?${params}`, { service: 'arXiv', timeoutMs: 12000 }),
  );
  return parseArxivFeed(xml, 300).papers[0] ?? null;
}
