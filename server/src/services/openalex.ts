import { cached } from '../cache/cache.js';
import { config } from '../config.js';
import { fetchJson } from '../utils/http.js';
import { cleanText, reconstructAbstract, type InvertedIndex } from '../utils/abstract.js';
import { fieldSlugFromOpenAlex } from './fields.js';
import type { Paper, SortMode } from '../types.js';

const BASE = 'https://api.openalex.org';

const VENUE_ALIASES: Record<string, string> = {
  neurips: 'Neural Information Processing Systems',
  nips: 'Neural Information Processing Systems',
  icml: 'International Conference on Machine Learning',
  iclr: 'International Conference on Learning Representations',
  acl: 'Annual Meeting of the Association for Computational Linguistics',
  emnlp: 'Empirical Methods in Natural Language Processing',
  aaai: 'AAAI Conference on Artificial Intelligence',
  nejm: 'New England Journal of Medicine',
  pnas: 'Proceedings of the National Academy of Sciences',
  jama: 'JAMA',
  bmj: 'BMJ',
  cvpr: 'Computer Vision and Pattern Recognition',
  iccv: 'International Conference on Computer Vision',
  eccv: 'European Conference on Computer Vision',
  kdd: 'Knowledge Discovery and Data Mining',
};

const normVenue = (s: string) =>
  s
    .toLowerCase()
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Resolve a journal or venue name (e.g. "Nature", "NeurIPS", "Lancet") to OpenAlex Source IDs. */
export async function resolveOpenAlexSourceIds(query: string): Promise<string[]> {
  const clean = query.trim();
  if (!clean) return [];
  const key = normVenue(clean);
  const expanded = VENUE_ALIASES[key] ?? clean;
  return cached(`oa:source:${key}`, 86_400, async () => {
    const params = new URLSearchParams({
      search: expanded,
      'per-page': '6',
      select: 'id,display_name,works_count',
    });
    authParams(params);
    const data = await fetchJson<{
      results?: { id: string; display_name?: string; works_count?: number }[];
    }>(`${BASE}/sources?${params}`, { service: 'OpenAlex', timeoutMs: 5000 });
    const rows = (data.results ?? [])
      .map((r) => ({
        id: r.id.split('/').pop() ?? '',
        name: r.display_name ?? '',
        works: r.works_count ?? 0,
      }))
      .filter((r) => /^S\d+$/.test(r.id));
    if (!rows.length) return [];

    const targetNorm = normVenue(expanded);
    const exact = rows.find(
      (r) => (normVenue(r.name) === targetNorm || normVenue(r.name) === key) && r.works >= 50,
    );
    if (exact) return [exact.id];

    const nonEmpty = rows.filter((r) => r.works > 0);
    return (nonEmpty.length ? nonEmpty : rows).slice(0, 5).map((r) => r.id);
  });
}

interface OAInstitution {
  display_name?: string;
}
interface OAAuthorship {
  author?: { display_name?: string | null };
  raw_author_name?: string | null;
  institutions?: OAInstitution[];
}
interface OALocation {
  landing_page_url?: string | null;
  pdf_url?: string | null;
  source?: { display_name?: string; type?: string | null } | null;
}
export interface OpenAlexWork {
  id: string;
  title?: string | null;
  display_name?: string | null;
  doi?: string | null;
  type?: string | null;
  is_retracted?: boolean | null;
  publication_year?: number | null;
  publication_date?: string | null;
  cited_by_count?: number;
  authorships?: OAAuthorship[];
  primary_location?: OALocation | null;
  best_oa_location?: OALocation | null;
  open_access?: { is_oa?: boolean; oa_status?: string; oa_url?: string | null } | null;
  primary_topic?: {
    display_name?: string;
    field?: { id?: string };
    subfield?: { id?: string };
  } | null;
  topics?: { display_name?: string }[];
  keywords?: { display_name?: string }[];
  abstract_inverted_index?: InvertedIndex | null;
}

const SELECT = [
  'id',
  'title',
  'doi',
  'type',
  'is_retracted',
  'publication_year',
  'publication_date',
  'cited_by_count',
  'authorships',
  'primary_location',
  'best_oa_location',
  'open_access',
  'primary_topic',
  'topics',
  'keywords',
  'abstract_inverted_index',
].join(',');

const MAX_AUTHORS = 40;

export function normalizeOpenAlexWork(w: OpenAlexWork, maxAuthors = MAX_AUTHORS): Paper | null {
  const title = cleanText(w.title ?? w.display_name ?? '');
  const abstract = reconstructAbstract(w.abstract_inverted_index);
  if (!title || !abstract) return null;

  const ships = w.authorships ?? [];
  const authors = ships
    .map((a) => cleanText(a.author?.display_name || a.raw_author_name || ''))
    .filter(Boolean)
    .slice(0, maxAuthors);
  const institutions = [
    ...new Set(
      ships
        .flatMap((a) => a.institutions ?? [])
        .map((i) => i.display_name?.trim() ?? '')
        .filter(Boolean),
    ),
  ].slice(0, 8);

  const topics = [
    ...new Set(
      [
        w.primary_topic?.display_name,
        ...(w.topics ?? []).map((t) => t.display_name),
        ...(w.keywords ?? []).map((k) => k.display_name),
      ]
        .map((t) => t?.trim())
        .filter((t): t is string => !!t),
    ),
  ].slice(0, 6);

  const doi = w.doi ? w.doi.replace(/^https?:\/\/doi\.org\//i, '') : null;
  const id = w.id.split('/').pop() ?? w.id;
  const pdfUrl =
    w.best_oa_location?.pdf_url ?? w.primary_location?.pdf_url ?? w.open_access?.oa_url ?? null;
  const sourceType = w.primary_location?.source?.type?.toLowerCase() ?? '';
  const workType = w.type?.toLowerCase() ?? '';
  const publicationType =
    workType === 'preprint' || sourceType === 'repository'
      ? 'preprint'
      : sourceType === 'journal' || workType === 'article' || workType === 'review'
        ? 'peer-reviewed'
        : 'other';

  return {
    id,
    title,
    abstract,
    authors,
    institutions,
    journal: w.primary_location?.source?.display_name?.trim() || 'Preprint / repository',
    year: w.publication_year ?? null,
    date: w.publication_date ?? null,
    citations: w.cited_by_count ?? 0,
    doi,
    pdfUrl,
    url: doi ? `https://doi.org/${doi}` : (w.primary_location?.landing_page_url ?? w.id),
    topics,
    source: 'openalex',
    field: fieldSlugFromOpenAlex(w.primary_topic),
    isOpenAccess: Boolean(w.open_access?.is_oa || pdfUrl),
    oaStatus: w.open_access?.oa_status,
    oaUrl: w.open_access?.oa_url ?? pdfUrl,
    publicationType,
    retracted: Boolean(w.is_retracted),
  };
}

const isoDaysAgo = (days: number) =>
  new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

export interface OAStreamOpts {
  filters: string[];
  search?: string;
  sort: SortMode;
  cursor: string;
  perPage: number;
}

function authParams(params: URLSearchParams) {
  params.set('mailto', config.mailto);
  if (config.openAlexKey) params.set('api_key', config.openAlexKey);
}

export async function fetchOpenAlexPage(
  opts: OAStreamOpts,
): Promise<{ papers: Paper[]; next: string | null }> {
  const hasType = opts.filters.some((f) => f.startsWith('type:'));
  const hasFrom = opts.filters.some((f) => f.startsWith('from_publication_date:'));
  const hasTo = opts.filters.some((f) => f.startsWith('to_publication_date:'));
  const hasExplicitFilter = opts.filters.some((f) => !f.startsWith('primary_topic.'));

  const filters = [
    'has_abstract:true',
    ...(hasType ? [] : ['type:article|preprint|review']),
    'language:en',
    'is_paratext:false',
    ...(hasTo ? [] : [`to_publication_date:${isoDaysAgo(0)}`]),
    ...opts.filters,
  ];
  let sort: string | undefined;
  switch (opts.sort) {
    case 'latest':
      sort = 'publication_date:desc';
      break;
    case 'cited':
      sort = 'cited_by_count:desc';
      if (!hasFrom && !hasTo && !opts.search && !hasExplicitFilter) {
        filters.push(`from_publication_date:${isoDaysAgo(730)}`);
      }
      break;
    case 'trending':
      sort = 'cited_by_count:desc';
      if (!hasFrom) filters.push(`from_publication_date:${isoDaysAgo(45)}`);
      break;
    case 'relevance':
      sort = opts.search ? undefined : 'fwci:desc';
      break;
  }

  const params = new URLSearchParams();
  const rawSearch = opts.search?.trim() ?? '';
  const useFastFieldSearch =
    rawSearch.length > 0 &&
    !/[|()]|\bOR\b/i.test(rawSearch) &&
    !filters.some((f) => f.startsWith('title_and_abstract.search:'));

  const queryFilters = [...filters];
  if (useFastFieldSearch) {
    queryFilters.push(`title_and_abstract.search:${rawSearch.replace(/,/g, ' ')}`);
  }

  params.set('filter', queryFilters.join(','));
  if (rawSearch && !useFastFieldSearch) params.set('search', rawSearch);
  if (sort) params.set('sort', sort);
  params.set('per-page', String(opts.perPage));
  // OpenAlex only allows cursor paging beyond page 1 with an API key; without one we use page=N
  // (limited to the first 10,000 results). Callers just pass the opaque `cursor` back.
  const paged = !config.openAlexKey;
  const page = paged ? Math.max(1, Number.parseInt(opts.cursor, 10) || 1) : 1;
  if (paged) params.set('page', String(page));
  else params.set('cursor', opts.cursor || '*');
  params.set('select', SELECT);
  authParams(params);

  let data = await fetchJson<{
    results?: OpenAlexWork[];
    meta?: { next_cursor?: string | null };
  }>(`${BASE}/works?${params}`, { service: 'OpenAlex', timeoutMs: 7000 });

  // Fallback to full-text/author search if title+abstract search returned 0 hits on page 1
  if (useFastFieldSearch && page === 1 && (data.results?.length ?? 0) === 0) {
    const fb = new URLSearchParams(params);
    fb.set('filter', filters.join(','));
    fb.set('search', rawSearch);
    data = await fetchJson<{
      results?: OpenAlexWork[];
      meta?: { next_cursor?: string | null };
    }>(`${BASE}/works?${fb}`, { service: 'OpenAlex', timeoutMs: 7000 });
  }
  const papers = (data.results ?? [])
    .map((w) => normalizeOpenAlexWork(w))
    .filter((p): p is Paper => p !== null);
  const count = data.results?.length ?? 0;
  let next: string | null;
  if (paged) next = count < opts.perPage || page * opts.perPage >= 9_900 ? null : String(page + 1);
  else next = count === 0 ? null : (data.meta?.next_cursor ?? null);
  return { papers, next };
}

export async function fetchOpenAlexWork(id: string): Promise<Paper | null> {
  const params = new URLSearchParams({ select: SELECT });
  authParams(params);
  const w = await fetchJson<OpenAlexWork>(`${BASE}/works/${encodeURIComponent(id)}?${params}`, {
    service: 'OpenAlex',
  });
  return normalizeOpenAlexWork(w, 300);
}

/** Related works: OpenAlex's own `related_to` for OA ids, otherwise a title search. */
export async function fetchRelatedOpenAlex(paper: Paper, limit = 6): Promise<Paper[]> {
  const isOA = paper.source === 'openalex';
  const filters = isOA ? [`related_to:${paper.id}`] : [];
  const search = isOA ? undefined : paper.title.replace(/["()]/g, ' ').slice(0, 160);
  const { papers } = await fetchOpenAlexPage({
    filters,
    search,
    sort: 'relevance',
    cursor: '*',
    perPage: limit + 2,
  });
  return papers.filter((p) => p.id !== paper.id).slice(0, limit);
}
