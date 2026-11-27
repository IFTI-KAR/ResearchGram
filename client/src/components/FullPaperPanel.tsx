import { useQuery } from '@tanstack/react-query';
import {
  BookOpenText,
  CheckCircle2,
  ClipboardPaste,
  Database,
  ExternalLink,
  FileText,
  Loader2,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { extractPdfFile, fetchFullPaperText } from '../lib/api';
import { toast } from '../store/ui';
import type { FullPaperText, Paper } from '../types/paper';

const HIGHLIGHT_SECTION_RE =
  /\b(dataset|datasets|data|benchmark|corpus|participants?|cohort|method|methods|methodology|experiment|evaluation|result|results|limitation)\b/i;

export function FullPaperPanel({
  paper,
  customFullPaper,
  onCustomFullPaper,
}: {
  paper: Paper;
  customFullPaper: FullPaperText | null;
  onCustomFullPaper: (full: FullPaperText | null) => void;
}) {
  const [filter, setFilter] = useState('');
  const [uploading, setUploading] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const q = useQuery({
    queryKey: ['fulltext', paper.id],
    queryFn: ({ signal }) => fetchFullPaperText(paper.id, signal),
    staleTime: 30 * 60_000,
    retry: 0,
    enabled: !customFullPaper,
  });

  const activeFull = customFullPaper ?? q.data ?? null;
  const freePdf = paper.pdfUrl || paper.oaUrl || activeFull?.pdfUrl;

  const filteredSections = useMemo(() => {
    const sections = activeFull?.sections ?? [];
    const term = filter.trim().toLowerCase();
    if (!term) return sections;
    return sections.filter(
      (s) => s.heading.toLowerCase().includes(term) || s.text.toLowerCase().includes(term),
    );
  }, [activeFull, filter]);

  const onFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      const parsed = await extractPdfFile(file);
      onCustomFullPaper(parsed);
      toast(`Loaded ${parsed.sections.length} sections from PDF`);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not read PDF');
    } finally {
      setUploading(false);
    }
  };

  const applyPaste = () => {
    const clean = pasteText.trim();
    if (clean.length < 200) {
      toast('Paste at least a few paragraphs of the paper');
      return;
    }
    onCustomFullPaper({
      available: true,
      source: 'user',
      sourceLabel: 'Pasted full text',
      charCount: clean.length,
      sections: [{ heading: 'Pasted Full Paper Text', text: clean }],
      fullText: clean,
    });
    setPasteOpen(false);
    setPasteText('');
    toast('Full text attached for AI Simplify, Ask Paper & Study');
  };

  const scrollToSection = (idx: number) => {
    document
      .getElementById(`fp-sec-${idx}`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (!customFullPaper && q.isPending) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 py-10 text-center text-xs text-muted">
        <Loader2 className="size-5 animate-spin text-accent" />
        <p className="font-semibold text-fg">Fetching open-access full paper…</p>
        <p>Checking arXiv HTML, PubMed Central, and Open-Access PDF sources</p>
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      <input
        ref={fileRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={(e) => void onFilePick(e)}
        className="hidden"
      />

      {activeFull?.available ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="size-4 shrink-0 text-emerald-500" aria-hidden="true" />
              <span>
                <b className="text-fg">Full paper loaded</b> · {activeFull.sourceLabel}
                {activeFull.pageCount ? ` · ${activeFull.pageCount} pages` : ''} ·{' '}
                {activeFull.sections.length} sections
              </span>
            </div>
            <div className="flex items-center gap-2">
              {customFullPaper && (
                <button
                  type="button"
                  onClick={() => onCustomFullPaper(null)}
                  className="inline-flex items-center gap-1 font-semibold text-muted hover:text-fg"
                >
                  <X className="size-3.5" /> Remove
                </button>
              )}
              {freePdf && (
                <a
                  href={freePdf}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1 font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  Open PDF <ExternalLink className="size-3" />
                </a>
              )}
            </div>
          </div>

          <p className="text-[11px] text-muted">
            AI Simplify, Ask Paper, and Study automatically read these full-paper sections (with
            priority on <b>Datasets, Methods, Results &amp; Limitations</b>).
          </p>

          {/* Quick Jump Pills (Datasets / Methods / Results highlighted) */}
          {activeFull.sections.length > 1 && (
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
              {activeFull.sections.map((s, idx) => {
                const keySec = HIGHLIGHT_SECTION_RE.test(s.heading);
                return (
                  <button
                    key={`${s.heading}-${idx}`}
                    type="button"
                    onClick={() => scrollToSection(idx)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      keySec
                        ? 'border-accent/50 bg-accent/10 text-accent hover:bg-accent/20'
                        : 'border-line bg-surface text-muted hover:bg-hover hover:text-fg'
                    }`}
                  >
                    {keySec && <Database className="size-3" aria-hidden="true" />}
                    {s.heading.slice(0, 32)}
                    {s.heading.length > 32 ? '…' : ''}
                  </button>
                );
              })}
            </div>
          )}

          {/* Filter within full text */}
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Search inside full paper (e.g. dataset, benchmark, sample size)…"
              aria-label="Search inside full paper"
              className="w-full rounded-lg border border-line bg-surface py-1.5 pl-8 pr-3 text-base outline-none focus:border-accent md:text-xs"
            />
          </div>

          {/* Readable Full Paper Sections */}
          <div className="max-h-[54dvh] space-y-4 overflow-y-auto rounded-xl border border-line bg-surface p-4 lg:max-h-[460px]">
            {filteredSections.length === 0 ? (
              <p className="text-center text-xs text-muted">No sections match “{filter}”.</p>
            ) : (
              filteredSections.map((s, idx) => (
                <section key={`${s.heading}-${idx}`} id={`fp-sec-${idx}`} className="space-y-1.5">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-accent">
                    <BookOpenText className="size-3.5 shrink-0" aria-hidden="true" />
                    {s.heading}
                  </h3>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-fg/95">{s.text}</p>
                </section>
              ))
            )}
          </div>
        </>
      ) : (
        <div className="space-y-3 rounded-xl border border-dashed border-line bg-surface p-4 text-xs">
          <div className="flex items-start gap-2.5">
            <FileText className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold text-fg">No open-access full text found automatically</p>
              <p className="leading-relaxed text-muted">
                This paper appears to be behind a publisher paywall or not yet indexed in arXiv /
                PubMed Central / Unpaywall. If you have legal access to the PDF, upload it or paste
                the text below so <b>AI Simplify</b>, <b>Ask Paper</b>, and <b>Study</b> can read
                its exact datasets and methods (never stored on our server).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-bg hover:opacity-90 disabled:opacity-50"
            >
              {uploading ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Upload className="size-3.5" />
              )}
              {uploading ? 'Extracting PDF…' : 'Upload local PDF (max 4 MB)'}
            </button>
            <button
              type="button"
              onClick={() => setPasteOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-hover px-3 py-2 text-xs font-semibold hover:bg-line"
            >
              <ClipboardPaste className="size-3.5" /> Paste paper text
            </button>
            {paper.doi && (
              <a
                href={`https://doi.org/${paper.doi}`}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
              >
                Open publisher page <ExternalLink className="size-3" />
              </a>
            )}
          </div>

          {uploadError && <p className="text-like">{uploadError}</p>}

          {pasteOpen && (
            <div className="space-y-2 pt-1">
              <textarea
                rows={5}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder="Paste the paper's Methodology, Datasets, Experiments, and Results text here…"
                className="w-full rounded-lg border border-line bg-bg p-2.5 text-base outline-none focus:border-accent md:text-xs"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={applyPaste}
                  className="rounded-lg bg-fg px-3 py-1.5 text-xs font-semibold text-bg hover:opacity-90"
                >
                  Use pasted text
                </button>
                <button
                  type="button"
                  onClick={() => setPasteOpen(false)}
                  className="px-2 py-1.5 text-xs text-muted hover:text-fg"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
