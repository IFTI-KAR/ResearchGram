import { cached } from '../cache/cache.js';
import { config } from '../config.js';
import type { CitationGraph, GraphNode, Paper } from '../types.js';
import { cleanText } from '../utils/abstract.js';
import { normalizeDoi } from '../utils/dedupe.js';
import { fetchJson } from '../utils/http.js';
import { fieldSlugFromOpenAlex } from './fields.js';

const BASE = 'https://api.openalex.org';
const GRAPH_SELECT =
  'id,title,display_name,doi,publication_year,cited_by_count,authorships,primary_location,primary_topic';

interface GraphWork {
  id: string;
  title?: string | null;
  display_name?: string | null;
  doi?: string | null;
  publication_year?: number | null;
  cited_by_count?: number;
  authorships?: { author?: { display_name?: string | null }; raw_author_name?: string | null }[];
  primary_location?: {
    source?: { display_name?: string } | null;
    landing_page_url?: string | null;
  } | null;
  primary_topic?: { field?: { id?: string }; subfield?: { id?: string } } | null;
  referenced_works?: string[];
  related_works?: string[];
}

function auth(params: URLSearchParams) {
  params.set('mailto', config.mailto);
  if (config.openAlexKey) params.set('api_key', config.openAlexKey);
}

const shortId = (raw: string) => raw.split('/').pop() ?? raw;

function toNode(w: GraphWork, kind: GraphNode['kind']): GraphNode | null {
  const title = cleanText(w.title ?? w.display_name ?? '');
  if (!title) return null;
  const id = shortId(w.id);
  const doi = normalizeDoi(w.doi);
  return {
    id,
    title,
    authors: (w.authorships ?? [])
      .map((a) => cleanText(a.author?.display_name || a.raw_author_name || ''))
      .filter(Boolean)
      .slice(0, 4),
    year: w.publication_year ?? null,
    citations: w.cited_by_count ?? 0,
    field: fieldSlugFromOpenAlex(w.primary_topic),
    journal: w.primary_location?.source?.display_name?.trim() || 'Preprint / repository',
    doi,
    url: doi ? `https://doi.org/${doi}` : (w.primary_location?.landing_page_url ?? w.id),
    kind,
  };
}

async function fetchWorksByIds(ids: string[], kind: GraphNode['kind']): Promise<GraphNode[]> {
  const cleanIds = [...new Set(ids.map(shortId).filter((x) => /^W\d+$/.test(x)))].slice(0, 12);
  if (!cleanIds.length) return [];
  const p = new URLSearchParams({
    filter: `openalex:${cleanIds.join('|')}`,
    sort: 'cited_by_count:desc',
    'per-page': String(cleanIds.length),
    select: GRAPH_SELECT,
  });
  auth(p);
  const res = await fetchJson<{ results?: GraphWork[] }>(`${BASE}/works?${p}`, {
    service: 'OpenAlexGraph',
    timeoutMs: 8000,
    retries: 0,
  });
  return (res.results ?? []).map((w) => toNode(w, kind)).filter((n): n is GraphNode => n !== null);
}

async function fetchCitingWorks(oaId: string): Promise<GraphNode[]> {
  const p = new URLSearchParams({
    filter: `cites:${oaId}`,
    sort: 'cited_by_count:desc',
    'per-page': '10',
    select: GRAPH_SELECT,
  });
  auth(p);
  const res = await fetchJson<{ results?: GraphWork[] }>(`${BASE}/works?${p}`, {
    service: 'OpenAlexGraph',
    timeoutMs: 8000,
    retries: 0,
  });
  return (res.results ?? [])
    .map((w) => toNode(w, 'citing'))
    .filter((n): n is GraphNode => n !== null);
}

async function resolveCenterWork(paper: Paper): Promise<GraphWork | null> {
  const p = new URLSearchParams({
    select: `${GRAPH_SELECT},referenced_works,related_works`,
  });
  auth(p);

  if (paper.source === 'openalex' && /^W\d+$/.test(paper.id)) {
    return fetchJson<GraphWork>(`${BASE}/works/${paper.id}?${p}`, {
      service: 'OpenAlexGraph',
      timeoutMs: 8000,
      retries: 0,
    });
  }
  const doi = normalizeDoi(paper.doi);
  if (doi) {
    try {
      return await fetchJson<GraphWork>(
        `${BASE}/works/${encodeURIComponent(`https://doi.org/${doi}`)}?${p}`,
        { service: 'OpenAlexGraph', timeoutMs: 8000, retries: 0 },
      );
    } catch {
      /* fall through to title search */
    }
  }
  const sp = new URLSearchParams({
    search: paper.title.slice(0, 140),
    'per-page': '1',
    select: `${GRAPH_SELECT},referenced_works,related_works`,
  });
  auth(sp);
  const found = await fetchJson<{ results?: GraphWork[] }>(`${BASE}/works?${sp}`, {
    service: 'OpenAlexGraph',
    timeoutMs: 8000,
    retries: 0,
  });
  return found.results?.[0] ?? null;
}

export async function getCitationGraph(paper: Paper): Promise<CitationGraph> {
  return cached(`graph:${paper.id}`, 60 * 30, async () => {
    const fallbackCenter: GraphNode = {
      id: paper.id,
      title: paper.title,
      authors: paper.authors.slice(0, 4),
      year: paper.year,
      citations: paper.citations,
      field: paper.field,
      journal: paper.journal,
      doi: paper.doi,
      url: paper.url,
      kind: 'center',
    };

    const raw = await resolveCenterWork(paper).catch(() => null);
    if (!raw) {
      return { center: fallbackCenter, references: [], citedBy: [], similar: [] };
    }

    const oaId = shortId(raw.id);
    const center = toNode(raw, 'center') ?? fallbackCenter;
    center.id = paper.id; // preserve link identity of current page

    const [refs, cited, sim] = await Promise.allSettled([
      fetchWorksByIds(raw.referenced_works ?? [], 'reference'),
      fetchCitingWorks(oaId),
      fetchWorksByIds(raw.related_works ?? [], 'similar'),
    ]);

    const seen = new Set<string>([oaId, paper.id]);
    const pick = (r: PromiseSettledResult<GraphNode[]>, cap: number) =>
      r.status === 'fulfilled'
        ? r.value
            .filter((n) => {
              if (seen.has(n.id)) return false;
              seen.add(n.id);
              return true;
            })
            .slice(0, cap)
        : [];

    return {
      center,
      references: pick(refs, 10),
      citedBy: pick(cited, 10),
      similar: pick(sim, 8),
    };
  });
}
