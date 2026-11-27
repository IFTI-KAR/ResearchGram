import { config } from '../config.js';
import { fetchJson } from '../utils/http.js';
import { cleanAbstract, cleanText } from '../utils/abstract.js';
import { normalizeDoi } from '../utils/dedupe.js';
import { fieldSlugFromText } from './fields.js';
import type { Paper, PubTypeFilter, SortMode } from '../types.js';

export interface ExtraSearchOpts {
  q: string;
  fieldKeyword?: string;
  sort: SortMode;
  offset: number;
  limit: number;
  yearFrom?: number;
  yearTo?: number;
  oaOnly?: boolean;
  pubType?: PubTypeFilter;
  author?: string;
  journal?: string;
}

export interface ExtraSearchResult {
  papers: Paper[];
  nextOffset: number | null;
}

const cleanQuery = (s: string) =>
  s
    .replace(/[:"()[\]{}\\/|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// ---------------------------------------------------------------------------
// 1. Crossref (160M+ publisher DOI works)
// ---------------------------------------------------------------------------

interface CrossrefItem {
  DOI: string;
  title?: string[];
  abstract?: string;
  author?: { given?: string; family?: string; name?: string; affiliation?: { name?: string }[] }[];
  'container-title'?: string[];
  publisher?: string;
  type?: string;
  'is-referenced-by-count'?: number;
  published?: { 'date-parts'?: number[][] };
  'published-print'?: { 'date-parts'?: number[][] };
  'published-online'?: { 'date-parts'?: number[][] };
  issued?: { 'date-parts'?: number[][] };
  posted?: { 'date-parts'?: number[][] };
  URL?: string;
  link?: { URL?: string; 'content-type'?: string }[];
  subject?: string[];
  license?: { URL?: string }[];
}

export const encodeCrossrefId = (doi: string) => `cr:${Buffer.from(doi).toString('base64url')}`;

export function decodeCrossrefId(encoded: string): string | null {
  try {
    const raw = Buffer.from(encoded, 'base64url').toString('utf8');
    return raw.includes('/') ? raw : null;
  } catch {
    return null;
  }
}

function crossrefDate(item: CrossrefItem): { year: number | null; date: string | null } {
  const parts =
    item.published?.['date-parts']?.[0] ??
    item['published-online']?.['date-parts']?.[0] ??
    item['published-print']?.['date-parts']?.[0] ??
    item.posted?.['date-parts']?.[0] ??
    item.issued?.['date-parts']?.[0];
  if (!parts || !parts[0]) return { year: null, date: null };
  const y = parts[0];
  const m = String(parts[1] ?? 1).padStart(2, '0');
  const d = String(parts[2] ?? 1).padStart(2, '0');
  return { year: y, date: `${y}-${m}-${d}` };
}

export function normalizeCrossrefItem(item: CrossrefItem, maxAuthors = 40): Paper | null {
  const title = cleanText(item.title?.[0] ?? '');
  const abstract = cleanAbstract(item.abstract ?? '');
  const doi = normalizeDoi(item.DOI);
  if (!title || !abstract || !doi) return null;

  const authors = (item.author ?? [])
    .map((a) => cleanText(a.name ?? [a.given, a.family].filter(Boolean).join(' ')))
    .filter(Boolean)
    .slice(0, maxAuthors);
  const institutions = [
    ...new Set(
      (item.author ?? [])
        .flatMap((a) => a.affiliation ?? [])
        .map((af) => cleanText(af.name ?? ''))
        .filter(Boolean),
    ),
  ].slice(0, 6);

  const { year, date } = crossrefDate(item);
  const journal =
    cleanText(item['container-title']?.[0] ?? '') || cleanText(item.publisher ?? '') || 'Crossref';
  const pdfLink = (item.link ?? []).find(
    (l) =>
      l.URL && (l['content-type'] === 'application/pdf' || l.URL.toLowerCase().endsWith('.pdf')),
  );
  const hasCcLicense = (item.license ?? []).some((l) => /creativecommons\.org/i.test(l.URL ?? ''));
  const type = (item.type ?? '').toLowerCase();
  const publicationType =
    type === 'posted-content'
      ? 'preprint'
      : type === 'journal-article' || type === 'proceedings-article'
        ? 'peer-reviewed'
        : 'other';
  const topics = (item.subject ?? [])
    .map((s) => cleanText(s))
    .filter(Boolean)
    .slice(0, 5);

  return {
    id: encodeCrossrefId(doi),
    title,
    abstract,
    authors,
    institutions,
    journal,
    year,
    date,
    citations: item['is-referenced-by-count'] ?? 0,
    doi,
    pdfUrl: pdfLink?.URL ?? null,
    url: `https://doi.org/${doi}`,
    topics,
    source: 'crossref',
    field: fieldSlugFromText(`${title} ${topics.join(' ')} ${journal}`),
    isOpenAccess: Boolean(pdfLink?.URL || hasCcLicense),
    oaStatus: hasCcLicense ? 'gold' : undefined,
    oaUrl: pdfLink?.URL ?? null,
    publicationType,
    retracted: false,
  };
}

export async function searchCrossref(opts: ExtraSearchOpts): Promise<ExtraSearchResult> {
  const filters = ['has-abstract:true'];
  if (opts.yearFrom) filters.push(`from-pub-date:${opts.yearFrom}-01-01`);
  if (opts.yearTo) filters.push(`until-pub-date:${opts.yearTo}-12-31`);
  if (opts.pubType === 'preprint') filters.push('type:posted-content');
  else if (opts.pubType === 'peer-reviewed') filters.push('type:journal-article');

  const params = new URLSearchParams({
    filter: filters.join(','),
    rows: String(Math.min(30, opts.limit)),
    offset: String(opts.offset),
    mailto: config.mailto,
  });
  const q = cleanQuery(opts.q || opts.fieldKeyword || '');
  if (q) params.set('query.bibliographic', q);
  if (opts.author) params.set('query.author', cleanQuery(opts.author));
  if (opts.journal) params.set('query.container-title', cleanQuery(opts.journal));
  if (opts.sort === 'cited') {
    params.set('sort', 'is-referenced-by-count');
    params.set('order', 'desc');
  } else if (opts.sort === 'latest' || !q) {
    params.set('sort', 'published');
    params.set('order', 'desc');
  }

  const data = await fetchJson<{ message?: { items?: CrossrefItem[]; 'total-results'?: number } }>(
    `https://api.crossref.org/works?${params}`,
    { service: 'Crossref', timeoutMs: 9000, retries: 0 },
  );
  const items = data.message?.items ?? [];
  const total = data.message?.['total-results'] ?? 0;
  const papers = items.map((it) => normalizeCrossrefItem(it)).filter((p): p is Paper => p !== null);
  const nextOffset =
    items.length > 0 && opts.offset + opts.limit < Math.min(total, 10_000)
      ? opts.offset + opts.limit
      : null;
  return { papers, nextOffset };
}

export async function fetchCrossrefByEncodedDoi(encoded: string): Promise<Paper | null> {
  const doi = decodeCrossrefId(encoded);
  if (!doi) return null;
  const data = await fetchJson<{ message?: CrossrefItem }>(
    `https://api.crossref.org/works/${encodeURIComponent(doi)}?mailto=${encodeURIComponent(config.mailto)}`,
    { service: 'Crossref', timeoutMs: 9000 },
  );
  return data.message ? normalizeCrossrefItem(data.message, 300) : null;
}

// ---------------------------------------------------------------------------
// 2. DOAJ (Directory of Open Access Journals — 100% peer-reviewed OA)
// ---------------------------------------------------------------------------

interface DoajArticle {
  id: string;
  created_date?: string;
  bibjson?: {
    title?: string;
    abstract?: string;
    year?: string;
    month?: string;
    author?: { name?: string; affiliation?: string }[];
    journal?: { title?: string; publisher?: string };
    identifier?: { type?: string; id?: string }[];
    link?: { type?: string; content_type?: string; url?: string }[];
    keywords?: string[];
    subject?: { term?: string }[];
  };
}

export function normalizeDoajArticle(a: DoajArticle, maxAuthors = 40): Paper | null {
  const b = a.bibjson;
  const title = cleanText(b?.title ?? '');
  const abstract = cleanAbstract(b?.abstract ?? '');
  if (!title || !abstract || !a.id) return null;

  const doiRaw = b?.identifier?.find((i) => i.type?.toLowerCase() === 'doi')?.id;
  const doi = normalizeDoi(doiRaw);
  const yearNum = Number.parseInt(b?.year ?? '', 10);
  const year = Number.isFinite(yearNum) && yearNum > 1800 ? yearNum : null;
  const date = a.created_date?.slice(0, 10) ?? (year ? `${year}-01-01` : null);
  const links = b?.link ?? [];
  const pdfUrl =
    links.find((l) => l.content_type?.toLowerCase() === 'pdf' || /\.pdf(\?|$)/i.test(l.url ?? ''))
      ?.url ?? null;
  const fullUrl = links.find((l) => l.url)?.url ?? null;
  const authors = (b?.author ?? [])
    .map((au) => cleanText(au.name ?? ''))
    .filter(Boolean)
    .slice(0, maxAuthors);
  const institutions = [
    ...new Set((b?.author ?? []).map((au) => cleanText(au.affiliation ?? '')).filter(Boolean)),
  ].slice(0, 6);
  const journal = cleanText(b?.journal?.title ?? b?.journal?.publisher ?? '') || 'DOAJ';
  const topics = [
    ...new Set([...(b?.keywords ?? []), ...(b?.subject ?? []).map((s) => s.term ?? '')]),
  ]
    .map((t) => cleanText(t))
    .filter(Boolean)
    .slice(0, 6);

  return {
    id: `doaj:${a.id}`,
    title,
    abstract,
    authors,
    institutions,
    journal,
    year,
    date,
    citations: 0,
    doi,
    pdfUrl,
    url: doi ? `https://doi.org/${doi}` : (fullUrl ?? `https://doaj.org/article/${a.id}`),
    topics,
    source: 'doaj',
    field: fieldSlugFromText(`${title} ${topics.join(' ')} ${journal}`),
    isOpenAccess: true,
    oaStatus: 'gold',
    oaUrl: pdfUrl ?? fullUrl,
    publicationType: 'peer-reviewed',
    retracted: false,
  };
}

export async function searchDoaj(opts: ExtraSearchOpts): Promise<ExtraSearchResult> {
  const parts: string[] = [];
  const q = cleanQuery(opts.q || opts.fieldKeyword || '');
  if (q) parts.push(`(${q})`);
  if (opts.yearFrom || opts.yearTo) {
    parts.push(
      `bibjson.year:[${opts.yearFrom ?? 1900} TO ${opts.yearTo ?? new Date().getFullYear()}]`,
    );
  }
  if (opts.author) parts.push(`bibjson.author.name:"${cleanQuery(opts.author)}"`);
  if (opts.journal) parts.push(`bibjson.journal.title:"${cleanQuery(opts.journal)}"`);
  const query = parts.length ? parts.join(' AND ') : `bibjson.year:${new Date().getFullYear()}`;

  const page = Math.floor(opts.offset / Math.max(1, opts.limit)) + 1;
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(Math.min(30, opts.limit)),
  });
  if (opts.sort === 'latest' || !q) params.set('sort', 'created_date:desc');

  const data = await fetchJson<{ total?: number; results?: DoajArticle[] }>(
    `https://doaj.org/api/search/articles/${encodeURIComponent(query)}?${params}`,
    { service: 'DOAJ', timeoutMs: 8000, retries: 0 },
  );
  const rows = data.results ?? [];
  const total = data.total ?? 0;
  const papers = rows.map((r) => normalizeDoajArticle(r)).filter((p): p is Paper => p !== null);
  const nextOffset =
    rows.length > 0 && page * opts.limit < Math.min(total, 1000) ? opts.offset + opts.limit : null;
  return { papers, nextOffset };
}

export async function fetchDoajById(id: string): Promise<Paper | null> {
  const data = await fetchJson<DoajArticle>(
    `https://doaj.org/api/articles/${encodeURIComponent(id)}`,
    { service: 'DOAJ', timeoutMs: 8000 },
  );
  return normalizeDoajArticle(data, 300);
}

// ---------------------------------------------------------------------------
// 3. HAL (Hyper Articles en Ligne — European open research archive)
// ---------------------------------------------------------------------------

interface HalDoc {
  halId_s: string;
  title_s?: string[];
  en_title_s?: string[];
  abstract_s?: string[];
  en_abstract_s?: string[];
  authFullName_s?: string[];
  producedDateY_i?: number;
  producedDate_s?: string;
  doiId_s?: string;
  fileMain_s?: string;
  uri_s?: string;
  journalTitle_s?: string;
  docType_s?: string;
  keyword_s?: string[];
  domain_s?: string[];
}

const HAL_FIELDS =
  'halId_s,title_s,en_title_s,abstract_s,en_abstract_s,authFullName_s,producedDateY_i,producedDate_s,doiId_s,fileMain_s,uri_s,journalTitle_s,docType_s,keyword_s,domain_s';

export function normalizeHalDoc(doc: HalDoc, maxAuthors = 40): Paper | null {
  const title = cleanText(doc.en_title_s?.[0] ?? doc.title_s?.[0] ?? '');
  const abstract = cleanAbstract(doc.en_abstract_s?.[0] ?? doc.abstract_s?.[0] ?? '');
  if (!title || !abstract || !doc.halId_s) return null;

  const doi = normalizeDoi(doc.doiId_s);
  const year = doc.producedDateY_i ?? null;
  const date = doc.producedDate_s ?? (year ? `${year}-01-01` : null);
  const docType = (doc.docType_s ?? '').toUpperCase();
  const publicationType =
    docType === 'UNDEFINED' || docType === 'REPORT'
      ? 'preprint'
      : docType === 'ART' || docType === 'COMM' || docType === 'OUV' || docType === 'COUV'
        ? 'peer-reviewed'
        : 'other';
  const topics = (doc.keyword_s ?? [])
    .map((k) => cleanText(k))
    .filter(Boolean)
    .slice(0, 6);
  const journal = cleanText(doc.journalTitle_s ?? '') || 'HAL Open Archive';
  const pdfUrl = doc.fileMain_s ?? null;

  return {
    id: `hal:${doc.halId_s}`,
    title,
    abstract,
    authors: (doc.authFullName_s ?? [])
      .map((a) => cleanText(a))
      .filter(Boolean)
      .slice(0, maxAuthors),
    institutions: [],
    journal,
    year,
    date,
    citations: 0,
    doi,
    pdfUrl,
    url: doc.uri_s ?? (doi ? `https://doi.org/${doi}` : `https://hal.science/${doc.halId_s}`),
    topics,
    source: 'hal',
    field: fieldSlugFromText(`${title} ${topics.join(' ')} ${(doc.domain_s ?? []).join(' ')}`),
    isOpenAccess: Boolean(pdfUrl),
    oaStatus: pdfUrl ? 'green' : undefined,
    oaUrl: pdfUrl ?? doc.uri_s ?? null,
    publicationType,
    retracted: false,
  };
}

export async function searchHal(opts: ExtraSearchOpts): Promise<ExtraSearchResult> {
  const q = cleanQuery(opts.q || opts.fieldKeyword || '') || '*:*';
  const params = new URLSearchParams({
    q,
    wt: 'json',
    rows: String(Math.min(30, opts.limit)),
    start: String(opts.offset),
    fl: HAL_FIELDS,
  });
  params.append('fq', 'abstract_s:*');
  if (opts.yearFrom || opts.yearTo) {
    params.append(
      'fq',
      `producedDateY_i:[${opts.yearFrom ?? 1900} TO ${opts.yearTo ?? new Date().getFullYear()}]`,
    );
  }
  if (opts.oaOnly) params.append('fq', 'openAccess_bool:true');
  if (opts.pubType === 'preprint') params.append('fq', 'docType_s:UNDEFINED');
  else if (opts.pubType === 'peer-reviewed') params.append('fq', 'docType_s:(ART OR COMM)');
  if (opts.author) params.append('fq', `authFullName_t:(${cleanQuery(opts.author)})`);
  if (opts.journal) params.append('fq', `journalTitle_t:(${cleanQuery(opts.journal)})`);
  if (opts.sort === 'latest' || q === '*:*') params.set('sort', 'producedDate_tdate desc');

  const data = await fetchJson<{ response?: { numFound?: number; docs?: HalDoc[] } }>(
    `https://api.archives-ouvertes.fr/search/?${params}`,
    { service: 'HAL', timeoutMs: 8000, retries: 0 },
  );
  const docs = data.response?.docs ?? [];
  const total = data.response?.numFound ?? 0;
  const papers = docs.map((d) => normalizeHalDoc(d)).filter((p): p is Paper => p !== null);
  const nextOffset =
    docs.length > 0 && opts.offset + opts.limit < Math.min(total, 5000)
      ? opts.offset + opts.limit
      : null;
  return { papers, nextOffset };
}

export async function fetchHalById(halId: string): Promise<Paper | null> {
  const params = new URLSearchParams({
    q: `halId_s:"${cleanQuery(halId)}"`,
    wt: 'json',
    rows: '1',
    fl: HAL_FIELDS,
  });
  const data = await fetchJson<{ response?: { docs?: HalDoc[] } }>(
    `https://api.archives-ouvertes.fr/search/?${params}`,
    { service: 'HAL', timeoutMs: 8000 },
  );
  const doc = data.response?.docs?.[0];
  return doc ? normalizeHalDoc(doc, 300) : null;
}

// ---------------------------------------------------------------------------
// 4. PLOS (Public Library of Science — PLOS ONE, Biology, Medicine, CompBio)
// ---------------------------------------------------------------------------

interface PlosDoc {
  id: string;
  title_display?: string;
  abstract?: string[];
  author_display?: string[];
  journal?: string;
  publication_date?: string;
  article_type?: string;
  subject?: string[];
}

export function normalizePlosDoc(doc: PlosDoc, maxAuthors = 40): Paper | null {
  const title = cleanText(doc.title_display ?? '');
  const abstract = cleanAbstract(doc.abstract?.[0] ?? '');
  if (!title || !abstract || !doc.id) return null;

  const doi = normalizeDoi(doc.id);
  const slug = doc.id.replace(/^10\.1371\//, '');
  const date = doc.publication_date?.slice(0, 10) ?? null;
  const year = date ? Number.parseInt(date.slice(0, 4), 10) : null;
  const journal = cleanText(doc.journal ?? '') || 'PLOS ONE';
  const topics = (doc.subject ?? [])
    .map((s) => cleanText(s))
    .filter(Boolean)
    .slice(0, 6);
  const pdfUrl = `https://journals.plos.org/plosone/article/file?id=${encodeURIComponent(doc.id)}&type=printable`;

  return {
    id: `plos:${slug}`,
    title,
    abstract,
    authors: (doc.author_display ?? [])
      .map((a) => cleanText(a))
      .filter(Boolean)
      .slice(0, maxAuthors),
    institutions: [],
    journal,
    year,
    date,
    citations: 0,
    doi,
    pdfUrl,
    url: `https://doi.org/${doc.id}`,
    topics,
    source: 'plos',
    field: fieldSlugFromText(`${title} ${topics.join(' ')} ${journal}`, 'biology'),
    isOpenAccess: true,
    oaStatus: 'gold',
    oaUrl: pdfUrl,
    publicationType: 'peer-reviewed',
    retracted: false,
  };
}

export async function searchPlos(opts: ExtraSearchOpts): Promise<ExtraSearchResult> {
  const parts = ['doc_type:full', 'abstract:[* TO *]'];
  const q = cleanQuery(opts.q || opts.fieldKeyword || '');
  if (q) parts.push(`(title:(${q}) OR abstract:(${q}))`);
  if (opts.yearFrom || opts.yearTo) {
    const from = `${opts.yearFrom ?? 2003}-01-01T00:00:00Z`;
    const to = `${opts.yearTo ?? new Date().getFullYear()}-12-31T23:59:59Z`;
    parts.push(`publication_date:[${from} TO ${to}]`);
  }
  if (opts.author) parts.push(`author:(${cleanQuery(opts.author)})`);
  if (opts.journal) parts.push(`journal:"${cleanQuery(opts.journal)}"`);

  const params = new URLSearchParams({
    q: parts.join(' AND '),
    wt: 'json',
    rows: String(Math.min(30, opts.limit)),
    start: String(opts.offset),
    fl: 'id,title_display,abstract,author_display,journal,publication_date,article_type,subject',
  });
  if (opts.sort === 'latest' || !q) params.set('sort', 'publication_date desc');

  const data = await fetchJson<{ response?: { numFound?: number; docs?: PlosDoc[] } }>(
    `https://api.plos.org/search?${params}`,
    { service: 'PLOS', timeoutMs: 8000, retries: 0 },
  );
  const docs = data.response?.docs ?? [];
  const total = data.response?.numFound ?? 0;
  const papers = docs.map((d) => normalizePlosDoc(d)).filter((p): p is Paper => p !== null);
  const nextOffset =
    docs.length > 0 && opts.offset + opts.limit < Math.min(total, 5000)
      ? opts.offset + opts.limit
      : null;
  return { papers, nextOffset };
}

export async function fetchPlosBySlug(slug: string): Promise<Paper | null> {
  const doi = slug.startsWith('10.1371/') ? slug : `10.1371/${slug}`;
  const params = new URLSearchParams({
    q: `id:"${doi}" AND doc_type:full`,
    wt: 'json',
    rows: '1',
    fl: 'id,title_display,abstract,author_display,journal,publication_date,article_type,subject',
  });
  const data = await fetchJson<{ response?: { docs?: PlosDoc[] } }>(
    `https://api.plos.org/search?${params}`,
    { service: 'PLOS', timeoutMs: 8000 },
  );
  const doc = data.response?.docs?.[0];
  return doc ? normalizePlosDoc(doc, 300) : null;
}

// ---------------------------------------------------------------------------
// 5. Zenodo (CERN Open Research Repository)
// ---------------------------------------------------------------------------

interface ZenodoRecord {
  id: number | string;
  doi?: string;
  doi_url?: string;
  links?: { self_html?: string; html?: string };
  files?: { key?: string; links?: { self?: string } }[];
  metadata?: {
    title?: string;
    description?: string;
    publication_date?: string;
    access_right?: string;
    creators?: { name?: string; affiliation?: string }[];
    keywords?: string[];
    journal?: { title?: string };
    resource_type?: { subtype?: string; title?: string };
  };
}

export function normalizeZenodoRecord(rec: ZenodoRecord, maxAuthors = 40): Paper | null {
  const m = rec.metadata;
  const title = cleanText(m?.title ?? '');
  const abstract = cleanAbstract(m?.description ?? '');
  if (!title || !abstract || abstract.length < 30 || !rec.id) return null;

  const doi = normalizeDoi(rec.doi);
  const date = m?.publication_date?.slice(0, 10) ?? null;
  const year = date ? Number.parseInt(date.slice(0, 4), 10) : null;
  const pdfFile = (rec.files ?? []).find((f) => f.key?.toLowerCase().endsWith('.pdf'));
  const pdfUrl = pdfFile?.links?.self ?? null;
  const subtype = (m?.resource_type?.subtype ?? '').toLowerCase();
  const publicationType =
    subtype === 'preprint' || subtype === 'workingpaper'
      ? 'preprint'
      : subtype === 'article' || subtype === 'conferencepaper'
        ? 'peer-reviewed'
        : 'other';
  const journal =
    cleanText(m?.journal?.title ?? '') || cleanText(m?.resource_type?.title ?? '') || 'Zenodo';
  const topics = (m?.keywords ?? [])
    .map((k) => cleanText(k))
    .filter(Boolean)
    .slice(0, 6);
  const isOpenAccess = m?.access_right === 'open' || Boolean(pdfUrl);

  return {
    id: `zenodo:${rec.id}`,
    title,
    abstract,
    authors: (m?.creators ?? [])
      .map((c) => cleanText(c.name ?? ''))
      .filter(Boolean)
      .slice(0, maxAuthors),
    institutions: [
      ...new Set((m?.creators ?? []).map((c) => cleanText(c.affiliation ?? '')).filter(Boolean)),
    ].slice(0, 6),
    journal,
    year: year && Number.isFinite(year) ? year : null,
    date,
    citations: 0,
    doi,
    pdfUrl,
    url:
      rec.links?.self_html ??
      rec.links?.html ??
      rec.doi_url ??
      `https://zenodo.org/records/${rec.id}`,
    topics,
    source: 'zenodo',
    field: fieldSlugFromText(`${title} ${topics.join(' ')} ${journal}`),
    isOpenAccess,
    oaStatus: isOpenAccess ? 'green' : 'closed',
    oaUrl: pdfUrl ?? rec.links?.self_html ?? null,
    publicationType,
    retracted: false,
  };
}

export async function searchZenodo(opts: ExtraSearchOpts): Promise<ExtraSearchResult> {
  const page = Math.floor(opts.offset / Math.max(1, opts.limit)) + 1;
  const qParts: string[] = [];
  const q = cleanQuery(opts.q || opts.fieldKeyword || '');
  if (q) qParts.push(q);
  if (opts.yearFrom || opts.yearTo) {
    qParts.push(
      `metadata.publication_date:[${opts.yearFrom ?? 1900}-01-01 TO ${opts.yearTo ?? new Date().getFullYear()}-12-31]`,
    );
  }
  if (opts.author) qParts.push(`metadata.creators.name:"${cleanQuery(opts.author)}"`);

  const params = new URLSearchParams({
    type: 'publication',
    size: String(Math.min(25, opts.limit)),
    page: String(page),
    sort: opts.sort === 'latest' || !q ? 'mostrecent' : 'bestmatch',
  });
  if (qParts.length) params.set('q', qParts.join(' AND '));
  if (opts.oaOnly) params.set('access_right', 'open');
  if (opts.pubType === 'preprint') params.set('subtype', 'preprint');
  else if (opts.pubType === 'peer-reviewed') params.set('subtype', 'article');

  const data = await fetchJson<{ hits?: { total?: number; hits?: ZenodoRecord[] } }>(
    `https://zenodo.org/api/records?${params}`,
    { service: 'Zenodo', timeoutMs: 9000, retries: 0 },
  );
  const hits = data.hits?.hits ?? [];
  const total = data.hits?.total ?? 0;
  const papers = hits.map((h) => normalizeZenodoRecord(h)).filter((p): p is Paper => p !== null);
  const nextOffset =
    hits.length > 0 && page * opts.limit < Math.min(total, 1000) ? opts.offset + opts.limit : null;
  return { papers, nextOffset };
}

export async function fetchZenodoById(id: string): Promise<Paper | null> {
  const data = await fetchJson<ZenodoRecord>(
    `https://zenodo.org/api/records/${encodeURIComponent(id)}`,
    { service: 'Zenodo', timeoutMs: 9000 },
  );
  return normalizeZenodoRecord(data, 300);
}

// ---------------------------------------------------------------------------
// 6. ERIC (Education Resources Information Center)
// ---------------------------------------------------------------------------

interface EricDoc {
  id: string;
  title?: string;
  description?: string;
  author?: string[];
  publicationdateyear?: number;
  source?: string;
  publisher?: string;
  subject?: string[];
  publicationtype?: string[];
  url?: string;
  e_fulltextauth?: number;
  peerreviewed?: string;
}

export function normalizeEricDoc(doc: EricDoc, maxAuthors = 40): Paper | null {
  const title = cleanText(doc.title ?? '');
  const abstract = cleanAbstract(doc.description ?? '');
  if (!title || !abstract || !doc.id) return null;

  const year = doc.publicationdateyear ?? null;
  const hasEricPdf = doc.id.startsWith('ED') && doc.e_fulltextauth === 1;
  const pdfUrl = hasEricPdf ? `https://files.eric.ed.gov/fulltext/${doc.id}.pdf` : null;
  const journal = cleanText(doc.source ?? doc.publisher ?? '') || 'ERIC';
  const topics = (doc.subject ?? [])
    .map((s) => cleanText(s))
    .filter(Boolean)
    .slice(0, 6);
  const isPeer =
    doc.peerreviewed === 'T' || (doc.publicationtype ?? []).some((t) => /journal/i.test(t));

  return {
    id: `eric:${doc.id}`,
    title,
    abstract,
    authors: (doc.author ?? [])
      .map((a) => cleanText(a))
      .filter(Boolean)
      .slice(0, maxAuthors),
    institutions: [],
    journal,
    year,
    date: year ? `${year}-01-01` : null,
    citations: 0,
    doi: null,
    pdfUrl,
    url: doc.url ?? `https://eric.ed.gov/?id=${doc.id}`,
    topics,
    source: 'eric',
    field: fieldSlugFromText(`${title} ${topics.join(' ')}`, 'social'),
    isOpenAccess: Boolean(pdfUrl),
    oaStatus: pdfUrl ? 'green' : undefined,
    oaUrl: pdfUrl,
    publicationType: isPeer ? 'peer-reviewed' : 'other',
    retracted: false,
  };
}

export async function searchEric(opts: ExtraSearchOpts): Promise<ExtraSearchResult> {
  const parts: string[] = [];
  const q = cleanQuery(opts.q || opts.fieldKeyword || '');
  if (q) parts.push(`(${q})`);
  if (opts.yearFrom || opts.yearTo) {
    parts.push(
      `publicationdateyear:[${opts.yearFrom ?? 1966} TO ${opts.yearTo ?? new Date().getFullYear()}]`,
    );
  }
  if (opts.author) parts.push(`author:"${cleanQuery(opts.author)}"`);
  if (opts.oaOnly) parts.push('e_fulltextauth:1');
  if (opts.pubType === 'peer-reviewed') parts.push('peerreviewed:T');
  const search = parts.length ? parts.join(' AND ') : 'education';

  const params = new URLSearchParams({
    search,
    start: String(opts.offset),
    rows: String(Math.min(30, opts.limit)),
    format: 'json',
  });
  const data = await fetchJson<{ response?: { numFound?: number; docs?: EricDoc[] } }>(
    `https://api.ies.ed.gov/eric/?${params}`,
    { service: 'ERIC', timeoutMs: 8000, retries: 0 },
  );
  const docs = data.response?.docs ?? [];
  const total = data.response?.numFound ?? 0;
  let papers = docs.map((d) => normalizeEricDoc(d)).filter((p): p is Paper => p !== null);
  if (opts.sort === 'latest') {
    papers = [...papers].sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
  }
  const nextOffset =
    docs.length > 0 && opts.offset + opts.limit < Math.min(total, 5000)
      ? opts.offset + opts.limit
      : null;
  return { papers, nextOffset };
}

export async function fetchEricById(id: string): Promise<Paper | null> {
  const data = await fetchJson<{ response?: { docs?: EricDoc[] } }>(
    `https://api.ies.ed.gov/eric/?search=id:${encodeURIComponent(id)}&format=json`,
    { service: 'ERIC', timeoutMs: 8000 },
  );
  const doc = data.response?.docs?.[0];
  return doc ? normalizeEricDoc(doc, 300) : null;
}

// ---------------------------------------------------------------------------
// 7. OSF Preprints (PsyArXiv, SocArXiv, EarthArXiv, MetaArXiv, AfricArXiv...)
// ---------------------------------------------------------------------------

interface OsfPreprint {
  id: string;
  attributes?: {
    title?: string;
    description?: string;
    date_published?: string | null;
    date_created?: string | null;
    doi?: string | null;
    tags?: string[];
  };
  links?: { html?: string; preprint_doi?: string };
  embeds?: {
    provider?: { data?: { attributes?: { name?: string } } };
    contributors?: {
      data?: {
        embeds?: { users?: { data?: { attributes?: { full_name?: string } } } };
      }[];
    };
  };
}

export function normalizeOsfPreprint(item: OsfPreprint, maxAuthors = 40): Paper | null {
  const a = item.attributes;
  const title = cleanText(a?.title ?? '');
  const abstract = cleanAbstract(a?.description ?? '');
  if (!title || !abstract || !item.id) return null;

  const doi = normalizeDoi(a?.doi ?? item.links?.preprint_doi);
  const dateRaw = a?.date_published ?? a?.date_created ?? null;
  const date = dateRaw?.slice(0, 10) ?? null;
  const year = date ? Number.parseInt(date.slice(0, 4), 10) : null;
  const provider =
    cleanText(item.embeds?.provider?.data?.attributes?.name ?? '') || 'OSF Preprints';
  const authors = (item.embeds?.contributors?.data ?? [])
    .map((c) => cleanText(c.embeds?.users?.data?.attributes?.full_name ?? ''))
    .filter(Boolean)
    .slice(0, maxAuthors);
  const topics = (a?.tags ?? [])
    .map((t) => cleanText(t))
    .filter(Boolean)
    .slice(0, 6);
  const defaultField = /psy/i.test(provider)
    ? 'psychology'
    : /soc|law/i.test(provider)
      ? 'social'
      : /earth/i.test(provider)
        ? 'climate'
        : 'other';

  return {
    id: `osf:${item.id}`,
    title,
    abstract,
    authors,
    institutions: [],
    journal: provider,
    year: year && Number.isFinite(year) ? year : null,
    date,
    citations: 0,
    doi,
    pdfUrl: null,
    url:
      item.links?.html ?? (doi ? `https://doi.org/${doi}` : `https://osf.io/preprints/${item.id}`),
    topics,
    source: 'osf',
    field: fieldSlugFromText(`${title} ${topics.join(' ')} ${provider}`, defaultField),
    isOpenAccess: true,
    oaStatus: 'green',
    oaUrl: item.links?.html ?? null,
    publicationType: 'preprint',
    retracted: false,
  };
}

export async function searchOsfPreprints(opts: ExtraSearchOpts): Promise<ExtraSearchResult> {
  const page = Math.floor(opts.offset / Math.max(1, opts.limit)) + 1;
  const params = new URLSearchParams({
    'page[size]': String(Math.min(20, opts.limit)),
    page: String(page),
  });
  params.append('embed', 'contributors');
  params.append('embed', 'provider');
  const q = cleanQuery(opts.q || opts.fieldKeyword || '');
  if (q) params.set('filter[title]', q);
  if (opts.sort === 'latest' || !q) params.set('sort', '-date_published');
  if (opts.yearFrom) params.set('filter[date_published][gte]', `${opts.yearFrom}-01-01`);
  if (opts.yearTo) params.set('filter[date_published][lte]', `${opts.yearTo}-12-31`);

  const data = await fetchJson<{ data?: OsfPreprint[]; links?: { next?: string | null } }>(
    `https://api.osf.io/v2/preprints/?${params}`,
    { service: 'OSF Preprints', timeoutMs: 9000, retries: 0 },
  );
  const rows = data.data ?? [];
  const papers = rows.map((r) => normalizeOsfPreprint(r)).filter((p): p is Paper => p !== null);
  const nextOffset = rows.length > 0 && data.links?.next ? opts.offset + opts.limit : null;
  return { papers, nextOffset };
}

export async function fetchOsfPreprintById(id: string): Promise<Paper | null> {
  const data = await fetchJson<{ data?: OsfPreprint }>(
    `https://api.osf.io/v2/preprints/${encodeURIComponent(id)}/?embed=contributors&embed=provider`,
    { service: 'OSF Preprints', timeoutMs: 9000 },
  );
  return data.data ? normalizeOsfPreprint(data.data, 300) : null;
}
