import { fetchJson } from '../utils/http.js';
import { cleanAbstract, cleanText } from '../utils/abstract.js';
import { normalizeDoi } from '../utils/dedupe.js';
import { fieldSlugFromText } from './fields.js';
import type { Paper, SortMode } from '../types.js';

const BASE = 'https://www.ebi.ac.uk/europepmc/webservices/rest/search';

export type EuropePmcSource = 'pubmed' | 'biorxiv' | 'medrxiv' | 'chemrxiv' | 'researchsquare';

interface EpmcAuthor {
  fullName?: string;
  firstName?: string;
  lastName?: string;
  authorAffiliationDetailsList?: { authorAffiliation?: { affiliation?: string }[] };
}

interface EpmcResult {
  id: string;
  source: string;
  pmid?: string;
  pmcid?: string;
  doi?: string;
  title?: string;
  abstractText?: string;
  authorString?: string;
  authorList?: { author?: EpmcAuthor[] };
  journalInfo?: {
    yearOfPublication?: number;
    dateOfPublication?: string;
    journal?: { title?: string; medlineAbbreviation?: string };
  };
  bookOrReportDetails?: { publisher?: string };
  pubYear?: string;
  firstPublicationDate?: string;
  citedByCount?: number;
  isOpenAccess?: string;
  pubTypeList?: { pubType?: string[] };
  keywordList?: { keyword?: string[] };
  meshHeadingList?: { meshHeading?: { descriptorName?: string }[] };
  fullTextUrlList?: {
    fullTextUrl?: { availabilityCode?: string; documentStyle?: string; url?: string }[];
  };
}

const SOURCE_CONFIG: Record<
  EuropePmcSource,
  { scope: string; venue: string; defaultField: string; isPreprint: boolean }
> = {
  pubmed: {
    scope: 'SRC:MED',
    venue: 'PubMed',
    defaultField: 'medicine',
    isPreprint: false,
  },
  biorxiv: {
    scope: 'SRC:PPR AND PUBLISHER:"bioRxiv"',
    venue: 'bioRxiv',
    defaultField: 'biology',
    isPreprint: true,
  },
  medrxiv: {
    scope: 'SRC:PPR AND PUBLISHER:"medRxiv"',
    venue: 'medRxiv',
    defaultField: 'medicine',
    isPreprint: true,
  },
  chemrxiv: {
    scope: 'SRC:PPR AND PUBLISHER:"ChemRxiv"',
    venue: 'ChemRxiv',
    defaultField: 'chemistry',
    isPreprint: true,
  },
  researchsquare: {
    scope: 'SRC:PPR AND PUBLISHER:"Research Square"',
    venue: 'Research Square',
    defaultField: 'other',
    isPreprint: true,
  },
};

function inferEpmcSource(r: EpmcResult, hint?: EuropePmcSource): EuropePmcSource {
  if (hint) return hint;
  const pub = (r.bookOrReportDetails?.publisher ?? '').toLowerCase();
  if (pub.includes('biorxiv')) return 'biorxiv';
  if (pub.includes('medrxiv')) return 'medrxiv';
  if (pub.includes('chemrxiv')) return 'chemrxiv';
  if (pub.includes('research square')) return 'researchsquare';
  return 'pubmed';
}

export function normalizeEuropePmcItem(
  r: EpmcResult,
  sourceHint?: EuropePmcSource,
  maxAuthors = 40,
): Paper | null {
  const title = cleanText(r.title ?? '');
  const abstract = cleanAbstract(r.abstractText ?? '');
  if (!title || !abstract || !r.id) return null;

  const src = inferEpmcSource(r, sourceHint);
  const cfg = SOURCE_CONFIG[src];
  const rawAuthors = r.authorList?.author ?? [];
  const authors = rawAuthors.length
    ? rawAuthors
        .map((a) => {
          if (a.firstName && a.lastName) return cleanText(`${a.firstName} ${a.lastName}`);
          return cleanText(a.fullName ?? '');
        })
        .filter(Boolean)
        .slice(0, maxAuthors)
    : (r.authorString ?? '')
        .split(',')
        .map((s) => cleanText(s.replace(/\.$/, '')))
        .filter(Boolean)
        .slice(0, maxAuthors);

  const institutions = [
    ...new Set(
      rawAuthors
        .flatMap((a) => a.authorAffiliationDetailsList?.authorAffiliation ?? [])
        .map((af) => cleanText(af.affiliation ?? ''))
        .filter(Boolean),
    ),
  ].slice(0, 6);

  const doi = normalizeDoi(r.doi);
  const yearRaw = r.journalInfo?.yearOfPublication ?? Number.parseInt(r.pubYear ?? '', 10);
  const year = Number.isFinite(yearRaw) && yearRaw > 1800 ? yearRaw : null;
  const date = r.firstPublicationDate ?? (year ? `${year}-01-01` : null);

  const urls = r.fullTextUrlList?.fullTextUrl ?? [];
  const pdfEntry =
    urls.find((u) => u.documentStyle === 'pdf' && u.availabilityCode === 'OA') ??
    urls.find((u) => u.documentStyle === 'pdf');
  const htmlEntry =
    urls.find((u) => u.availabilityCode === 'OA' && u.url) ?? urls.find((u) => u.url);
  const pdfUrl = pdfEntry?.url ?? null;
  const isOpenAccess = Boolean(r.isOpenAccess === 'Y' || cfg.isPreprint || pdfUrl);

  const journal =
    cleanText(r.journalInfo?.journal?.title ?? r.bookOrReportDetails?.publisher ?? '') || cfg.venue;

  const topics = [
    ...new Set([
      ...(r.keywordList?.keyword ?? []),
      ...(r.meshHeadingList?.meshHeading ?? []).map((m) => m.descriptorName ?? ''),
    ]),
  ]
    .map((t) => cleanText(t))
    .filter(Boolean)
    .slice(0, 6);

  const pubTypes = (r.pubTypeList?.pubType ?? []).map((t) => t.toLowerCase());
  const retracted = pubTypes.some((t) => t.includes('retracted'));
  const publicationType =
    r.source === 'PPR' || cfg.isPreprint
      ? 'preprint'
      : r.source === 'MED' || pubTypes.some((t) => t.includes('journal') || t.includes('review'))
        ? 'peer-reviewed'
        : 'other';

  const url = doi
    ? `https://doi.org/${doi}`
    : (htmlEntry?.url ??
      (r.source === 'MED'
        ? `https://pubmed.ncbi.nlm.nih.gov/${r.id}/`
        : `https://europepmc.org/article/${r.source}/${r.id}`));

  return {
    id: `epmc:${r.source}:${r.id}`,
    title,
    abstract,
    authors,
    institutions,
    journal,
    year,
    date,
    citations: r.citedByCount ?? 0,
    doi,
    pdfUrl,
    url,
    topics,
    source: src,
    field: fieldSlugFromText(`${title} ${topics.join(' ')} ${journal}`, cfg.defaultField),
    isOpenAccess,
    oaStatus: isOpenAccess ? (cfg.isPreprint ? 'green' : 'gold') : 'closed',
    oaUrl: pdfUrl ?? htmlEntry?.url ?? null,
    publicationType,
    retracted,
  };
}

const sanitize = (s: string) =>
  s
    .replace(/["()[\]:\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export async function searchEuropePmc(opts: {
  source: EuropePmcSource;
  q: string;
  fieldKeyword?: string;
  sort: SortMode;
  cursor?: string;
  limit: number;
  yearFrom?: number;
  yearTo?: number;
  oaOnly?: boolean;
  author?: string;
  journal?: string;
}): Promise<{ papers: Paper[]; nextCursor: string | null }> {
  const cfg = SOURCE_CONFIG[opts.source];
  const parts: string[] = [cfg.scope, 'HAS_ABSTRACT:y'];

  const term = sanitize(opts.q || opts.fieldKeyword || '');
  if (term) {
    parts.push(`TITLE_ABS:(${term})`);
  } else if (opts.source === 'pubmed' && !opts.yearFrom && !opts.yearTo) {
    // Keep unfiltered PubMed browse fast by scoping to recent publications
    const y = new Date().getFullYear();
    parts.push(`PUB_YEAR:[${y - 1} TO ${y}]`);
  }

  if (opts.yearFrom || opts.yearTo) {
    const from = opts.yearFrom ?? 1900;
    const to = opts.yearTo ?? new Date().getFullYear();
    parts.push(`PUB_YEAR:[${from} TO ${to}]`);
  }
  if (opts.oaOnly && !cfg.isPreprint) parts.push('OPEN_ACCESS:y');
  if (opts.author) {
    const a = sanitize(opts.author);
    if (a) parts.push(`AUTH:"${a}"`);
  }
  if (opts.journal) {
    const j = sanitize(opts.journal);
    if (j) parts.push(`JOURNAL:"${j}"`);
  }

  const params = new URLSearchParams({
    query: parts.join(' AND '),
    resultType: 'core',
    pageSize: String(Math.min(25, Math.max(5, opts.limit))),
    cursorMark: opts.cursor || '*',
    format: 'json',
  });
  if (opts.sort === 'cited') params.set('sort', 'CITED desc');
  else if (opts.sort === 'latest' || !term) params.set('sort', 'P_PDATE_D desc');

  const data = await fetchJson<{
    nextCursorMark?: string;
    hitCount?: number;
    resultList?: { result?: EpmcResult[] };
  }>(`${BASE}?${params}`, {
    service: cfg.venue,
    timeoutMs: 10_000,
    retries: 0,
  });

  const rows = data.resultList?.result ?? [];
  const papers = rows
    .map((r) => normalizeEuropePmcItem(r, opts.source))
    .filter((p): p is Paper => p !== null);

  const nextCursor =
    rows.length > 0 && data.nextCursorMark && data.nextCursorMark !== (opts.cursor || '*')
      ? data.nextCursorMark
      : null;

  return { papers, nextCursor };
}

export async function fetchEuropePmcById(epmcSrc: string, extId: string): Promise<Paper | null> {
  const params = new URLSearchParams({
    query: `EXT_ID:${sanitize(extId)} AND SRC:${sanitize(epmcSrc)}`,
    resultType: 'core',
    pageSize: '1',
    format: 'json',
  });
  const data = await fetchJson<{ resultList?: { result?: EpmcResult[] } }>(`${BASE}?${params}`, {
    service: 'Europe PMC',
    timeoutMs: 10_000,
  });
  const item = data.resultList?.result?.[0];
  return item ? normalizeEuropePmcItem(item, undefined, 300) : null;
}
