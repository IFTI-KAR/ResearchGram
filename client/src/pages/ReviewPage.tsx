import {
  Bookmark,
  Check,
  CheckCircle2,
  CheckSquare,
  Compass,
  Copy,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Loader2,
  Plus,
  Quote,
  Search,
  Sparkles,
  Square,
  Table2,
  Upload,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BulkCitationModal } from '../components/CitationModal';
import { PageContainer } from '../components/Layout';
import { useDocumentMeta } from '../hooks/useMisc';
import { extractPdfFile, fetchFeed, requestLiteratureReview } from '../lib/api';
import { downloadFile, TEXT_CITATION_STYLES, type TextCitationStyle } from '../lib/citation';
import {
  reviewToCsv,
  reviewToDocxBlob,
  reviewToLatex,
  reviewToMarkdown,
} from '../lib/reviewExport';
import { copyText } from '../lib/share';
import { SOURCE_LIST } from '../lib/sources';
import { useLibrary } from '../store/library';
import { toast } from '../store/ui';
import type { Paper, ReviewResult, Source } from '../types/paper';

const FOCUS_PRESETS = [
  'Compare methods, accuracy, and benchmarks',
  'Datasets, evaluation setups, and limitations',
  'Real-world clinical or deployment impact',
  'Chronological evolution and key breakthroughs',
];

export default function ReviewPage() {
  useDocumentMeta({
    title: 'AI Literature Review Builder & Comparison Matrix',
    description:
      'Search live papers or pick saved papers (2–20) to synthesize a structured comparison table, draft Related Work, and open research gaps. Export to Word, LaTeX, Markdown, CSV, and BibTeX.',
    canonicalPath: '/review',
  });
  const saved = useLibrary((s) => s.saved);
  const toggleSave = useLibrary((s) => s.toggleSave);
  const collections = useLibrary((s) => s.collections);
  const savedList = useMemo(() => Object.values(saved).sort((a, b) => b.at - a.at), [saved]);

  // Extra papers added directly via inline live search (works even with 0 saved papers)
  const [addedPapers, setAddedPapers] = useState<Record<string, Paper>>({});
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    savedList.slice(0, Math.min(8, savedList.length)).map((e) => e.paper.id),
  );

  // Inline live search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchSource, setSearchSource] = useState<Source | ''>('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<Paper[]>([]);
  const [hasSearched, setHasSearched] = useState(false);

  // Synthesis & export state
  const [focus, setFocus] = useState('');
  const [citeStyle, setCiteStyle] = useState<TextCitationStyle>('apa');
  const [loading, setLoading] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [citeOpen, setCiteOpen] = useState(false);
  const [review, setReview] = useState<ReviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [customFullTexts, setCustomFullTexts] = useState<Record<string, string>>({});
  const [uploadingForId, setUploadingForId] = useState<string | null>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const pendingPdfPaperId = useRef<string | null>(null);

  const paperLookup = useMemo(() => {
    const map: Record<string, Paper> = { ...addedPapers };
    for (const entry of savedList) map[entry.paper.id] = entry.paper;
    return map;
  }, [addedPapers, savedList]);

  const poolList = useMemo(() => {
    const seen = new Set<string>();
    const list: { paper: Paper; isSaved: boolean }[] = [];
    for (const paper of Object.values(addedPapers)) {
      if (seen.has(paper.id)) continue;
      seen.add(paper.id);
      list.push({ paper, isSaved: Boolean(saved[paper.id]) });
    }
    for (const entry of savedList) {
      if (seen.has(entry.paper.id)) continue;
      seen.add(entry.paper.id);
      list.push({ paper: entry.paper, isSaved: true });
    }
    return list;
  }, [addedPapers, saved, savedList]);

  const selectedPapers: Paper[] = useMemo(
    () => selectedIds.map((id) => paperLookup[id]).filter((p): p is Paper => Boolean(p)),
    [selectedIds, paperLookup],
  );

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 20 ? [...prev, id] : prev,
    );
  };

  const addSearchPaper = (paper: Paper) => {
    if (selectedIds.includes(paper.id)) {
      setSelectedIds((prev) => prev.filter((x) => x !== paper.id));
      return;
    }
    if (selectedIds.length >= 20) {
      toast('Maximum 20 papers per review');
      return;
    }
    setAddedPapers((prev) => ({ ...prev, [paper.id]: paper }));
    setSelectedIds((prev) => (prev.includes(paper.id) ? prev : [...prev, paper.id]));
  };

  const selectCollection = (collectionId: string) => {
    const ids = savedList
      .filter((e) => collectionId === 'all' || e.collections.includes(collectionId))
      .map((e) => e.paper.id)
      .slice(0, 20);
    setSelectedIds(ids);
  };

  const runSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    setSearchError(null);
    setHasSearched(true);
    try {
      const res = await fetchFeed({
        topics: [],
        sort: 'relevance',
        q,
        source: searchSource || undefined,
        limit: 8,
      });
      setSearchResults(res.papers);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Search failed');
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const pickPdfForPaper = (paperId: string) => {
    pendingPdfPaperId.current = paperId;
    pdfInputRef.current?.click();
  };

  const onPdfChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = pendingPdfPaperId.current;
    e.target.value = '';
    if (!file || !targetId) return;
    setUploadingForId(targetId);
    try {
      const parsed = await extractPdfFile(file);
      setCustomFullTexts((prev) => ({ ...prev, [targetId]: parsed.fullText }));
      toast(`Attached PDF full text (${parsed.sections.length} sections)`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not extract PDF');
    } finally {
      setUploadingForId(null);
      pendingPdfPaperId.current = null;
    }
  };

  const run = async () => {
    if (selectedPapers.length < 2) {
      toast('Select at least 2 papers');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setReview(await requestLiteratureReview(selectedPapers, focus, customFullTexts));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to build literature review');
    } finally {
      setLoading(false);
    }
  };

  const exportMarkdown = () => {
    if (!review) return;
    downloadFile(
      reviewToMarkdown(review, selectedPapers, citeStyle),
      'researchgram-literature-review.md',
      'text/markdown;charset=utf-8',
    );
    toast('Downloaded Markdown review');
  };

  const exportLatex = () => {
    if (!review) return;
    downloadFile(
      reviewToLatex(review, selectedPapers, citeStyle),
      'researchgram-literature-review.tex',
      'application/x-tex;charset=utf-8',
    );
    toast('Downloaded LaTeX (.tex) review');
  };

  const exportCsv = () => {
    if (!review) return;
    downloadFile(
      reviewToCsv(review),
      'researchgram-comparison-matrix.csv',
      'text/csv;charset=utf-8',
    );
    toast('Downloaded CSV matrix');
  };

  const exportDocx = async () => {
    if (!review) return;
    setExportingDocx(true);
    try {
      const blob = await reviewToDocxBlob(review, selectedPapers, citeStyle);
      downloadFile(
        blob,
        'researchgram-literature-review.docx',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      );
      toast('Downloaded Word (.docx) review');
    } catch {
      toast('Could not generate .docx file');
    } finally {
      setExportingDocx(false);
    }
  };

  const groupedSources = useMemo(
    () => ({
      publishers: SOURCE_LIST.filter((s) => s.group === 'publishers'),
      preprints: SOURCE_LIST.filter((s) => s.group === 'preprints'),
      indexes: SOURCE_LIST.filter((s) => s.group === 'indexes'),
      databases: SOURCE_LIST.filter((s) => s.group === 'databases'),
    }),
    [],
  );

  return (
    <PageContainer>
      <div className="space-y-5 px-3 py-3 pb-10 md:px-0 md:pt-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-bold">
              <FileSpreadsheet className="size-5 text-accent" aria-hidden="true" />
              Literature Review Builder
            </h1>
            <p className="text-sm text-muted">
              Select 2–20 live or saved papers to synthesize a comparison matrix, Related Work
              draft, and research gaps. Automatically reads legal open-access full text (arXiv,
              PubMed Central &amp; OA PDFs) to extract exact datasets &amp; methods — or attach your
              own PDF for paywalled papers.
            </p>
          </div>
          <Link to="/saved" className="text-sm font-semibold text-accent hover:underline">
            Saved library ({savedList.length})
          </Link>
        </div>

        {/* Live Paper Search & Add */}
        <section className="space-y-3 rounded-xl border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-bold">
              <Search className="size-4 text-accent" aria-hidden="true" />
              Search &amp; Add Live Papers
            </h2>
            <span className="text-xs text-muted">
              IEEE, arXiv, PubMed, Nature, OpenAlex &amp; 32 more
            </span>
          </div>

          <form onSubmit={(e) => void runSearch(e)} className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search papers to compare (e.g. retrieval augmented generation)…"
                aria-label="Search live papers to add to literature review"
                className="w-full rounded-lg border border-line bg-bg py-2 pl-9 pr-3 text-base outline-none focus:border-accent md:text-sm"
              />
            </div>
            <select
              aria-label="Filter search source"
              value={searchSource}
              onChange={(e) => setSearchSource(e.target.value as Source | '')}
              className="rounded-lg border border-line bg-bg px-3 py-2 text-base font-medium outline-none focus:border-accent sm:w-44 md:text-sm"
            >
              <option value="">All sources (Fast)</option>
              <optgroup label="Publishers & Libraries">
                {groupedSources.publishers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Preprint Servers">
                {groupedSources.preprints.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Indexes & Archives">
                {groupedSources.indexes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Domain Databases">
                {groupedSources.databases.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </optgroup>
            </select>
            <button
              type="submit"
              disabled={searching || !searchQuery.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-fg px-4 py-2 text-sm font-semibold text-bg hover:opacity-90 disabled:opacity-40"
            >
              {searching ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Search className="size-4" />
              )}
              Search
            </button>
          </form>

          {searchError && <p className="text-xs text-like">{searchError}</p>}

          {hasSearched && !searching && searchResults.length === 0 && !searchError && (
            <p className="text-xs text-muted">
              No papers found for “{searchQuery}”. Try broader keywords or switch to All sources.
            </p>
          )}

          {searchResults.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>
                  Tap + Add to include papers in your review ({searchResults.length} found)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSearchResults([]);
                    setHasSearched(false);
                  }}
                  className="inline-flex items-center gap-1 hover:text-fg"
                >
                  <X className="size-3.5" /> Hide
                </button>
              </div>
              <ul className="max-h-60 divide-y divide-line overflow-y-auto rounded-lg border border-line bg-bg">
                {searchResults.map((paper) => {
                  const picked = selectedIds.includes(paper.id);
                  const isSaved = Boolean(saved[paper.id]);
                  return (
                    <li
                      key={paper.id}
                      className="flex items-center gap-2.5 px-3 py-2 text-xs hover:bg-hover/60"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-1 font-semibold">{paper.title}</p>
                        <p className="truncate text-muted">
                          {paper.authors[0] ?? 'Unknown'} · {paper.journal} · {paper.year ?? 'n.d.'}
                          {paper.citations > 0 ? ` · ${paper.citations.toLocaleString()} cit.` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleSave(paper)}
                        aria-label={isSaved ? 'Remove bookmark' : 'Bookmark paper'}
                        title={isSaved ? 'Saved' : 'Save to library'}
                        className={`shrink-0 rounded-lg p-1.5 hover:bg-hover ${isSaved ? 'text-accent' : 'text-muted'}`}
                      >
                        <Bookmark className={`size-3.5 ${isSaved ? 'fill-current' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => addSearchPaper(paper)}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold transition-colors ${
                          picked ? 'bg-accent/15 text-accent' : 'bg-hover text-fg hover:bg-line'
                        }`}
                      >
                        {picked ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}
                        {picked ? 'Added' : 'Add'}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>

        {/* Paper Pool + Focus Prompt + Generate */}
        <section className="space-y-3 rounded-xl border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-muted">Selected papers:</span>
              {savedList.length > 0 && (
                <button
                  type="button"
                  onClick={() => selectCollection('all')}
                  className="rounded-full bg-hover px-2.5 py-1 text-xs font-semibold hover:bg-line"
                >
                  All saved ({Math.min(20, savedList.length)})
                </button>
              )}
              {collections.map((c) => (
                <button
                  type="button"
                  key={c.id}
                  onClick={() => selectCollection(c.id)}
                  className="rounded-full bg-hover px-2.5 py-1 text-xs font-semibold hover:bg-line"
                >
                  {c.name}
                </button>
              ))}
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="px-2 text-xs font-semibold text-muted hover:text-fg"
                >
                  Clear
                </button>
              )}
            </div>
            <span className="text-xs font-semibold tabular-nums text-muted">
              {selectedPapers.length} / 20 selected
            </span>
          </div>

          {poolList.length === 0 ? (
            <div className="rounded-lg border border-dashed border-line bg-bg p-5 text-center text-xs text-muted">
              Search for live papers above (or{' '}
              <Link to="/" className="font-semibold text-accent hover:underline">
                bookmark papers from your feed
              </Link>
              ) and select at least 2 to synthesize a comparison table and Related Work section.
            </div>
          ) : (
            <ul className="max-h-60 divide-y divide-line overflow-y-auto rounded-lg border border-line bg-bg">
              {poolList.map(({ paper, isSaved }) => {
                const checked = selectedIds.includes(paper.id);
                const hasCustomPdf = Boolean(customFullTexts[paper.id]);
                const isUploading = uploadingForId === paper.id;
                return (
                  <li key={paper.id} className="flex items-center gap-2 pr-2 hover:bg-hover">
                    <button
                      type="button"
                      onClick={() => toggleId(paper.id)}
                      aria-pressed={checked}
                      className="flex min-w-0 flex-1 items-start gap-2.5 px-3 py-2 text-left text-xs"
                    >
                      {checked ? (
                        <CheckSquare className="mt-0.5 size-4 shrink-0 text-accent" />
                      ) : (
                        <Square className="mt-0.5 size-4 shrink-0 text-muted" />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="line-clamp-1 font-semibold">{paper.title}</span>
                          {!isSaved && (
                            <span className="shrink-0 rounded bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                              Search
                            </span>
                          )}
                        </span>
                        <span className="text-muted">
                          {paper.authors[0] ?? 'Unknown'} · {paper.journal} · {paper.year ?? 'n.d.'}
                        </span>
                      </span>
                    </button>
                    {hasCustomPdf ? (
                      <button
                        type="button"
                        onClick={() =>
                          setCustomFullTexts((prev) => {
                            const next = { ...prev };
                            delete next[paper.id];
                            return next;
                          })
                        }
                        title="Remove attached PDF"
                        className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-1 text-[10px] font-semibold text-emerald-600 hover:bg-emerald-500/25 dark:text-emerald-400"
                      >
                        <CheckCircle2 className="size-3" /> PDF <X className="size-3" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isUploading}
                        onClick={() => pickPdfForPaper(paper.id)}
                        title="Optional: upload local PDF for paywalled paper (open-access papers auto-fetch full text)"
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-line bg-surface px-2 py-1 text-[10px] font-semibold text-muted hover:border-accent/50 hover:text-fg disabled:opacity-50"
                      >
                        {isUploading ? (
                          <Loader2 className="size-3 animate-spin" />
                        ) : (
                          <Upload className="size-3" />
                        )}
                        + PDF
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {/* Optional Research Focus / Question */}
          <div className="space-y-2 pt-1">
            <label htmlFor="review-focus" className="block text-xs font-semibold text-muted">
              Research focus or question (optional)
            </label>
            <input
              id="review-focus"
              type="text"
              maxLength={240}
              value={focus}
              onChange={(e) => setFocus(e.target.value)}
              placeholder="e.g. Compare efficiency, accuracy on medical benchmarks, and open limitations…"
              className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-base outline-none focus:border-accent md:text-sm"
            />
            <div className="flex flex-wrap gap-1.5">
              {FOCUS_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setFocus(preset)}
                  className="rounded-full border border-line bg-bg px-2.5 py-1 text-[11px] font-medium text-muted hover:border-accent/50 hover:text-fg"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => void run()}
              disabled={loading || selectedPapers.length < 2}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-bg hover:opacity-90 disabled:opacity-40"
            >
              {loading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Sparkles className="size-4" />
              )}
              {loading
                ? 'Reading full papers & synthesizing…'
                : `Generate Review (${selectedPapers.length} paper${selectedPapers.length === 1 ? '' : 's'})`}
            </button>
            {selectedPapers.length > 0 && (
              <button
                type="button"
                onClick={() => setCiteOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-hover px-3.5 py-2 text-xs font-semibold hover:bg-line"
              >
                <Quote className="size-3.5" /> Export Citations ({selectedPapers.length})
              </button>
            )}
            {error && <span className="text-xs text-like">{error}</span>}
          </div>
        </section>

        {/* Generated Literature Review */}
        {review && (
          <section className="space-y-5">
            {!review.available && review.message && (
              <div
                role="status"
                className="rounded-xl border border-dashed border-line bg-surface p-3.5 text-xs text-muted"
              >
                {review.message}
              </div>
            )}

            {/* Export & Citation Style Bar */}
            <div className="space-y-2.5 rounded-xl border border-line bg-surface p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold">Export Review &amp; References</span>
                <label className="flex items-center gap-2 text-xs text-muted">
                  Reference style:
                  <select
                    aria-label="Reference citation style"
                    value={citeStyle}
                    onChange={(e) => setCiteStyle(e.target.value as TextCitationStyle)}
                    className="rounded-lg border border-line bg-bg px-2.5 py-1 text-xs font-semibold text-fg outline-none focus:border-accent"
                  >
                    {TEXT_CITATION_STYLES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void exportDocx()}
                  disabled={exportingDocx}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-bg hover:opacity-90 disabled:opacity-50"
                >
                  {exportingDocx ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <FileText className="size-3.5" />
                  )}
                  Word (.docx)
                </button>
                <button
                  type="button"
                  onClick={exportMarkdown}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-fg px-3.5 py-2 text-xs font-semibold text-bg hover:opacity-90"
                >
                  <Download className="size-3.5" /> Markdown (.md)
                </button>
                <button
                  type="button"
                  onClick={exportLatex}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-hover px-3 py-2 text-xs font-semibold hover:bg-line"
                >
                  <FileCode2 className="size-3.5" /> LaTeX (.tex)
                </button>
                <button
                  type="button"
                  onClick={exportCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-hover px-3 py-2 text-xs font-semibold hover:bg-line"
                >
                  <Table2 className="size-3.5" /> Matrix (.csv)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void copyText(
                      reviewToMarkdown(review, selectedPapers, citeStyle),
                      'Markdown copied',
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-hover px-3 py-2 text-xs font-semibold hover:bg-line"
                >
                  <Copy className="size-3.5" /> Copy Markdown
                </button>
                <button
                  type="button"
                  onClick={() => setCiteOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-bg px-3 py-2 text-xs font-semibold hover:bg-hover"
                >
                  <Quote className="size-3.5" /> Citations (.bib / .ris / CSL)
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {typeof review.fullTextCount === 'number' && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold ${
                    review.fullTextCount > 0
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : 'bg-hover text-muted'
                  }`}
                >
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  Full paper analyzed for {review.fullTextCount}/{review.table.length} papers
                </span>
              )}
              {review.focus && (
                <span className="rounded-full border border-accent/30 bg-accent/5 px-3 py-1">
                  <b className="text-accent">Focus: </b>
                  {review.focus}
                </span>
              )}
            </div>

            {review.themes.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-muted">Key themes:</span>
                {review.themes.map((t) => (
                  <span
                    key={t}
                    className="rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-medium"
                  >
                    {t}
                  </span>
                ))}
              </div>
            )}

            {/* Mobile stacked comparison cards */}
            <div className="space-y-3 md:hidden">
              {review.table.map((row) => (
                <article
                  key={row.paperId}
                  className="space-y-2.5 rounded-xl border border-line bg-bg p-3.5 text-xs"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-bold text-fg">{row.citation}</p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          row.usedFullText
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-hover text-muted'
                        }`}
                      >
                        {row.usedFullText
                          ? `Full text (${row.fullTextSource ?? 'OA'})`
                          : 'Abstract only'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-muted">{row.title}</p>
                  </div>
                  <dl className="space-y-2 border-t border-line pt-2.5 leading-relaxed">
                    <div>
                      <dt className="font-semibold text-muted">Problem</dt>
                      <dd>{row.problem}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-muted">Method</dt>
                      <dd>{row.method}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-muted">Dataset / Sample</dt>
                      <dd>{row.dataset}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-muted">Results</dt>
                      <dd>{row.results}</dd>
                    </div>
                    <div>
                      <dt className="font-semibold text-muted">Limitations</dt>
                      <dd className="text-muted">{row.limitations}</dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>

            {/* Desktop comparison matrix table */}
            <div className="hidden overflow-x-auto rounded-xl border border-line md:block">
              <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-surface text-muted">
                    <th className="p-3 font-semibold">Paper</th>
                    <th className="p-3 font-semibold">Problem</th>
                    <th className="p-3 font-semibold">Method</th>
                    <th className="p-3 font-semibold">Dataset / Sample</th>
                    <th className="p-3 font-semibold">Results</th>
                    <th className="p-3 font-semibold">Limitations</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line bg-bg align-top">
                  {review.table.map((row) => (
                    <tr key={row.paperId} className="hover:bg-hover/50">
                      <td className="max-w-[200px] p-3">
                        <p className="font-bold">{row.citation}</p>
                        <p className="mt-0.5 text-muted">{row.title}</p>
                        <span
                          className={`mt-1 inline-block rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                            row.usedFullText
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : 'bg-hover text-muted'
                          }`}
                        >
                          {row.usedFullText
                            ? `Full text · ${row.fullTextSource ?? 'OA'}`
                            : 'Abstract only'}
                        </span>
                      </td>
                      <td className="p-3 leading-relaxed">{row.problem}</td>
                      <td className="p-3 leading-relaxed">{row.method}</td>
                      <td className="p-3 leading-relaxed">{row.dataset}</td>
                      <td className="p-3 leading-relaxed">{row.results}</td>
                      <td className="p-3 leading-relaxed text-muted">{row.limitations}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {review.relatedWork && (
              <div className="space-y-2 rounded-xl border border-line bg-surface p-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold">Draft Related Work</h2>
                  <button
                    type="button"
                    onClick={() => void copyText(review.relatedWork, 'Related work copied')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
                  >
                    <Copy className="size-3.5" /> Copy draft
                  </button>
                </div>
                <p className="whitespace-pre-line text-sm leading-relaxed">{review.relatedWork}</p>
              </div>
            )}

            {review.gaps && review.gaps.length > 0 && (
              <div className="space-y-2.5 rounded-xl border border-line bg-surface p-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-1.5 text-sm font-bold">
                    <Compass className="size-4 text-accent" aria-hidden="true" />
                    Open Research Gaps &amp; Future Directions
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(
                        review.gaps!.map((g) => `- ${g}`).join('\n'),
                        'Research gaps copied',
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
                  >
                    <Copy className="size-3.5" /> Copy gaps
                  </button>
                </div>
                <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
                  {review.gaps.map((g, i) => (
                    <li key={i}>{g}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}
      </div>

      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={(e) => void onPdfChosen(e)}
        className="hidden"
      />
      <BulkCitationModal
        papers={selectedPapers}
        title="Export Literature Review Citations"
        slug="researchgram-lit-review"
        open={citeOpen}
        onClose={() => setCiteOpen(false)}
      />
    </PageContainer>
  );
}
