import crypto from 'node:crypto';
import { extractText, getDocumentProxy } from 'unpdf';
import { cached } from '../cache/cache.js';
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
  doi?: string | null;
  pdfUrl?: string | null;
  url?: string | null;
  customFullText?: string | null;
}

const MAX_READER_CHARS = 75_000;
const MAX_PDF_BYTES = 8 * 1024 * 1024; // 8 MB safety cap for remote OA PDFs

const SKIP_HEADING_RE =
  /^(references|bibliography|acknowledg(?:e)?ments?|funding|conflict(?:s)? of interest|competing interests?|author contributions?|ethics statement|supplementary|appendix\s+[d-z]|data availability statement)\b/i;

const DATASET_HEADING_RE =
  /\b(dataset|datasets|data\s+collection|data\s+preprocessing|data\s+description|corpus|corpora|benchmark|benchmarks|participants?|cohort|study\s+population|patients?|sample\s+size|materials?\s+and\s+methods?|experimental\s+setup|evaluation\s+setup|implementation\s+details?)\b/i;

const METHOD_HEADING_RE =
  /\b(method|methods|methodology|approach|architecture|model|framework|algorithm|system\s+design|proposed|formulation|training|study\s+design)\b/i;

const RESULT_LIMIT_HEADING_RE =
  /\b(experiment|experiments|evaluation|result|results|ablation|analysis|discussion|limitation|limitations|threats?\s+to\s+validity|conclusion|conclusions|future\s+work)\b/i;

const DATASET_PARA_RE =
  /\b(dataset|datasets|benchmark|corpus|participants?|patients?|cohort|sample\s+size|training\s+set|test\s+set|validation\s+set|evaluated\s+on|we\s+evaluate\s+on|we\s+use\s+the|n\s*=\s*\d+)\b/i;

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

/** Splits raw paper text (from PDF or pasted text) into logical sections and stops before References. */
export function parseTextIntoSections(rawText: string): PaperSection[] {
  const normalized = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!normalized) return [];

  // Match common academic headings on their own line:
  // e.g. "1. Introduction", "3.2 Datasets and Preprocessing", "IV. EXPERIMENTS", "METHODS"
  const headingLineRe =
    /^(?:(?:\d+(?:\.\d+){0,2}|[IVX]{1,4})\.?\s+[A-Z][^\n]{2,72}|(?:Abstract|Introduction|Background|Related Work|Methodology|Methods|Materials and Methods|Datasets?|Data|Experiments?|Experimental Setup|Evaluation|Results|Discussion|Limitations|Conclusion|Conclusions|References|Bibliography|Acknowledgments?)\s*)$/i;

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
      const cleanHeading = line.replace(/^(\d+(?:\.\d+){0,2}|[IVX]{1,4})\.?\s+/, '').trim();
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
      timeoutMs: 4500,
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
      if (/^(references|bibliography)\b/i.test(heading)) break;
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
  // Verify %PDF- magic bytes so HTML paywall/redirect pages are cleanly rejected.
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
 * 2) arXiv HTML
 * 3) NCBI PubMed Central Open Access BioC JSON
 * 4) Direct Open-Access PDF (`pdfUrl`, arXiv PDF, or Unpaywall OA PDF) via `unpdf`
 */
export async function fetchFullPaper(opts: FullTextLookupOpts): Promise<FullPaperText> {
  const custom = opts.customFullText?.trim();
  if (custom && custom.length >= 200) {
    const parsed = finalizeSections(parseTextIntoSections(custom), 'user', 'Uploaded full text');
    if (parsed) return parsed;
  }

  const arxivId = extractArxivId(opts);
  const pmid = extractPmid(opts);
  const keyBase = opts.paperId || arxivId || opts.doi || opts.pdfUrl || '';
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

  const cacheKey = `fullpaper:v2:${crypto.createHash('md5').update(keyBase).digest('hex').slice(0, 16)}`;

  return cached<FullPaperText>(cacheKey, 60 * 60 * 2, async () => {
    // Tier 1: arXiv HTML (fastest & cleanest sections)
    if (arxivId) {
      const fromHtml = await tryArxivHtml(arxivId);
      if (fromHtml) return fromHtml;
    }

    // Tier 2: PubMed Central BioC JSON (biomedical / PLOS / PMC open access)
    if (pmid || opts.doi) {
      const fromPmc = await tryPmcBioC(opts);
      if (fromPmc) return fromPmc;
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
      if (fromPdf) return fromPdf;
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
  });
}

/**
 * Builds a high-signal full-paper context specifically prioritizing Datasets, Benchmarks,
 * Experimental Setup, Methodology, Results, and Limitations so LLM extraction never misses
 * dataset details buried deep inside a 15-page paper.
 */
export function buildFocusedPaperContext(paper: FullPaperText, maxChars = 12_000): string {
  if (!paper.available || !paper.sections.length) return '';

  const tierDataset: PaperSection[] = [];
  const tierMethod: PaperSection[] = [];
  const tierResults: PaperSection[] = [];
  const tierOther: PaperSection[] = [];

  for (const s of paper.sections) {
    if (DATASET_HEADING_RE.test(s.heading)) tierDataset.push(s);
    else if (METHOD_HEADING_RE.test(s.heading)) tierMethod.push(s);
    else if (RESULT_LIMIT_HEADING_RE.test(s.heading)) tierResults.push(s);
    else tierOther.push(s);
  }

  // Also mine dataset-rich paragraphs from non-dataset sections when no explicit Dataset heading exists.
  const minedDatasetSnippets: string[] = [];
  if (tierDataset.length === 0) {
    for (const s of [...tierMethod, ...tierResults, ...tierOther]) {
      const paras = s.text.split(/\n+|(?<=[.!?])\s+(?=[A-Z])/);
      for (const p of paras) {
        if (p.length >= 60 && DATASET_PARA_RE.test(p)) {
          minedDatasetSnippets.push(p.slice(0, 480));
          if (minedDatasetSnippets.length >= 5) break;
        }
      }
      if (minedDatasetSnippets.length >= 5) break;
    }
  }

  const out: string[] = [];
  let used = 0;
  const pushBlock = (heading: string, body: string, perSectionCap: number) => {
    const remaining = maxChars - used;
    if (remaining < 180) return;
    const take = Math.min(remaining, perSectionCap);
    const snippet = body.length > take ? `${body.slice(0, take)}…` : body;
    const block = `### ${heading}\n${snippet}`;
    out.push(block);
    used += block.length + 2;
  };

  if (minedDatasetSnippets.length > 0) {
    pushBlock(
      'Dataset & Evaluation Mentions (extracted from full text)',
      minedDatasetSnippets.join(' '),
      Math.min(2200, Math.floor(maxChars * 0.3)),
    );
  }

  const perSectionCap = Math.max(900, Math.floor(maxChars * 0.34));
  for (const s of tierDataset) pushBlock(s.heading, s.text, Math.floor(maxChars * 0.42));
  for (const s of tierMethod) pushBlock(s.heading, s.text, perSectionCap);
  for (const s of tierResults) pushBlock(s.heading, s.text, perSectionCap);
  for (const s of tierOther) pushBlock(s.heading, s.text, Math.floor(perSectionCap * 0.75));

  return out.join('\n\n');
}

/** Convenience wrapper returning focused full-text excerpt (used by Ask This Paper chat). */
export async function fetchOpenAccessFullText(
  opts: FullTextLookupOpts,
  maxChars = 14_000,
): Promise<{ text: string; sourceLabel: string } | null> {
  const full = await fetchFullPaper(opts);
  if (!full.available) return null;
  const focused = buildFocusedPaperContext(full, maxChars);
  return focused ? { text: focused, sourceLabel: full.sourceLabel } : null;
}
