import type { Paper } from '../types/paper';

export type TextCitationStyle = 'apa' | 'ieee' | 'mla' | 'chicago' | 'harvard' | 'vancouver';
export type CitationStyle = TextCitationStyle | 'bibtex' | 'ris' | 'csl';

export const TEXT_CITATION_STYLES: { id: TextCitationStyle; label: string }[] = [
  { id: 'apa', label: 'APA' },
  { id: 'ieee', label: 'IEEE' },
  { id: 'mla', label: 'MLA' },
  { id: 'chicago', label: 'Chicago' },
  { id: 'harvard', label: 'Harvard' },
  { id: 'vancouver', label: 'Vancouver' },
];

function splitName(full: string): { first: string[]; last: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { first: [], last: parts[0] ?? 'Unknown' };
  return { first: parts.slice(0, -1), last: parts[parts.length - 1]! };
}

function initialsOf(firstParts: string[], dots = true): string {
  return firstParts
    .map((p) => (dots ? `${p[0]!.toUpperCase()}.` : p[0]!.toUpperCase()))
    .join(dots ? ' ' : '');
}

function apaName(full: string): string {
  const { first, last } = splitName(full);
  return first.length ? `${last}, ${initialsOf(first)}` : last;
}

function ieeeName(full: string): string {
  const { first, last } = splitName(full);
  return first.length ? `${initialsOf(first)} ${last}` : last;
}

function vancouverName(full: string): string {
  const { first, last } = splitName(full);
  return first.length ? `${last} ${initialsOf(first, false)}` : last;
}

function lastFirstName(full: string): string {
  const { first, last } = splitName(full);
  return first.length ? `${last}, ${first.join(' ')}` : last;
}

const cleanTitle = (t: string) => t.trim().replace(/\.$/, '');
const paperUrl = (p: Paper) => (p.doi ? `https://doi.org/${p.doi}` : p.url);

export function toAPA(p: Paper): string {
  const names = p.authors.map(apaName);
  let authors: string;
  if (names.length === 0) authors = 'Unknown author';
  else if (names.length === 1) authors = names[0]!;
  else if (names.length <= 20)
    authors = `${names.slice(0, -1).join(', ')}, & ${names[names.length - 1]}`;
  else authors = `${names.slice(0, 19).join(', ')}, … ${names[names.length - 1]}`;
  return `${authors} (${p.year ?? 'n.d.'}). ${cleanTitle(p.title)}. ${p.journal}. ${paperUrl(p)}`;
}

export function toMLA(p: Paper): string {
  let authors: string;
  if (p.authors.length === 0) authors = 'Unknown author';
  else if (p.authors.length === 1) authors = lastFirstName(p.authors[0]!);
  else if (p.authors.length === 2) authors = `${lastFirstName(p.authors[0]!)}, and ${p.authors[1]}`;
  else authors = `${lastFirstName(p.authors[0]!)}, et al.`;
  const year = p.year ?? 'n.d.';
  const authorEnd = authors.endsWith('.') ? authors : `${authors}.`;
  return `${authorEnd} "${cleanTitle(p.title)}." ${p.journal}, ${year}, ${paperUrl(p)}.`;
}

export function toIEEE(p: Paper): string {
  const names = p.authors.map(ieeeName);
  let authors: string;
  if (names.length === 0) authors = 'Unknown author';
  else if (names.length === 1) authors = names[0]!;
  else if (names.length === 2) authors = `${names[0]} and ${names[1]}`;
  else if (names.length <= 6)
    authors = `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
  else authors = `${names[0]} et al.`;
  const doiPart = p.doi ? `, doi: ${p.doi}` : `, [Online]. Available: ${p.url}`;
  return `${authors}, "${cleanTitle(p.title)}," ${p.journal}, ${p.year ?? 'n.d.'}${doiPart}.`;
}

export function toChicago(p: Paper): string {
  let authors: string;
  if (p.authors.length === 0) authors = 'Unknown author';
  else if (p.authors.length === 1) authors = lastFirstName(p.authors[0]!);
  else if (p.authors.length === 2) authors = `${lastFirstName(p.authors[0]!)}, and ${p.authors[1]}`;
  else if (p.authors.length <= 10)
    authors = `${lastFirstName(p.authors[0]!)}, ${p.authors.slice(1, -1).join(', ')}, and ${p.authors[p.authors.length - 1]}`;
  else authors = `${lastFirstName(p.authors[0]!)}, ${p.authors.slice(1, 7).join(', ')}, et al.`;
  return `${authors}. "${cleanTitle(p.title)}." ${p.journal} (${p.year ?? 'n.d.'}). ${paperUrl(p)}.`;
}

export function toHarvard(p: Paper): string {
  const names = p.authors.map(apaName);
  let authors: string;
  if (names.length === 0) authors = 'Unknown author';
  else if (names.length === 1) authors = names[0]!;
  else if (names.length === 2) authors = `${names[0]} and ${names[1]}`;
  else if (names.length === 3) authors = `${names[0]}, ${names[1]} and ${names[2]}`;
  else authors = `${names[0]} et al.`;
  const doiPart = p.doi ? ` doi:${p.doi}.` : ` Available at: ${p.url}.`;
  return `${authors} (${p.year ?? 'n.d.'}) '${cleanTitle(p.title)}', ${p.journal}.${doiPart}`;
}

export function toVancouver(p: Paper): string {
  const names = p.authors.map(vancouverName);
  let authors: string;
  if (names.length === 0) authors = 'Unknown author';
  else if (names.length <= 6) authors = names.join(', ');
  else authors = `${names.slice(0, 6).join(', ')}, et al`;
  const doiPart = p.doi ? ` doi:${p.doi}` : ` Available from: ${p.url}`;
  return `${authors}. ${cleanTitle(p.title)}. ${p.journal}. ${p.year ?? 'n.d.'}.${doiPart}`;
}

export function inTextCitation(p: Paper, style: TextCitationStyle = 'apa'): string {
  const firstLast = splitName(p.authors[0] ?? 'Unknown').last;
  const secondLast = p.authors[1] ? splitName(p.authors[1]).last : '';
  const year = p.year ?? 'n.d.';
  if (style === 'ieee') return '[1]';
  if (style === 'vancouver') return '(1)';
  if (style === 'mla') {
    if (p.authors.length <= 1) return `(${firstLast})`;
    if (p.authors.length === 2) return `(${firstLast} and ${secondLast})`;
    return `(${firstLast} et al.)`;
  }
  const sep = style === 'apa' ? ' & ' : ' and ';
  if (p.authors.length <= 1) return `(${firstLast}, ${year})`;
  if (p.authors.length === 2) return `(${firstLast}${sep}${secondLast}, ${year})`;
  return `(${firstLast} et al., ${year})`;
}

const bibEscape = (s: string) => s.replace(/([&%$#_{}])/g, '\\$1');

function baseBibKey(p: Paper): string {
  const last = (p.authors[0] ?? 'anon')
    .split(/\s+/)
    .pop()!
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  const firstWord =
    p.title
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .split(/\s+/)
      .find((w) => w.length > 3) ?? 'paper';
  return `${last || 'paper'}${p.year ?? ''}${firstWord}`;
}

export function toBibTeX(p: Paper, keyOverride?: string): string {
  const key = keyOverride || baseBibKey(p);
  const arxivId = p.id.startsWith('arxiv:')
    ? p.id.slice(6)
    : p.doi?.startsWith('10.48550/arXiv.')
      ? p.doi.slice('10.48550/arXiv.'.length)
      : null;
  const isPreprint =
    p.publicationType === 'preprint' || p.id.startsWith('arxiv:') || /\barxiv\b/i.test(p.journal);
  const entryType = isPreprint ? 'misc' : 'article';
  const lines = [
    `  title = {${bibEscape(p.title)}}`,
    `  author = {${p.authors.map(bibEscape).join(' and ')}}`,
    isPreprint
      ? `  howpublished = {${bibEscape(p.journal)}}`
      : `  journal = {${bibEscape(p.journal)}}`,
    `  year = {${p.year ?? ''}}`,
  ];
  if (arxivId) {
    lines.push(`  eprint = {${arxivId}}`);
    lines.push('  archivePrefix = {arXiv}');
  }
  if (p.doi) lines.push(`  doi = {${p.doi}}`);
  lines.push(`  url = {${paperUrl(p)}}`);
  return `@${entryType}{${key},\n${lines.join(',\n')}\n}`;
}

/** RIS format compatible with Zotero, Mendeley, and EndNote. */
export function toRIS(p: Paper): string {
  const lines: string[] = [
    p.publicationType === 'preprint' ? 'TY  - UNPB' : 'TY  - JOUR',
    `TI  - ${cleanTitle(p.title)}`,
    ...p.authors.map((a) => `AU  - ${lastFirstName(a)}`),
    `JO  - ${p.journal}`,
  ];
  if (p.year) lines.push(`PY  - ${p.year}`);
  if (p.date) lines.push(`DA  - ${p.date.slice(0, 10).replace(/-/g, '/')}`);
  if (p.doi) lines.push(`DO  - ${p.doi}`);
  lines.push(`UR  - ${paperUrl(p)}`);
  if (p.abstract) lines.push(`AB  - ${p.abstract.replace(/\s+/g, ' ').trim()}`);
  for (const t of p.topics.slice(0, 6)) lines.push(`KW  - ${t}`);
  lines.push('ER  - ');
  return lines.join('\r\n');
}

/** CSL-JSON item compatible with Zotero, Pandoc, Quarto, and Typst. */
export function toCSLObject(p: Paper) {
  return {
    id: baseBibKey(p),
    type: p.publicationType === 'preprint' ? 'article' : 'article-journal',
    title: cleanTitle(p.title),
    author: p.authors.map((a) => {
      const { first, last } = splitName(a);
      return first.length ? { family: last, given: first.join(' ') } : { literal: last };
    }),
    'container-title': p.journal,
    issued: p.year ? { 'date-parts': [[p.year]] } : undefined,
    DOI: p.doi || undefined,
    URL: paperUrl(p),
    abstract: p.abstract || undefined,
  };
}

export function toCSLJson(p: Paper): string {
  return JSON.stringify(toCSLObject(p), null, 2);
}

export function formatCitation(p: Paper, style: CitationStyle): string {
  switch (style) {
    case 'apa':
      return toAPA(p);
    case 'mla':
      return toMLA(p);
    case 'ieee':
      return toIEEE(p);
    case 'chicago':
      return toChicago(p);
    case 'harvard':
      return toHarvard(p);
    case 'vancouver':
      return toVancouver(p);
    case 'bibtex':
      return toBibTeX(p);
    case 'ris':
      return toRIS(p);
    case 'csl':
      return toCSLJson(p);
  }
}

/** Deduplicates BibTeX keys when exporting a multi-paper collection. */
export function collectionToBibTeX(papers: Paper[]): string {
  const seen = new Map<string, number>();
  return (
    papers
      .map((p) => {
        const base = baseBibKey(p);
        const count = (seen.get(base) ?? 0) + 1;
        seen.set(base, count);
        return toBibTeX(p, count === 1 ? base : `${base}_${count}`);
      })
      .join('\n\n') + '\n'
  );
}

export function collectionToRIS(papers: Paper[]): string {
  return papers.map(toRIS).join('\r\n\r\n') + '\r\n';
}

export function collectionToCSLJson(papers: Paper[]): string {
  return JSON.stringify(papers.map(toCSLObject), null, 2) + '\n';
}

const csvCell = (v: unknown) =>
  `"${String(v ?? '')
    .replace(/"/g, '""')
    .replace(/\r?\n/g, ' ')}"`;

export function collectionToCSV(papers: Paper[]): string {
  const header = ['Title', 'Authors', 'Year', 'Venue', 'Citations', 'DOI', 'URL', 'OpenAccess'];
  const rows = papers.map((p) =>
    [
      p.title,
      p.authors.join('; '),
      p.year ?? '',
      p.journal,
      p.citations,
      p.doi ?? '',
      paperUrl(p),
      p.isOpenAccess ? 'Yes' : 'No',
    ]
      .map(csvCell)
      .join(','),
  );
  return `\uFEFF${header.join(',')}\n${rows.join('\n')}\n`;
}

export function collectionToBibliography(papers: Paper[], style: TextCitationStyle): string {
  return papers
    .map((p, i) => {
      const ref = formatCitation(p, style);
      return style === 'ieee' ? `[${i + 1}] ${ref}` : `${i + 1}. ${ref}`;
    })
    .join('\n');
}

export function downloadFile(
  content: string | Blob,
  filename: string,
  mime = 'text/plain;charset=utf-8',
) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
