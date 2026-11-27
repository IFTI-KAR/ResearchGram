import type { Paper } from '../types.js';

export function normalizeDoi(doi: string | null | undefined): string | null {
  if (!doi) return null;
  const d = doi
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//, '')
    .replace(/^doi:/, '');
  return d.length > 3 ? d : null;
}

export function titleKey(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

/** Merge `extra` into `base`, keeping the richest data from both. */
function merge(base: Paper, extra: Paper): Paper {
  return {
    ...base,
    tldr: base.tldr ?? extra.tldr,
    pdfUrl: base.pdfUrl ?? extra.pdfUrl,
    oaUrl: base.oaUrl ?? extra.oaUrl,
    doi: base.doi ?? extra.doi,
    citations: Math.max(base.citations, extra.citations),
    institutions: base.institutions.length ? base.institutions : extra.institutions,
    topics: base.topics.length ? base.topics : extra.topics,
    abstract: base.abstract.length >= extra.abstract.length ? base.abstract : extra.abstract,
    isOpenAccess: Boolean(base.isOpenAccess || extra.isOpenAccess),
    oaStatus: base.oaStatus ?? extra.oaStatus,
    publicationType:
      base.publicationType === 'peer-reviewed' || extra.publicationType === 'peer-reviewed'
        ? 'peer-reviewed'
        : (base.publicationType ?? extra.publicationType),
    retracted: Boolean(base.retracted || extra.retracted),
  };
}

/** De-duplicate by DOI, then by normalised title. First occurrence wins (order is preserved). */
export function dedupePapers(papers: Paper[]): Paper[] {
  const out: Paper[] = [];
  const byDoi = new Map<string, number>();
  const byTitle = new Map<string, number>();
  for (const p of papers) {
    const doi = normalizeDoi(p.doi);
    const tk = titleKey(p.title);
    const idx = (doi ? byDoi.get(doi) : undefined) ?? byTitle.get(tk);
    if (idx !== undefined) {
      out[idx] = merge(out[idx]!, p);
      continue;
    }
    const at = out.push(p) - 1;
    if (doi) byDoi.set(doi, at);
    if (tk.length > 8) byTitle.set(tk, at);
  }
  return out;
}
