import { cached } from '../cache/cache.js';
import { config } from '../config.js';
import { END, decodeCursor, encodeCursor, type CursorState } from '../utils/cursor.js';
import { dedupePapers } from '../utils/dedupe.js';
import { buildArxivQuery, DEFAULT_ARXIV_CATS, fetchArxivPage } from './arxiv.js';
import {
  searchCrossref,
  searchDoaj,
  searchEric,
  searchHal,
  searchOsfPreprints,
  searchPlos,
  searchZenodo,
  type ExtraSearchOpts,
  type ExtraSearchResult,
} from './extraSources.js';
import { findField, type FieldDef } from './fields.js';
import { fetchOpenAlexPage, resolveOpenAlexSourceIds } from './openalex.js';
import { searchPubMed } from './pubmed.js';
import { enrichWithTldr, searchSemanticScholar } from './semanticScholar.js';
import type { FeedParams, FeedResult, Paper, Source } from '../types.js';

/** Major academic publishers & digital libraries indexed with full abstracts & citations via OpenAlex. */
const OA_PUBLISHER_SCOPE: Partial<Record<Source, { id: string; label: string }>> = {
  ieee: { id: 'P4310319808', label: 'IEEE' },
  acm: { id: 'P4310319798', label: 'ACM' },
  springer: { id: 'P4310319965', label: 'Springer Nature' },
  nature: { id: 'P4310319908', label: 'Nature Portfolio' },
  elsevier: { id: 'P4310320990', label: 'Elsevier' },
  wiley: { id: 'P4310320595', label: 'Wiley' },
  science: { id: 'P4310315823', label: 'Science (AAAS)' },
  mdpi: { id: 'P4310310987', label: 'MDPI' },
  frontiers: { id: 'P4310320527', label: 'Frontiers' },
  tandf: { id: 'P4310320547', label: 'Taylor & Francis' },
  oxford: { id: 'P4310311648', label: 'Oxford University Press' },
  cambridge: { id: 'P4310311721', label: 'Cambridge University Press' },
  acs: { id: 'P4310320006', label: 'ACS' },
  aps: { id: 'P4310320261', label: 'APS' },
  sage: { id: 'P4310320017', label: 'SAGE' },
  iop: { id: 'P4310320083', label: 'IOP Publishing' },
};

/** OpenAlex-indexed preprint servers (fast ~0.5s, 96–99% abstract coverage, full filter support). */
const OA_PREPRINT_REPO: Partial<Record<Source, { id: string; label: string }>> = {
  biorxiv: { id: 'S4306402567', label: 'bioRxiv' },
  medrxiv: { id: 'S3005729997', label: 'medRxiv' },
  chemrxiv: { id: 'S4393918830', label: 'ChemRxiv' },
  techrxiv: { id: 'S7407153859', label: 'TechRxiv' },
  psyarxiv: { id: 'S4306401687', label: 'PsyArXiv' },
  socarxiv: { id: 'S4306401238', label: 'SocArXiv' },
  eartharxiv: { id: 'S4306402614', label: 'EarthArXiv' },
  researchsquare: { id: 'S4306525896', label: 'Research Square' },
  preprintsorg: { id: 'S6309402219', label: 'Preprints.org' },
  ssrn: { id: 'S4210172589', label: 'SSRN Electronic Journal' },
};

/**
 * Upstream repositories whose native APIs do not expose citation counts or citation sorting.
 * When the user selects "Most cited" or a minimum-citation filter (or browses "Top" arXiv
 * without a text query), we query OpenAlex's live citation-indexed slice of that exact source.
 */
const OA_CITATION_SCOPE: Partial<
  Record<Source, { filter: string; label?: string; preprint?: boolean }>
> = {
  arxiv: { filter: 'has_arxiv:true', label: 'arXiv', preprint: true },
  pubmed: { filter: 'has_pmid:true' },
  doaj: { filter: 'indexed_in:doaj' },
  hal: { filter: 'locations.source.id:S4306402512', label: 'HAL Open Archive' },
  plos: { filter: 'locations.source.id:S202381698' },
  zenodo: { filter: 'locations.source.id:S4306400562', label: 'Zenodo' },
  osf: { filter: 'locations.source.id:S4306401127', label: 'OSF Preprints', preprint: true },
};

const EXTRA_SEARCHERS: Partial<
  Record<Source, (opts: ExtraSearchOpts) => Promise<ExtraSearchResult>>
> = {
  pubmed: searchPubMed,
  crossref: searchCrossref,
  doaj: searchDoaj,
  hal: searchHal,
  plos: searchPlos,
  zenodo: searchZenodo,
  eric: searchEric,
  osf: searchOsfPreprints,
};

const PUBLISHER_SOURCES = Object.keys(OA_PUBLISHER_SCOPE) as Source[];

const NATIVE_AUTHOR_SOURCES = new Set<Source>([
  'openalex',
  ...PUBLISHER_SOURCES,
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
  'pubmed',
  'crossref',
  'doaj',
  'hal',
  'plos',
  'zenodo',
  'eric',
]);
const NATIVE_JOURNAL_SOURCES = new Set<Source>([
  'openalex',
  ...PUBLISHER_SOURCES,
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
  'pubmed',
  'crossref',
  'doaj',
  'hal',
  'plos',
]);

interface OAGroup {
  key: string;
  filters: string[];
  search?: string;
}

const phrase = (s: string) => `"${s.replace(/["()]/g, ' ').trim()}"`;

function buildOAGroups(
  fields: FieldDef[],
  free: string[],
  q: string,
  extra: { authors?: string[]; journalIdLists?: string[][]; keywords?: string[] } = {},
): OAGroup[] {
  const byKey = new Map<string, string[]>();
  for (const f of fields) {
    if (!f.oa) continue;
    byKey.set(f.oa.key, [...(byKey.get(f.oa.key) ?? []), ...f.oa.ids]);
  }
  const groups: OAGroup[] = [...byKey].map(([key, ids]) => ({
    key,
    filters: [`primary_topic.${key}.id:${[...new Set(ids)].join('|')}`],
    search: q || undefined,
  }));
  const textTerms = [...free, ...(extra.keywords ?? [])].filter(Boolean);
  if (!q && textTerms.length) {
    groups.push({
      key: 'text',
      filters: [],
      search:
        textTerms.length === 1 ? phrase(textTerms[0]!) : `(${textTerms.map(phrase).join(' OR ')})`,
    });
  }
  for (const [idx, author] of (extra.authors ?? []).slice(0, 3).entries()) {
    groups.push({
      key: `author${idx}`,
      filters: [`raw_author_name.search:${author.replace(/[,|]/g, ' ').trim()}`],
      search: q || undefined,
    });
  }
  for (const [idx, ids] of (extra.journalIdLists ?? []).slice(0, 3).entries()) {
    if (!ids.length) continue;
    groups.push({
      key: `journal${idx}`,
      filters: [`primary_location.source.id:${ids.join('|')}`],
      search: q || undefined,
    });
  }
  if (!groups.length) groups.push({ key: 'all', filters: [], search: q || undefined });
  return groups;
}

function arxivQueryFor(
  fields: FieldDef[],
  free: string[],
  q: string,
  yearFrom?: number,
  yearTo?: number,
): string | null {
  const noTopics = fields.length === 0 && free.length === 0;
  const cats = [...new Set(fields.flatMap((f) => f.arxivCats))];
  if (noTopics)
    return buildArxivQuery({ cats: q ? [] : DEFAULT_ARXIV_CATS, texts: [], q, yearFrom, yearTo });
  if (q) return cats.length ? buildArxivQuery({ cats, texts: [], q, yearFrom, yearTo }) : null;
  if (!cats.length && !free.length) return null; // fields with no arXiv equivalent (medicine, psychology)
  return buildArxivQuery({ cats, texts: free, q: '', yearFrom, yearTo });
}

function interleave(lists: Paper[][]): Paper[] {
  return lists
    .flatMap((list) => list.map((p, i) => ({ p, k: (i + 0.5) / list.length })))
    .sort((a, b) => a.k - b.k)
    .map((x) => x.p);
}

export function sharedSearchFilters(params: FeedParams, journalSourceIds?: string[]): string[] {
  const f: string[] = [];
  if (params.yearFrom) f.push(`from_publication_date:${params.yearFrom}-01-01`);
  if (params.yearTo) f.push(`to_publication_date:${params.yearTo}-12-31`);
  if (params.oaOnly) f.push('is_oa:true');
  if (params.pubType === 'peer-reviewed') {
    f.push('type:article|review', 'primary_location.source.type:journal');
  } else if (params.pubType === 'preprint') {
    f.push('type:preprint');
  }
  if (params.minCitations && params.minCitations > 0) {
    f.push(`cited_by_count:>${params.minCitations - 1}`);
  }
  if (params.author) {
    f.push(`raw_author_name.search:${params.author.replace(/[,|]/g, ' ').trim()}`);
  }
  if (journalSourceIds?.length) {
    f.push(`primary_location.source.id:${journalSourceIds.join('|')}`);
  }
  if (params.excludeRetracted) {
    f.push('is_retracted:false');
  }
  return f;
}

export function applyPostFilters(papers: Paper[], params: FeedParams): Paper[] {
  let out = papers;
  if (params.yearFrom) out = out.filter((p) => p.year !== null && p.year >= params.yearFrom!);
  if (params.yearTo) out = out.filter((p) => p.year !== null && p.year <= params.yearTo!);
  if (params.minCitations) out = out.filter((p) => p.citations >= params.minCitations!);
  if (params.oaOnly) out = out.filter((p) => Boolean(p.isOpenAccess || p.pdfUrl));
  if (params.excludeRetracted) out = out.filter((p) => !p.retracted);
  if (params.pubType === 'peer-reviewed') {
    out = out.filter((p) => p.publicationType === 'peer-reviewed');
  } else if (params.pubType === 'preprint') {
    out = out.filter((p) => p.publicationType === 'preprint');
  }
  if (params.author) {
    const needle = params.author.toLowerCase();
    out = out.filter(
      (p) =>
        NATIVE_AUTHOR_SOURCES.has(p.source) ||
        p.authors.some((a) => a.toLowerCase().includes(needle)),
    );
  }
  if (params.journal) {
    const needle = params.journal.toLowerCase();
    out = out.filter(
      (p) => NATIVE_JOURNAL_SOURCES.has(p.source) || p.journal.toLowerCase().includes(needle),
    );
  }
  return out;
}

const ts = (p: Paper) => (p.date ? Date.parse(p.date) || 0 : 0);

async function buildFeed(params: FeedParams): Promise<FeedResult> {
  const fields: FieldDef[] = [];
  const free: string[] = [];
  for (const t of params.topics) {
    const f = findField(t);
    if (f) fields.push(f);
    else if (t.trim()) free.push(t.trim());
  }
  const state = decodeCursor(params.cursor);
  const next: CursorState = {};
  const warnings: string[] = [];
  const streams: FeedResult['meta']['streams'] = {};

  // Dedicated single-source adapters (NCBI PubMed, Crossref, DOAJ, HAL, PLOS, Zenodo, ERIC, OSF)
  const needsCitations =
    params.sort === 'cited' || Boolean(params.minCitations && params.minCitations > 0);
  const arxivTopBrowse = params.source === 'arxiv' && params.sort === 'relevance' && !params.q;
  const oaCitedOverride =
    needsCitations || arxivTopBrowse ? OA_CITATION_SCOPE[params.source as Source] : undefined;

  const fieldKeyword = free[0] || fields[0]?.keywords[0] || undefined;
  const extraSearcher = oaCitedOverride ? undefined : EXTRA_SEARCHERS[params.source as Source];
  if (extraSearcher) {
    const src = params.source as Source;
    if (state.x === END) {
      return { papers: [], nextCursor: null, meta: { streams: { [src]: 'ok' }, warnings: [] } };
    }
    const r = await extraSearcher({
      q: params.q,
      fieldKeyword,
      sort: params.sort,
      offset: typeof state.x === 'number' ? state.x : 0,
      limit: params.limit,
      yearFrom: params.yearFrom,
      yearTo: params.yearTo,
      oaOnly: params.oaOnly,
      pubType: params.pubType,
      author: params.author,
      journal: params.journal,
    });
    const papers = await enrichWithTldr(applyPostFilters(dedupePapers(r.papers), params), {
      cacheOnly: true,
    });
    const nextCursor = r.nextOffset !== null ? encodeCursor({ x: r.nextOffset }) : null;
    const extraWarnings =
      src === 'eric' && params.sort === 'cited'
        ? ['ERIC does not index citation counts — showing top matches instead.']
        : [];
    return { papers, nextCursor, meta: { streams: { [src]: 'ok' }, warnings: extraWarnings } };
  }

  const oaRepo = OA_PREPRINT_REPO[params.source as Source];
  const oaPublisher = OA_PUBLISHER_SCOPE[params.source as Source];
  const oaScopedSource = Boolean(oaRepo || oaPublisher || oaCitedOverride);
  const wantOA = params.source === 'all' || params.source === 'openalex' || oaScopedSource;
  let journalSourceIds: string[] | undefined = oaRepo ? [oaRepo.id] : undefined;
  let unmatchedJournal = false;
  if (wantOA && !oaRepo && params.journal) {
    try {
      journalSourceIds = await resolveOpenAlexSourceIds(params.journal);
      if (journalSourceIds.length === 0) unmatchedJournal = true;
    } catch {
      journalSourceIds = undefined;
    }
  }
  const subJournalIdLists =
    wantOA && params.journals?.length
      ? await Promise.all(
          params.journals.slice(0, 3).map((j) => resolveOpenAlexSourceIds(j).catch(() => [])),
        )
      : [];

  const oaExtraFilters = [
    ...sharedSearchFilters(params, journalSourceIds),
    ...(oaPublisher ? [`primary_location.source.host_organization_lineage:${oaPublisher.id}`] : []),
    ...(oaCitedOverride ? [oaCitedOverride.filter] : []),
  ];
  const hasExtraSubs = Boolean(params.authors?.length || params.journals?.length);
  const hasAdvancedFilter = oaExtraFilters.length > 0 || Boolean(params.journal);
  const isSearch = params.q.length > 0 || hasAdvancedFilter;
  // arXiv full-text search frequently stalls 10-45s, while OpenAlex already indexes arXiv
  // preprints in ~0.5s. Only hit export.arxiv.org when the user picks arXiv for Latest or keyword Top.
  const arxivQuery =
    hasExtraSubs || (isSearch && params.source === 'all') || Boolean(oaCitedOverride)
      ? null
      : arxivQueryFor(
          fields,
          [...free, ...(params.keywords ?? [])],
          params.q,
          params.yearFrom,
          params.yearTo,
        );
  const wantArxiv =
    (params.source === 'all' && params.sort !== 'cited' && arxivQuery !== null) ||
    (params.source === 'arxiv' && !oaCitedOverride && arxivQuery !== null);
  const wantS2 = params.source === 'semanticscholar';

  if (unmatchedJournal && !wantArxiv && !wantS2) {
    return {
      papers: [],
      nextCursor: null,
      meta: { streams: { openalex: 'ok', arxiv: 'skipped' }, warnings: [] },
    };
  }

  const groups =
    wantOA && !unmatchedJournal
      ? buildOAGroups(fields, free, params.q, {
          authors: params.authors,
          journalIdLists: subJournalIdLists,
          keywords: params.keywords,
        }).map((g) => ({ ...g, filters: [...g.filters, ...oaExtraFilters] }))
      : [];
  const liveGroups = groups.filter((g) => state.o?.[g.key] !== END);
  const arxivLive = wantArxiv && state.a !== END;
  const s2Live = wantS2 && state.s !== END;

  const oaBudget = arxivLive ? Math.ceil(params.limit * 0.65) : params.limit;
  const axBudget = liveGroups.length ? params.limit - oaBudget : params.limit;
  const oaPer = Math.min(50, Math.max(4, Math.ceil(oaBudget / Math.max(1, liveGroups.length))));

  const settle = async <T>(source: Source, p: Promise<T>): Promise<T | null> => {
    try {
      const v = await p;
      streams[source] = 'ok';
      return v;
    } catch (err) {
      streams[source] = 'error';
      warnings.push(err instanceof Error ? err.message : `${source} failed`);
      return null;
    }
  };

  const oaPromise = liveGroups.length
    ? settle(
        'openalex',
        Promise.all(
          liveGroups.map(async (g) => {
            const r = await fetchOpenAlexPage({
              filters: g.filters,
              search: g.search,
              sort: params.sort,
              cursor: state.o?.[g.key] ?? '*',
              perPage: oaPer,
            });
            return { key: g.key, ...r };
          }),
        ),
      )
    : Promise.resolve(null);

  const axPromise =
    arxivLive && arxivQuery
      ? settle(
          'arxiv',
          fetchArxivPage({
            query: arxivQuery,
            start: typeof state.a === 'number' ? state.a : 0,
            max: Math.max(4, axBudget),
            sort: params.sort,
            hasTextQuery: params.q.length > 0,
            timeoutMs: params.source === 'arxiv' ? 10_000 : 2500,
          }),
        )
      : Promise.resolve(null);

  const s2Query = params.q || free[0] || fields[0]?.keywords[0] || 'research';
  const s2Promise = s2Live
    ? settle(
        'semanticscholar',
        searchSemanticScholar({
          query: s2Query,
          offset: typeof state.s === 'number' ? state.s : 0,
          limit: params.limit,
          yearFrom: params.yearFrom,
          yearTo: params.yearTo,
          sort: params.sort,
        }),
      )
    : Promise.resolve(null);

  const [oa, ax, s2] = await Promise.all([oaPromise, axPromise, s2Promise]);
  if (!wantOA) streams.openalex = 'skipped';
  if (!wantArxiv) streams.arxiv = 'skipped';

  const attempted = (liveGroups.length ? 1 : 0) + (arxivLive ? 1 : 0) + (s2Live ? 1 : 0);
  let failed = [
    liveGroups.length > 0 && oa === null,
    arxivLive && ax === null,
    s2Live && s2 === null,
  ].filter(Boolean).length;

  // Fallback: everything requested failed -> try Semantic Scholar once before giving up
  let fallback: Awaited<typeof s2> = null;
  if (attempted > 0 && failed === attempted && !wantS2) {
    fallback = await settle(
      'semanticscholar',
      searchSemanticScholar({ query: s2Query, offset: 0, limit: params.limit }),
    );
    if (fallback) {
      warnings.push('Primary sources unavailable; showing Semantic Scholar results.');
      failed = 0;
    }
  }
  if (attempted > 0 && failed === attempted) {
    throw new Error(`All upstream sources failed: ${warnings.join('; ')}`);
  }

  // Next cursor: finished or failed streams are marked END so the feed keeps flowing from the rest
  if (wantOA) {
    next.o = { ...(state.o ?? {}) };
    for (const g of groups) if (state.o?.[g.key] === END) next.o[g.key] = END;
    for (const g of liveGroups) {
      const r = oa?.find((x) => x.key === g.key);
      next.o[g.key] = r?.next ?? END;
    }
  }
  if (wantArxiv) {
    if (arxivLive && ax) {
      const start = typeof state.a === 'number' ? state.a : 0;
      const used = start + ax.papers.length;
      next.a = ax.papers.length === 0 || used >= ax.total ? END : start + Math.max(4, axBudget);
    } else next.a = END;
  }
  if (wantS2) {
    if (s2Live && s2) {
      const off = typeof state.s === 'number' ? state.s : 0;
      next.s = s2.papers.length === 0 || off + params.limit >= s2.total ? END : off + params.limit;
    } else next.s = END;
  }

  const oaLists = (oa ?? []).map((r) =>
    oaScopedSource
      ? r.papers.map((p) => {
          const fallbackLabel = oaRepo?.label ?? oaPublisher?.label ?? oaCitedOverride?.label;
          const forcePreprint = Boolean(oaRepo || oaCitedOverride?.preprint);
          return {
            ...p,
            source: params.source as Source,
            journal:
              fallbackLabel && p.journal === 'Preprint / repository' ? fallbackLabel : p.journal,
            publicationType:
              forcePreprint && p.publicationType === 'other'
                ? ('preprint' as const)
                : p.publicationType,
          };
        })
      : r.papers,
  );
  if (oaScopedSource && streams.openalex) {
    streams[params.source as Source] = streams.openalex;
    delete streams.openalex;
  }
  const lists = [...oaLists, ax?.papers ?? [], s2?.papers ?? [], fallback?.papers ?? []].filter(
    (l) => l.length,
  );
  let merged =
    params.sort === 'latest' ? lists.flat().sort((a, b) => ts(b) - ts(a)) : interleave(lists);
  merged = applyPostFilters(dedupePapers(merged), params);
  merged = await enrichWithTldr(merged, { cacheOnly: isSearch });

  const done =
    (!wantOA || groups.every((g) => next.o?.[g.key] === END)) &&
    (!wantArxiv || next.a === END) &&
    (!wantS2 || next.s === END);

  return {
    papers: merged,
    nextCursor: done || fallback ? null : encodeCursor(next),
    meta: { streams, warnings },
  };
}

export function getFeed(params: FeedParams): Promise<FeedResult> {
  const normalized: FeedParams = {
    ...params,
    q: params.q.trim().replace(/\s+/g, ' '),
  };
  const cacheKey = `feed:${JSON.stringify({ ...normalized, q: normalized.q.toLowerCase() })}`;
  return cached(cacheKey, config.cacheTtl, () => buildFeed(normalized));
}
