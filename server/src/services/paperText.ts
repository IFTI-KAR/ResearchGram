import crypto from 'node:crypto';
import { XMLParser } from 'fast-xml-parser';
import { extractText, getDocumentProxy } from 'unpdf';
import { cacheGet, cacheSet } from '../cache/cache.js';
import { userAgent } from '../config.js';
import { cleanText } from '../utils/abstract.js';
import { fetchJson, fetchText } from '../utils/http.js';
import { lookupUnpaywall } from './unpaywall.js';

export interface PaperSection {
  heading: string;
  text: string;
}

export type FullTextSourceKind = 'arxiv-html' | 'pmc-bioc' | 'oa-pdf' | 'user' | 'none';

export interface FullPaperText {
  available: boolean;
  source: FullTextSourceKind;
  sourceLabel: string;
  pageCount?: number;
  charCount: number;
  sections: PaperSection[];
  fullText: string;
  pdfUrl?: string | null;
}

export interface FullTextLookupOpts {
  paperId?: string;
  title?: string;
  doi?: string | null;
  pdfUrl?: string | null;
  url?: string | null;
  customFullText?: string | null;
}

const MAX_READER_CHARS = 90_000;
const MAX_PDF_BYTES = 8 * 1024 * 1024; // 8 MB safety cap for remote OA PDFs
const xml = new XMLParser({ ignoreAttributes: false, parseTagValue: false });

const SKIP_HEADING_RE =
  /^(references|bibliography|acknowledg(?:e)?ments?|funding|conflict(?:s)? of interest|competing interests?|author contributions?|ethics statement|supplementary|data availability statement)\b/i;

const DATASET_HEADING_RE =
  /\b(dataset|datasets|data\s+collection|data\s+preprocessing|data\s+description|corpus|corpora|benchmark|benchmarks|participants?|cohort|study\s+population|patients?|sample\s+size|materials?\s+and\s+methods?|experimental\s+setup|evaluation\s+setup|implementation\s+details?|details\s+and\s+hyperparameters|ucf|kinetics|bair|imagenet|coco|cifar|mnist|wmt|squad|glue|mmlu|mimic|pubmedqa)\b/i;

const EXPERIMENT_HEADING_RE =
  /\b(experiment|experiments|evaluation|result|results|ablation|analysis|discussion|limitation|limitations|threats?\s+to\s+validity|conclusion|conclusions|future\s+work|appendix)\b/i;

const METHOD_HEADING_RE =
  /\b(method|methods|methodology|approach|architecture|model|framework|algorithm|system\s+design|proposed|formulation|training|study\s+design)\b/i;

const DATASET_SIGNAL_RE =
  /\b(dataset|datasets|benchmark|benchmarks|corpus|corpora|participants?|patients?|cohort|sample\s+size|training\s+(?:set|data|examples|videos|images|pairs)|test\s+(?:set|split|examples|videos)|validation\s+(?:set|split)|split|resolution|\d+\s*[x×]\s*\d+|frames?\b|videos?\b|clips?\b|million|\b\d+(?:\.\d+)?\s*[MK]\b|n\s*=\s*\d+|evaluated\s+on|we\s+evaluate\s+on|we\s+train\s+on)\b/gi;

function extractArxivId(opts: FullTextLookupOpts): string | null {
  if (opts.paperId?.startsWith('arxiv:')) return opts.paperId.slice(6);
  const doiMatch = opts.doi?.match(/10\.48550\/arXiv\.([\w.-]+)/i);
  if (doiMatch) return doiMatch[1]!;
  for (const link of [opts.pdfUrl, opts.url]) {
    const m = link?.match(/arxiv\.org\/(?:pdf|abs|html)\/([\d.]+(?:v\d+)?)/i);
    if (m) return m[1]!.replace(/\.pdf$/i, '');
  }
  return null;
}

function extractPmid(opts: FullTextLookupOpts): string | null {
  if (opts.paperId?.startsWith('pubmed:')) return opts.paperId.slice(7);
  const m = opts.url?.match(/pubmed\.ncbi\.nlm\.nih\.gov\/(\d+)/i);
  return m ? m[1]! : null;
}

const normTitle = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Splits raw paper text (from PDF or pasted text) into logical sections and stops before References. */
export function parseTextIntoSections(rawText: string): PaperSection[] {
  const normalized = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!normalized) return [];

  const headingLineRe =
    /^(?:(?:\d+(?:\.\d+){0,2}|[A-Z]\.\d+|[IVX]{1,4})\.?\s+[A-Z][^\n]{2,72}|(?:Abstract|Introduction|Background|Related Work|Methodology|Methods|Materials and Methods|Datasets?|Data|Experiments?|Experimental Setup|Evaluation|Results|Discussion|Limitations|Conclusion|Conclusions|Appendix(?:\s+[A-Z])?|References|Bibliography|Acknowledgments?)\b[^\n]{0,40})$/i;

  const lines = normalized.split('\n');
  const sections: PaperSection[] = [];
  let currentHeading = 'Full Text';
  let buf: string[] = [];

  const flush = () => {
    const text = cleanText(buf.join('\n')).trim();
    if (text.length >= 40 && !SKIP_HEADING_RE.test(currentHeading)) {
      sections.push({ heading: currentHeading, text });
    }
    buf = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (
      line.length >= 3 &&
      line.length <= 80 &&
      !line.endsWith('.') &&
      !line.endsWith(',') &&
      headingLineRe.test(line)
    ) {
      const cleanHeading = line
        .replace(/^(\d+(?:\.\d+){0,2}|[A-Z]\.\d+|[IVX]{1,4})\.?\s+/, '')
        .trim();
      if (/^(references|bibliography)\b/i.test(cleanHeading)) {
        flush();
        break;
      }
      flush();
      currentHeading = line;
    } else {
      buf.push(rawLine);
    }
  }
  flush();

  if (sections.length === 0) {
    const cleaned = cleanText(normalized).slice(0, MAX_READER_CHARS);
    return cleaned.length > 100 ? [{ heading: 'Full Paper', text: cleaned }] : [];
  }
  return sections;
}

function finalizeSections(
  sections: PaperSection[],
  source: FullTextSourceKind,
  sourceLabel: string,
  extra?: { pageCount?: number; pdfUrl?: string | null },
): FullPaperText | null {
  const filtered: PaperSection[] = [];
  let total = 0;
  for (const s of sections) {
    const heading = cleanText(s.heading).slice(0, 120) || 'Section';
    if (SKIP_HEADING_RE.test(heading)) continue;
    const text = cleanText(s.text);
    if (text.length < 30) continue;
    const remaining = MAX_READER_CHARS - total;
    if (remaining <= 100) break;
    const clipped = text.length > remaining ? `${text.slice(0, remaining)}…` : text;
    filtered.push({ heading, text: clipped });
    total += clipped.length;
  }
  if (total < 450 || filtered.length === 0) return null;
  const fullText = filtered.map((s) => `## ${s.heading}\n${s.text}`).join('\n\n');
  return {
    available: true,
    source,
    sourceLabel,
    pageCount: extra?.pageCount,
    charCount: fullText.length,
    sections: filtered,
    fullText,
    pdfUrl: extra?.pdfUrl ?? null,
  };
}

/** Tier 1: arXiv HTML (clean native semantic headings & paragraphs). */
async function tryArxivHtml(arxivId: string): Promise<FullPaperText | null> {
  try {
    const html = await fetchText(`https://arxiv.org/html/${encodeURIComponent(arxivId)}`, {
      service: 'arXivHTML',
      timeoutMs: 5000,
      retries: 0,
    });
    const article = html.match(/<article[\s\S]*?<\/article>/i)?.[0] ?? html;
    const cleanedHtml = article
      .replace(/<(script|style|nav|footer|math|svg)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<section[^>]*class="[^"]*ltx_bibliography[^"]*"[\s\S]*?<\/section>/gi, ' ');

    const chunks = cleanedHtml.split(/(?=<h[1-4][^>]*>)/i);
    const sections: PaperSection[] = [];
    for (const chunk of chunks) {
      const hMatch = chunk.match(/<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/i);
      const heading = hMatch ? cleanText(hMatch[1]!.replace(/<[^>]+>/g, ' ')) : 'Overview';
      if (/^(references|bibliography)\b/i.test(heading)) continue;
      const bodyHtml = hMatch ? chunk.slice(hMatch[0].length) : chunk;
      const body = cleanText(
        bodyHtml.replace(/<\/(p|li|tr|div)>/gi, '\n').replace(/<[^>]+>/g, ' '),
      );
      if (body.length >= 60) sections.push({ heading, text: body });
    }
    return finalizeSections(sections, 'arxiv-html', 'arXiv HTML', {
      pdfUrl: `https://arxiv.org/pdf/${arxivId}.pdf`,
    });
  } catch {
    return null;
  }
}

/** Looks up an exact matching arXiv ID by paper title (for IEEE/NeurIPS/OpenAlex works with an arXiv preprint). */
async function resolveArxivIdByTitle(title: string): Promise<string | null> {
  const clean = title
    .replace(/["():[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length < 10) return null;
  try {
    const q = `ti:"${clean.slice(0, 140)}"`;
    const body = await fetchText(
      `https://export.arxiv.org/api/query?search_query=${encodeURIComponent(q)}&max_results=3`,
      { service: 'arXivTitle', timeoutMs: 3500, retries: 0 },
    );
    const parsed = xml.parse(body) as {
      feed?: { entry?: { id?: string; title?: string } | { id?: string; title?: string }[] };
    };
    const raw = parsed.feed?.entry;
    const entries = !raw ? [] : Array.isArray(raw) ? raw : [raw];
    const target = normTitle(title);
    for (const e of entries) {
      const candidate = normTitle(String(e.title ?? ''));
      if (!candidate) continue;
      if (candidate === target || (target.length > 20 && candidate.includes(target))) {
        const m = String(e.id ?? '').match(/arxiv\.org\/abs\/([\w.-]+?)(?:v\d+)?$/i);
        if (m) return m[1]!;
      }
    }
  } catch {
    /* ignore */
  }
  return null;
}

interface BioCDoc {
  passages?: {
    infons?: { section_type?: string; type?: string };
    text?: string;
  }[];
}

/** Tier 2: NCBI PubMed Central Open Access BioC JSON (structured biomedical full text). */
async function tryPmcBioC(opts: FullTextLookupOpts): Promise<FullPaperText | null> {
  try {
    let lookupId = extractPmid(opts);
    if (!lookupId && opts.doi) {
      const conv = await fetchJson<{ records?: { pmcid?: string; pmid?: string }[] }>(
        `https://www.ncbi.nlm.nih.gov/pmc/utils/idconv/v1.0/?ids=${encodeURIComponent(opts.doi)}&format=json&tool=Researchgram&email=contact@researchgram.app`,
        { service: 'NCBI-IDConv', timeoutMs: 3000, retries: 0 },
      ).catch(() => null);
      lookupId = conv?.records?.[0]?.pmcid || conv?.records?.[0]?.pmid || null;
    }
    if (!lookupId) return null;

    const raw = await fetchJson<{ documents?: BioCDoc[] } | { documents?: BioCDoc[] }[]>(
      `https://www.ncbi.nlm.nih.gov/research/bionlp/RESTful/pmcoa.cgi/BioC_json/${encodeURIComponent(lookupId)}/unicode`,
      { service: 'PMC-BioC', timeoutMs: 4500, retries: 0 },
    );
    const doc = Array.isArray(raw) ? raw[0]?.documents?.[0] : raw?.documents?.[0];
    const passages = doc?.passages ?? [];
    if (!passages.length) return null;

    const skipTypes = new Set(['REF', 'AUTH_CONT', 'COMP_INT', 'ACK_FUND', 'TITLE', 'ABSTRACT']);
    const sections: PaperSection[] = [];
    let currentHeading = 'Introduction';
    let currentBuf: string[] = [];

    const flush = () => {
      if (currentBuf.length) {
        sections.push({ heading: currentHeading, text: currentBuf.join('\n\n') });
        currentBuf = [];
      }
    };

    for (const p of passages) {
      const st = (p.infons?.section_type ?? '').toUpperCase();
      const pt = (p.infons?.type ?? '').toLowerCase();
      const text = cleanText(p.text ?? '');
      if (!text || skipTypes.has(st)) continue;
      if (pt.startsWith('title')) {
        flush();
        currentHeading = text;
      } else if (pt === 'paragraph' || pt === 'table_caption' || pt === 'fig_caption') {
        if (currentBuf.length === 0 && st && currentHeading === 'Introduction' && st !== 'INTRO') {
          currentHeading = st[0] + st.slice(1).toLowerCase();
        }
        currentBuf.push(text);
      }
    }
    flush();

    return finalizeSections(sections, 'pmc-bioc', 'PubMed Central', { pdfUrl: opts.pdfUrl });
  } catch {
    return null;
  }
}

/** Extracts clean structured sections from a raw PDF buffer using `unpdf`. */
export async function extractPdfBuffer(
  buf: Uint8Array,
  source: FullTextSourceKind = 'oa-pdf',
  sourceLabel = 'Open-Access PDF',
  pdfUrl?: string | null,
): Promise<FullPaperText | null> {
  if (buf.byteLength < 100 || buf.byteLength > MAX_PDF_BYTES) return null;
  if (buf[0] !== 0x25 || buf[1] !== 0x50 || buf[2] !== 0x44 || buf[3] !== 0x46) return null;

  const pdf = await getDocumentProxy(buf);
  const { totalPages, text } = await extractText(pdf, { mergePages: true });
  const raw = Array.isArray(text) ? text.join('\n\n') : String(text ?? '');
  if (raw.trim().length < 400) return null;
  const sections = parseTextIntoSections(raw);
  return finalizeSections(sections, source, sourceLabel, { pageCount: totalPages, pdfUrl });
}

/** Tier 3: Legal Open-Access PDF download + `unpdf` extraction. */
async function tryOpenAccessPdf(pdfUrl: string): Promise<FullPaperText | null> {
  if (!/^https?:\/\//i.test(pdfUrl)) return null;
  try {
    const res = await fetch(pdfUrl, {
      headers: {
        'User-Agent': userAgent,
        Accept: 'application/pdf,*/*;q=0.8',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') ?? '').toLowerCase();
    const len = Number(res.headers.get('content-length') ?? 0);
    if (len > MAX_PDF_BYTES) return null;
    if (ct && !ct.includes('pdf') && !ct.includes('octet-stream')) return null;

    const ab = await res.arrayBuffer();
    if (ab.byteLength > MAX_PDF_BYTES) return null;
    return await extractPdfBuffer(new Uint8Array(ab), 'oa-pdf', 'Open-Access PDF', pdfUrl);
  } catch {
    return null;
  }
}

/**
 * Fetches structured open-access full text from legal sources:
 * 1) User-supplied text (if attached for a paywalled paper)
 * 2) arXiv HTML (direct ID, DOI, URL, or exact title match)
 * 3) NCBI PubMed Central Open Access BioC JSON
 * 4) Direct Open-Access PDF (`pdfUrl`, arXiv PDF, or Unpaywall OA PDF) via `unpdf`
 *
 * Only successful (`available: true`) results are cached so transient failures or partial metadata
 * never poison subsequent lookups.
 */
export async function fetchFullPaper(opts: FullTextLookupOpts): Promise<FullPaperText> {
  const custom = opts.customFullText?.trim();
  if (custom && custom.length >= 200) {
    const parsed = finalizeSections(parseTextIntoSections(custom), 'user', 'Uploaded full text');
    if (parsed) return parsed;
  }

  let arxivId = extractArxivId(opts);
  const pmid = extractPmid(opts);
  const keyBase = opts.paperId || arxivId || opts.doi || opts.pdfUrl || opts.title || '';
  if (!keyBase) {
    return {
      available: false,
      source: 'none',
      sourceLabel: 'Abstract only',
      charCount: 0,
      sections: [],
      fullText: '',
      pdfUrl: opts.pdfUrl ?? null,
    };
  }

  const cacheKey = `fullpaper:v3:${crypto.createHash('md5').update(keyBase).digest('hex').slice(0, 16)}`;
  const hit = cacheGet<FullPaperText>(cacheKey);
  if (hit?.available) return hit;

  const storeAndReturn = (res: FullPaperText) => {
    cacheSet(cacheKey, res, 60 * 60 * 2);
    return res;
  };

  // Tier 1: arXiv HTML (fastest & cleanest sections)
  if (arxivId) {
    const fromHtml = await tryArxivHtml(arxivId);
    if (fromHtml) return storeAndReturn(fromHtml);
  }

  // Tier 2: PubMed Central BioC JSON (biomedical / PLOS / PMC open access)
  if (pmid || opts.doi) {
    const fromPmc = await tryPmcBioC(opts);
    if (fromPmc) return storeAndReturn(fromPmc);
  }

  // Tier 3: Open-Access PDF (explicit pdfUrl -> arXiv PDF -> Unpaywall OA PDF)
  const pdfCandidates: string[] = [];
  if (opts.pdfUrl) pdfCandidates.push(opts.pdfUrl);
  if (arxivId) {
    const arxivPdf = `https://arxiv.org/pdf/${arxivId}.pdf`;
    if (!pdfCandidates.includes(arxivPdf)) pdfCandidates.push(arxivPdf);
  }
  if (pdfCandidates.length === 0 && opts.doi) {
    const oa = await lookupUnpaywall(opts.doi).catch(() => null);
    if (oa?.pdfUrl) pdfCandidates.push(oa.pdfUrl);
  }

  for (const candidate of pdfCandidates.slice(0, 2)) {
    const fromPdf = await tryOpenAccessPdf(candidate);
    if (fromPdf) return storeAndReturn(fromPdf);
  }

  // Tier 4: Title-based exact arXiv lookup (catches IEEE/NeurIPS/ICML/OpenAlex works that have an arXiv preprint)
  if (!arxivId && opts.title) {
    arxivId = await resolveArxivIdByTitle(opts.title);
    if (arxivId) {
      const fromHtml = await tryArxivHtml(arxivId);
      if (fromHtml) return storeAndReturn(fromHtml);
      const fromPdf = await tryOpenAccessPdf(`https://arxiv.org/pdf/${arxivId}.pdf`);
      if (fromPdf) return storeAndReturn(fromPdf);
    }
  }

  return {
    available: false,
    source: 'none',
    sourceLabel: 'Abstract only',
    charCount: 0,
    sections: [],
    fullText: '',
    pdfUrl: pdfCandidates[0] ?? opts.pdfUrl ?? null,
  };
}

function sectionPrefix(heading: string): string | null {
  const m = heading.match(/^(\d+|[A-Z])(?:\.\d+)*\b/);
  return m ? m[1]! : null;
}

/**
 * Builds a high-signal full-paper context prioritizing Datasets, Experiments (including nested
 * subsections like 4.1, 4.2, 4.3 and Appendix A.1–A.4), Methods, Results, Limitations, and any
 * terms matching `queryHint` (e.g. a user's chat question).
 */
export function buildFocusedPaperContext(
  paper: FullPaperText,
  maxChars = 18_000,
  queryHint?: string,
): string {
  if (!paper.available || !paper.sections.length) return '';

  // If the whole paper fits inside maxChars, include every section cleanly in reading order!
  if (paper.fullText.length <= maxChars) {
    return paper.sections.map((s) => `### ${s.heading}\n${s.text}`).join('\n\n');
  }

  // Track parent chapters (e.g. "4 Experiments" or "Appendix A Details") so subsections inherit priority.
  const expParents = new Set<string>();
  const dataParents = new Set<string>();
  for (const s of paper.sections) {
    const pref = sectionPrefix(s.heading);
    if (!pref) continue;
    if (DATASET_HEADING_RE.test(s.heading)) dataParents.add(pref);
    if (EXPERIMENT_HEADING_RE.test(s.heading)) expParents.add(pref);
  }

  const queryWords = (queryHint ?? '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(
      (w) =>
        w.length >= 4 &&
        ![
          'what',
          'this',
          'that',
          'with',
          'from',
          'about',
          'paper',
          'tell',
          'describe',
          'fully',
          'read',
          'only',
        ].includes(w),
    );

  const scored = paper.sections.map((s, idx) => {
    const pref = sectionPrefix(s.heading);
    let score = 0;

    if (DATASET_HEADING_RE.test(s.heading)) score += 60;
    else if (pref && dataParents.has(pref)) score += 45;

    if (EXPERIMENT_HEADING_RE.test(s.heading)) score += 42;
    else if (pref && expParents.has(pref)) score += 38;

    if (METHOD_HEADING_RE.test(s.heading)) score += 26;

    // Content-based dataset & numeric density score (finds datasets inside "4.1 Unconditional video modeling", etc.)
    const signalHits = s.text.match(DATASET_SIGNAL_RE)?.length ?? 0;
    score += Math.min(35, signalHits * 4);

    // Boost sections directly matching the user's question (e.g., "dataset", "size", "hyperparameters")
    if (queryWords.length > 0) {
      const hay = `${s.heading} ${s.text}`.toLowerCase();
      for (const w of queryWords) {
        if (hay.includes(w)) score += 18;
      }
    }

    return { section: s, idx, score };
  });

  // Sort by highest relevance score first, pick sections within budget, then preserve original paper order.
  const byScore = [...scored].sort((a, b) => b.score - a.score || a.idx - b.idx);
  const perSectionCap = Math.max(1100, Math.min(3600, Math.floor(maxChars * 0.24)));

  const chosen: { idx: number; heading: string; text: string }[] = [];
  let used = 0;
  for (const item of byScore) {
    const remaining = maxChars - used;
    if (remaining < 180) break;
    const cap = item.score >= 50 ? Math.floor(perSectionCap * 1.4) : perSectionCap;
    const take = Math.min(remaining, cap);
    const body =
      item.section.text.length > take ? `${item.section.text.slice(0, take)}…` : item.section.text;
    chosen.push({ idx: item.idx, heading: item.section.heading, text: body });
    used += body.length + item.section.heading.length + 10;
  }

  return chosen
    .sort((a, b) => a.idx - b.idx)
    .map((c) => `### ${c.heading}\n${c.text}`)
    .join('\n\n');
}

/** Convenience wrapper returning focused full-text excerpt (used by Ask This Paper chat). */
export async function fetchOpenAccessFullText(
  opts: FullTextLookupOpts,
  maxChars = 32_000,
  queryHint?: string,
): Promise<{ text: string; sourceLabel: string } | null> {
  const full = await fetchFullPaper(opts);
  if (!full.available) return null;
  const focused = buildFocusedPaperContext(full, maxChars, queryHint);
  return focused ? { text: focused, sourceLabel: full.sourceLabel } : null;
}
