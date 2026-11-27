import NodeCache from 'node-cache';
import { config } from '../config.js';
import { fetchJson } from '../utils/http.js';
import { cleanText } from '../utils/abstract.js';
import { normalizeDoi } from '../utils/dedupe.js';
import type { Paper } from '../types.js';

const BASE = 'https://api.semanticscholar.org/graph/v1';
const FIELDS =
  'title,abstract,authors,authors.affiliations,year,publicationDate,citationCount,tldr,openAccessPdf,fieldsOfStudy,venue,externalIds,url';

interface S2Paper {
  paperId: string;
  title?: string | null;
  abstract?: string | null;
  authors?: { name?: string; affiliations?: string[] }[];
  year?: number | null;
  publicationDate?: string | null;
  citationCount?: number;
  tldr?: { text?: string | null } | null;
  openAccessPdf?: { url?: string } | null;
  fieldsOfStudy?: string[] | null;
  venue?: string | null;
  externalIds?: { DOI?: string; ArXiv?: string } | null;
  url?: string;
}

const S2_FIELD_SLUG: Record<string, string> = {
  'Computer Science': 'cs',
  Medicine: 'medicine',
  Physics: 'physics',
  Biology: 'biology',
  Chemistry: 'chemistry',
  Economics: 'economics',
  'Environmental Science': 'climate',
  Mathematics: 'math',
  Psychology: 'psychology',
  Engineering: 'engineering',
  'Materials Science': 'materials',
  Sociology: 'social',
  'Political Science': 'social',
  Geology: 'climate',
  Business: 'economics',
  'Agricultural and Food Sciences': 'biology',
};

export function normalizeS2Paper(p: S2Paper): Paper | null {
  const title = cleanText(p.title ?? '');
  const abstract = cleanText(p.abstract ?? '');
  if (!title || !abstract) return null;
  const doi =
    normalizeDoi(p.externalIds?.DOI) ??
    (p.externalIds?.ArXiv ? `10.48550/arXiv.${p.externalIds.ArXiv}` : null);
  const fos = p.fieldsOfStudy ?? [];
  return {
    id: `s2:${p.paperId}`,
    title,
    abstract,
    tldr: p.tldr?.text ? cleanText(p.tldr.text) : undefined,
    authors: (p.authors ?? [])
      .map((a) => cleanText(a.name ?? ''))
      .filter(Boolean)
      .slice(0, 40),
    institutions: [
      ...new Set((p.authors ?? []).flatMap((a) => a.affiliations ?? []).filter(Boolean)),
    ].slice(0, 8),
    journal: p.venue?.trim() || 'Semantic Scholar',
    year: p.year ?? null,
    date: p.publicationDate ?? (p.year ? `${p.year}-01-01` : null),
    citations: p.citationCount ?? 0,
    doi,
    pdfUrl: p.openAccessPdf?.url || null,
    url: doi
      ? `https://doi.org/${doi}`
      : (p.url ?? `https://www.semanticscholar.org/paper/${p.paperId}`),
    topics: fos.slice(0, 5),
    source: 'semanticscholar',
    field: S2_FIELD_SLUG[fos[0] ?? ''] ?? 'other',
    isOpenAccess: Boolean(p.openAccessPdf?.url),
    oaUrl: p.openAccessPdf?.url || null,
    publicationType:
      p.externalIds?.ArXiv && !p.venue ? 'preprint' : p.venue ? 'peer-reviewed' : 'other',
  };
}

const headers = (): Record<string, string> => (config.s2Key ? { 'x-api-key': config.s2Key } : {});

/** Simple circuit breaker: after a 429/failure, stay away for a minute. */
let blockedUntil = 0;
const tldrCache = new NodeCache({ stdTTL: 60 * 60 * 24, useClones: false, maxKeys: 5000 });
type TldrHit = { tldr: string | null; pdf: string | null };

export async function searchSemanticScholar(opts: {
  query: string;
  offset: number;
  limit: number;
  yearFrom?: number;
  yearTo?: number;
  sort?: import('../types.js').SortMode;
}) {
  const params = new URLSearchParams({
    query: opts.query,
    offset: String(opts.offset),
    limit: String(opts.limit),
    fields: FIELDS,
  });
  if (opts.yearFrom || opts.yearTo) {
    params.set('year', `${opts.yearFrom ?? 1900}-${opts.yearTo ?? new Date().getFullYear()}`);
  }
  const data = await fetchJson<{ total?: number; data?: S2Paper[] }>(
    `${BASE}/paper/search?${params}`,
    {
      service: 'SemanticScholar',
      headers: headers(),
      retries: 0,
    },
  );
  let papers = (data.data ?? []).map(normalizeS2Paper).filter((p): p is Paper => p !== null);
  if (opts.sort === 'cited') papers = [...papers].sort((a, b) => b.citations - a.citations);
  else if (opts.sort === 'latest') {
    papers = [...papers].sort(
      (a, b) => (b.date ? Date.parse(b.date) || 0 : 0) - (a.date ? Date.parse(a.date) || 0 : 0),
    );
  }
  return {
    papers,
    total: data.total ?? 0,
  };
}

export async function fetchS2Paper(id: string): Promise<Paper | null> {
  const p = await fetchJson<S2Paper>(`${BASE}/paper/${encodeURIComponent(id)}?fields=${FIELDS}`, {
    service: 'SemanticScholar',
    headers: headers(),
    retries: 0,
  });
  return normalizeS2Paper(p);
}

const s2Id = (p: Paper): string | null => {
  if (p.id.startsWith('s2:')) return p.id.slice(3);
  if (p.id.startsWith('arxiv:')) return `ARXIV:${p.id.slice(6)}`;
  return p.doi ? `DOI:${p.doi}` : null;
};

/**
 * Best-effort TL;DR enrichment via the batch endpoint. Never throws and never blocks
 * the feed for long: a failure just means no TL;DR chips for this page.
 */
export async function enrichWithTldr(
  papers: Paper[],
  opts: { cacheOnly?: boolean } = {},
): Promise<Paper[]> {
  const todo = papers.filter((p) => !p.tldr);
  const lookups = new Map<string, Paper>();
  for (const p of todo) {
    const id = s2Id(p);
    if (!id) continue;
    if (tldrCache.has(id)) continue;
    lookups.set(id, p);
  }
  // Without an S2 API key the shared pool almost always returns 429 after ~1s; only do live
  // batch lookups on feed pages when a key is configured (single-paper detail still enriches).
  const allowNetwork = !opts.cacheOnly && Boolean(config.s2Key);
  if (allowNetwork && lookups.size > 0 && Date.now() >= blockedUntil) {
    try {
      const ids = [...lookups.keys()].slice(0, 100);
      const res = await fetchJson<(Pick<S2Paper, 'tldr' | 'openAccessPdf'> | null)[]>(
        `${BASE}/paper/batch?fields=tldr,openAccessPdf`,
        {
          service: 'SemanticScholar',
          method: 'POST',
          body: { ids },
          headers: headers(),
          timeoutMs: 1200,
          retries: 0,
        },
      );
      ids.forEach((id, i) => {
        const r = res[i];
        tldrCache.set<TldrHit>(
          id,
          {
            tldr: r?.tldr?.text ? cleanText(r.tldr.text) : null,
            pdf: r?.openAccessPdf?.url ?? null,
          },
          r ? 60 * 60 * 24 : 60 * 30,
        );
      });
    } catch {
      blockedUntil = Date.now() + 60_000;
    }
  }
  return papers.map((p) => {
    const id = s2Id(p);
    const hit = id ? tldrCache.get<TldrHit>(id) : undefined;
    if (!hit) return p;
    return { ...p, tldr: p.tldr ?? hit.tldr ?? undefined, pdfUrl: p.pdfUrl ?? hit.pdf };
  });
}
