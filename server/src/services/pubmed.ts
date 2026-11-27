import { XMLParser } from 'fast-xml-parser';
import { fetchJson, fetchText } from '../utils/http.js';
import { cleanAbstract, cleanText } from '../utils/abstract.js';
import { normalizeDoi } from '../utils/dedupe.js';
import { fieldSlugFromText } from './fields.js';
import type { Paper, SortMode } from '../types.js';

const ESEARCH = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi';
const EFETCH = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  isArray: (name) =>
    [
      'PubmedArticle',
      'AbstractText',
      'Author',
      'AffiliationInfo',
      'ELocationID',
      'ArticleId',
      'MeshHeading',
      'Keyword',
      'PublicationType',
    ].includes(name),
});

const MONTHS: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  oct: '10',
  nov: '11',
  dec: '12',
};

/** Recursively extract plain text from a fast-xml-parser node (handles inline <i>, <sup>, etc.). */
function xmlText(node: unknown): string {
  if (node == null) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(xmlText).join(' ');
  if (typeof node === 'object') {
    const obj = node as Record<string, unknown>;
    const parts: string[] = [];
    for (const [k, v] of Object.entries(obj)) {
      if (k.startsWith('@_')) continue;
      parts.push(xmlText(v));
    }
    return parts.join(' ');
  }
  return '';
}

interface RawPubmedArticle {
  MedlineCitation?: {
    PMID?: unknown;
    Article?: {
      Journal?: {
        Title?: unknown;
        ISOAbbreviation?: unknown;
        JournalIssue?: {
          PubDate?: { Year?: unknown; Month?: unknown; Day?: unknown; MedlineDate?: unknown };
        };
      };
      ArticleTitle?: unknown;
      Abstract?: { AbstractText?: unknown[] };
      AuthorList?: {
        Author?: {
          LastName?: unknown;
          ForeName?: unknown;
          CollectiveName?: unknown;
          AffiliationInfo?: { Affiliation?: unknown }[];
        }[];
      };
      ELocationID?: { '@_EIdType'?: string; '#text'?: unknown }[];
      PublicationTypeList?: { PublicationType?: unknown[] };
    };
    MeshHeadingList?: { MeshHeading?: { DescriptorName?: unknown }[] };
    KeywordList?: { Keyword?: unknown[] } | { Keyword?: unknown[] }[];
  };
  PubmedData?: {
    ArticleIdList?: { ArticleId?: { '@_IdType'?: string; '#text'?: unknown }[] };
  };
}

export function normalizePubMedArticle(raw: RawPubmedArticle, maxAuthors = 40): Paper | null {
  const cit = raw.MedlineCitation;
  const art = cit?.Article;
  const pmid = cleanText(xmlText(cit?.PMID));
  const title = cleanText(xmlText(art?.ArticleTitle)).replace(/\.$/, '');
  const absNodes = art?.Abstract?.AbstractText ?? [];
  const absParts = absNodes
    .map((n) => {
      const label =
        n && typeof n === 'object' && '@_Label' in n
          ? String((n as Record<string, unknown>)['@_Label'] ?? '').trim()
          : '';
      const txt = cleanText(xmlText(n));
      if (!txt) return '';
      return label && !/^(unassigned|abstract)$/i.test(label) ? `${label}: ${txt}` : txt;
    })
    .filter(Boolean);
  const abstract = cleanAbstract(absParts.join(' '));
  if (!pmid || !title || !abstract) return null;

  const rawAuthors = art?.AuthorList?.Author ?? [];
  const authors = rawAuthors
    .map((a) => {
      const coll = cleanText(xmlText(a.CollectiveName));
      if (coll) return coll;
      return cleanText([xmlText(a.ForeName), xmlText(a.LastName)].filter(Boolean).join(' '));
    })
    .filter(Boolean)
    .slice(0, maxAuthors);

  const institutions = [
    ...new Set(
      rawAuthors
        .flatMap((a) => a.AffiliationInfo ?? [])
        .map((af) => cleanText(xmlText(af.Affiliation)))
        .filter(Boolean),
    ),
  ].slice(0, 6);

  const pubDate = art?.Journal?.JournalIssue?.PubDate;
  const yearStr =
    cleanText(xmlText(pubDate?.Year)) ||
    (cleanText(xmlText(pubDate?.MedlineDate)).match(/\b(19|20)\d{2}\b/)?.[0] ?? '');
  const yearNum = Number.parseInt(yearStr, 10);
  const year = Number.isFinite(yearNum) && yearNum > 1800 ? yearNum : null;
  const rawMonth = cleanText(xmlText(pubDate?.Month)).toLowerCase().slice(0, 3);
  const month = MONTHS[rawMonth] ?? (/^\d{1,2}$/.test(rawMonth) ? rawMonth.padStart(2, '0') : '01');
  const rawDay = cleanText(xmlText(pubDate?.Day));
  const day = /^\d{1,2}$/.test(rawDay) ? rawDay.padStart(2, '0') : '01';
  const date = year ? `${year}-${month}-${day}` : null;

  const articleIds = raw.PubmedData?.ArticleIdList?.ArticleId ?? [];
  const elocDoi = art?.ELocationID?.find((e) => e['@_EIdType'] === 'doi');
  const aidDoi = articleIds.find((a) => a['@_IdType'] === 'doi');
  const doi = normalizeDoi(cleanText(xmlText(aidDoi ?? elocDoi)));
  const pmcid = cleanText(xmlText(articleIds.find((a) => a['@_IdType'] === 'pmc')));

  const journal =
    cleanText(xmlText(art?.Journal?.Title)) ||
    cleanText(xmlText(art?.Journal?.ISOAbbreviation)) ||
    'PubMed';

  const kwLists = Array.isArray(cit?.KeywordList)
    ? cit.KeywordList
    : cit?.KeywordList
      ? [cit.KeywordList]
      : [];
  const topics = [
    ...new Set([
      ...kwLists.flatMap((kl) => (kl.Keyword ?? []).map((k) => cleanText(xmlText(k)))),
      ...(cit?.MeshHeadingList?.MeshHeading ?? []).map((m) => cleanText(xmlText(m.DescriptorName))),
    ]),
  ]
    .filter(Boolean)
    .slice(0, 6);

  const pubTypes = (art?.PublicationTypeList?.PublicationType ?? []).map((pt) =>
    cleanText(xmlText(pt)).toLowerCase(),
  );
  const retracted = pubTypes.some((t) => t.includes('retracted'));
  const isPreprint =
    pubTypes.some((t) => t.includes('preprint')) ||
    /\b(biorxiv|medrxiv|arxiv|research square)\b/i.test(journal);

  const oaUrl = pmcid ? `https://pmc.ncbi.nlm.nih.gov/articles/${pmcid}/` : null;

  return {
    id: `pubmed:${pmid}`,
    title,
    abstract,
    authors,
    institutions,
    journal,
    year,
    date,
    citations: 0,
    doi,
    pdfUrl: null,
    url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
    topics,
    source: 'pubmed',
    field: fieldSlugFromText(`${title} ${topics.join(' ')} ${journal}`, 'medicine'),
    isOpenAccess: Boolean(pmcid || isPreprint),
    oaStatus: pmcid ? 'green' : undefined,
    oaUrl,
    publicationType: isPreprint ? 'preprint' : 'peer-reviewed',
    retracted,
  };
}

/** Strip inline formatting tags before XML parsing so mixed-content text preserves word order. */
const stripInlineXml = (xml: string) =>
  xml.replace(/<\/?(?:i|b|u|sup|sub|em|strong|scp)\b[^>]*>/gi, '');

export function parsePubMedXml(xml: string, maxAuthors = 40): Paper[] {
  const doc = parser.parse(stripInlineXml(xml)) as {
    PubmedArticleSet?: { PubmedArticle?: RawPubmedArticle[] };
  };
  const articles = doc.PubmedArticleSet?.PubmedArticle ?? [];
  return articles
    .map((a) => normalizePubMedArticle(a, maxAuthors))
    .filter((p): p is Paper => p !== null);
}

const cleanTerm = (s: string) =>
  s
    .replace(/["()[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export async function searchPubMed(opts: {
  q: string;
  fieldKeyword?: string;
  sort: SortMode;
  offset: number;
  limit: number;
  yearFrom?: number;
  yearTo?: number;
  oaOnly?: boolean;
  author?: string;
  journal?: string;
}): Promise<{ papers: Paper[]; nextOffset: number | null }> {
  const parts: string[] = ['hasabstract[text]'];
  const q = cleanTerm(opts.q || opts.fieldKeyword || '');
  if (q) parts.push(`(${q}[tiab])`);
  if (opts.author) parts.push(`${cleanTerm(opts.author)}[au]`);
  if (opts.journal) parts.push(`"${cleanTerm(opts.journal)}"[ta]`);
  if (opts.oaOnly) parts.push('free full text[sb]');

  const params = new URLSearchParams({
    db: 'pubmed',
    term: parts.join(' AND '),
    retstart: String(opts.offset),
    retmax: String(Math.min(25, Math.max(5, opts.limit))),
    retmode: 'json',
    sort: opts.sort === 'latest' || !q ? 'pub_date' : 'relevance',
  });
  if (opts.yearFrom || opts.yearTo) {
    params.set('datetype', 'pdat');
    params.set('mindate', `${opts.yearFrom ?? 1900}/01/01`);
    params.set('maxdate', `${opts.yearTo ?? new Date().getFullYear()}/12/31`);
  }

  const es = await fetchJson<{
    esearchresult?: { count?: string; idlist?: string[] };
  }>(`${ESEARCH}?${params}`, { service: 'PubMed', timeoutMs: 8000, retries: 0 });

  const ids = es.esearchresult?.idlist ?? [];
  const total = Number.parseInt(es.esearchresult?.count ?? '0', 10) || 0;
  if (!ids.length) return { papers: [], nextOffset: null };

  const xml = await fetchText(
    `${EFETCH}?db=pubmed&id=${encodeURIComponent(ids.join(','))}&retmode=xml`,
    { service: 'PubMed', timeoutMs: 9000, retries: 0 },
  );
  const papers = parsePubMedXml(xml);
  const nextOffset =
    ids.length > 0 && opts.offset + opts.limit < Math.min(total, 5000)
      ? opts.offset + opts.limit
      : null;
  return { papers, nextOffset };
}

export async function fetchPubMedById(pmid: string): Promise<Paper | null> {
  const xml = await fetchText(`${EFETCH}?db=pubmed&id=${encodeURIComponent(pmid)}&retmode=xml`, {
    service: 'PubMed',
    timeoutMs: 9000,
  });
  return parsePubMedXml(xml, 300)[0] ?? null;
}
