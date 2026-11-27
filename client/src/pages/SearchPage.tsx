import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  Clock,
  Database,
  Loader2,
  RotateCcw,
  Search as SearchIcon,
  SlidersHorizontal,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Tabs } from '../components/FeedTabs';
import { PageContainer } from '../components/Layout';
import { PaperTile } from '../components/PaperTile';
import { GridSkeleton } from '../components/Skeletons';
import { EmptyState, ErrorState } from '../components/States';
import { useFeedQuery } from '../hooks/useFeedQuery';
import { useDebounce, useDocumentMeta, useSentinel } from '../hooks/useMisc';
import { fieldTheme, STORY_FIELDS } from '../lib/fields';
import { isValidSource, SOURCE_LIST, sourceLabel } from '../lib/sources';
import { useLibrary } from '../store/library';
import type { PubTypeFilter, SortMode, Source } from '../types/paper';

const CURRENT_YEAR = new Date().getFullYear();

const SORTS: { id: SortMode; label: string }[] = [
  { id: 'relevance', label: 'Top' },
  { id: 'latest', label: 'Latest' },
  { id: 'cited', label: 'Most cited' },
];

const QUICK_FIELDS = [
  'ai',
  'medicine',
  'physics',
  'biology',
  'climate',
  'neuroscience',
  'economics',
  'math',
] as const;

const YEAR_PRESETS: { label: string; from?: number; to?: number }[] = [
  { label: 'Any year' },
  { label: String(CURRENT_YEAR), from: CURRENT_YEAR, to: CURRENT_YEAR },
  { label: `Since ${CURRENT_YEAR - 1}`, from: CURRENT_YEAR - 1 },
  { label: `Since ${CURRENT_YEAR - 3}`, from: CURRENT_YEAR - 3 },
  { label: `Since ${CURRENT_YEAR - 5}`, from: CURRENT_YEAR - 5 },
  { label: '2015–2020', from: 2015, to: 2020 },
];

const CITATION_PRESETS = [0, 10, 50, 100, 500, 1000] as const;

const PUBLISHER_SOURCES = SOURCE_LIST.filter((s) => s.group === 'publishers');
const PREPRINT_SOURCES = SOURCE_LIST.filter((s) => s.group === 'preprints');
const INDEX_SOURCES = SOURCE_LIST.filter((s) => s.group === 'indexes');
const DATABASE_SOURCES = SOURCE_LIST.filter((s) => s.group === 'databases');

const POPULAR_QUERIES = [
  'LLM',
  'Diffusion models',
  'Retrieval augmented generation',
  'CRISPR',
  'Quantum computing',
  'Climate modeling',
];

const parseIntParam = (v: string | null) => {
  if (!v) return undefined;
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

const parseYearParam = (v: string | null) => {
  const n = parseIntParam(v);
  return n && n >= 1900 && n <= CURRENT_YEAR + 1 ? n : undefined;
};

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const urlQ = params.get('q') ?? '';
  const [text, setText] = useState(urlQ);
  const [submittedQ, setSubmittedQ] = useState<string | null>(null);
  const [syncedUrlQ, setSyncedUrlQ] = useState(urlQ);
  if (urlQ !== syncedUrlQ) {
    setSyncedUrlQ(urlQ);
    setText(urlQ);
    setSubmittedQ(null);
  }

  const [filtersOpen, setFiltersOpen] = useState(false);

  const sortRaw = params.get('sort');
  const sort: SortMode = SORTS.some((s) => s.id === sortRaw) ? (sortRaw as SortMode) : 'relevance';
  const fieldFilter = params.get('field') ?? '';
  const sourceRaw = params.get('source');
  const sourceFilter: 'all' | Source = isValidSource(sourceRaw) ? sourceRaw : 'all';

  useDocumentMeta({
    title: urlQ
      ? `“${urlQ}” — Research Paper Search`
      : sourceFilter !== 'all'
        ? `${sourceLabel(sourceFilter)} Research Papers`
        : 'Search 37 Research Sources & Academic Papers',
    description:
      'Search live research papers across IEEE Xplore, ACM, Nature, Springer, Elsevier, arXiv, PubMed, Semantic Scholar, Crossref, and OpenAlex with year, citation, author, journal, and Open Access filters.',
    canonicalPath: '/search',
  });
  const yearFrom = parseYearParam(params.get('yearFrom'));
  const yearTo = parseYearParam(params.get('yearTo'));
  const oaOnly = params.get('oa') === '1';
  const excludeRetracted = params.get('noRetracted') === '1';
  const rawType = params.get('type');
  const pubType: PubTypeFilter =
    rawType === 'peer-reviewed' || rawType === 'preprint' ? rawType : 'all';
  const minCitations = parseIntParam(params.get('minCitations'));
  const authorParam = params.get('author') ?? '';
  const journalParam = params.get('journal') ?? '';

  // Local controlled inputs inside the filter drawer (debounced into URL so partial typing never fires bogus queries)
  const yearFromStr = yearFrom ? String(yearFrom) : '';
  const yearToStr = yearTo ? String(yearTo) : '';
  const [yearFromDraft, setYearFromDraft] = useState(yearFromStr);
  const [yearToDraft, setYearToDraft] = useState(yearToStr);
  const [syncedYearFrom, setSyncedYearFrom] = useState(yearFromStr);
  const [syncedYearTo, setSyncedYearTo] = useState(yearToStr);
  if (yearFromStr !== syncedYearFrom) {
    setSyncedYearFrom(yearFromStr);
    setYearFromDraft(yearFromStr);
  }
  if (yearToStr !== syncedYearTo) {
    setSyncedYearTo(yearToStr);
    setYearToDraft(yearToStr);
  }
  const debouncedYearFromDraft = useDebounce(yearFromDraft.trim(), 300);
  const debouncedYearToDraft = useDebounce(yearToDraft.trim(), 300);

  const [authorDraft, setAuthorDraft] = useState(authorParam);
  const [journalDraft, setJournalDraft] = useState(journalParam);
  const [syncedAuthor, setSyncedAuthor] = useState(authorParam);
  const [syncedJournal, setSyncedJournal] = useState(journalParam);
  if (authorParam !== syncedAuthor) {
    setSyncedAuthor(authorParam);
    setAuthorDraft(authorParam);
  }
  if (journalParam !== syncedJournal) {
    setSyncedJournal(journalParam);
    setJournalDraft(journalParam);
  }
  const debouncedAuthor = useDebounce(authorDraft.trim(), 300);
  const debouncedJournal = useDebounce(journalDraft.trim(), 300);

  // Fast 200ms debounce for main query, bypassed immediately on Enter or chip tap
  const debounced = useDebounce(text.trim(), 200);
  const activeQuery = submittedQ !== null && submittedQ === text.trim() ? submittedQ : debounced;

  const activeFilterCount = [
    fieldFilter,
    yearFrom || yearTo,
    oaOnly,
    pubType !== 'all',
    minCitations,
    authorParam,
    journalParam,
    excludeRetracted,
    sourceFilter !== 'all',
  ].filter(Boolean).length;

  // Enable results when query >= 2 chars OR when user explicitly picks filters (e.g. Author/Journal/Year)
  const enabled = activeQuery.length >= 2 || activeFilterCount > 0;

  const inputRef = useRef<HTMLInputElement>(null);
  const recent = useLibrary((s) => s.recentSearches);
  const addSearch = useLibrary((s) => s.addSearch);
  const removeSearch = useLibrary((s) => s.removeSearch);
  const clearSearches = useLibrary((s) => s.clearSearches);

  const patchParams = (patch: Record<string, string | undefined>) => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(patch)) {
          if (v) next.set(k, v);
          else next.delete(k);
        }
        return next;
      },
      { replace: true },
    );
  };

  const applyImmediateQuery = (nextQ: string) => {
    const trimmed = nextQ.trim();
    setText(nextQ);
    setSubmittedQ(trimmed);
    setSyncedUrlQ(trimmed);
    patchParams({ q: trimmed });
  };

  const resetFilters = () => {
    setYearFromDraft('');
    setYearToDraft('');
    setSyncedYearFrom('');
    setSyncedYearTo('');
    setAuthorDraft('');
    setJournalDraft('');
    setSyncedAuthor('');
    setSyncedJournal('');
    patchParams({
      field: '',
      source: '',
      yearFrom: '',
      yearTo: '',
      oa: '',
      type: '',
      minCitations: '',
      author: '',
      journal: '',
      noRetracted: '',
    });
  };

  useEffect(() => {
    const parsed = parseYearParam(debouncedYearFromDraft);
    const nextFrom = debouncedYearFromDraft === '' ? '' : parsed ? String(parsed) : null;
    if (nextFrom === null) return;
    setParams(
      (prev) => {
        if ((prev.get('yearFrom') ?? '') === nextFrom) return prev;
        const next = new URLSearchParams(prev);
        if (nextFrom) next.set('yearFrom', nextFrom);
        else next.delete('yearFrom');
        return next;
      },
      { replace: true },
    );
  }, [debouncedYearFromDraft, setParams]);

  useEffect(() => {
    const parsed = parseYearParam(debouncedYearToDraft);
    const nextTo = debouncedYearToDraft === '' ? '' : parsed ? String(parsed) : null;
    if (nextTo === null) return;
    setParams(
      (prev) => {
        if ((prev.get('yearTo') ?? '') === nextTo) return prev;
        const next = new URLSearchParams(prev);
        if (nextTo) next.set('yearTo', nextTo);
        else next.delete('yearTo');
        return next;
      },
      { replace: true },
    );
  }, [debouncedYearToDraft, setParams]);

  useEffect(() => {
    setParams(
      (prev) => {
        if ((prev.get('q') ?? '') === activeQuery) return prev;
        const next = new URLSearchParams(prev);
        if (activeQuery) next.set('q', activeQuery);
        else next.delete('q');
        return next;
      },
      { replace: true },
    );
  }, [activeQuery, setParams]);

  useEffect(() => {
    setParams(
      (prev) => {
        if ((prev.get('author') ?? '') === debouncedAuthor) return prev;
        const next = new URLSearchParams(prev);
        if (debouncedAuthor) next.set('author', debouncedAuthor);
        else next.delete('author');
        return next;
      },
      { replace: true },
    );
  }, [debouncedAuthor, setParams]);

  useEffect(() => {
    setParams(
      (prev) => {
        if ((prev.get('journal') ?? '') === debouncedJournal) return prev;
        const next = new URLSearchParams(prev);
        if (debouncedJournal) next.set('journal', debouncedJournal);
        else next.delete('journal');
        return next;
      },
      { replace: true },
    );
  }, [debouncedJournal, setParams]);

  const q = useFeedQuery(
    {
      topics: fieldFilter ? [fieldFilter] : [],
      sort,
      q: activeQuery,
      source: sourceFilter,
      yearFrom,
      yearTo,
      oaOnly: oaOnly || undefined,
      pubType: pubType !== 'all' ? pubType : undefined,
      minCitations,
      author: debouncedAuthor || undefined,
      journal: debouncedJournal || undefined,
      excludeRetracted: excludeRetracted || undefined,
      limit: 21,
    },
    enabled,
    { keepPrevious: enabled },
  );

  const sentinel = useSentinel(
    () => q.hasNextPage && !q.isFetchingNextPage && void q.fetchNextPage(),
    !!q.hasNextPage && !q.isFetchNextPageError,
    q.papers.length,
  );

  useEffect(() => {
    if (activeQuery.length >= 2 && q.isSuccess && q.papers.length > 0) addSearch(activeQuery);
  }, [activeQuery, q.isSuccess, q.papers.length, addSearch]);

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  const updating = enabled && q.isFetching && !q.isFetchingNextPage && q.papers.length > 0;

  const activeChips: { label: string; clear: () => void }[] = [];
  if (yearFrom || yearTo) {
    const lbl =
      yearFrom && yearTo
        ? yearFrom === yearTo
          ? `Year: ${yearFrom}`
          : `Years: ${yearFrom}–${yearTo}`
        : yearFrom
          ? `Since ${yearFrom}`
          : `Until ${yearTo}`;
    activeChips.push({ label: lbl, clear: () => patchParams({ yearFrom: '', yearTo: '' }) });
  }
  if (fieldFilter) {
    activeChips.push({
      label: `Field: ${fieldTheme(fieldFilter).label}`,
      clear: () => patchParams({ field: '' }),
    });
  }
  if (oaOnly) activeChips.push({ label: 'Open Access', clear: () => patchParams({ oa: '' }) });
  if (pubType !== 'all') {
    activeChips.push({
      label: pubType === 'peer-reviewed' ? 'Peer-reviewed' : 'Preprints',
      clear: () => patchParams({ type: '' }),
    });
  }
  if (minCitations) {
    activeChips.push({
      label: `${minCitations.toLocaleString()}+ citations`,
      clear: () => patchParams({ minCitations: '' }),
    });
  }
  if (authorParam) {
    activeChips.push({
      label: `Author: ${authorParam}`,
      clear: () => {
        setAuthorDraft('');
        patchParams({ author: '' });
      },
    });
  }
  if (journalParam) {
    activeChips.push({
      label: `Venue: ${journalParam}`,
      clear: () => {
        setJournalDraft('');
        patchParams({ journal: '' });
      },
    });
  }
  if (excludeRetracted) {
    activeChips.push({
      label: 'Hide retracted',
      clear: () => patchParams({ noRetracted: '' }),
    });
  }
  if (sourceFilter !== 'all') {
    activeChips.push({
      label: `Source: ${sourceLabel(sourceFilter)}`,
      clear: () => patchParams({ source: '' }),
    });
  }

  return (
    <PageContainer>
      <div className="sticky top-[calc(3rem+env(safe-area-inset-top))] z-20 border-b border-line/60 bg-bg/95 px-3 py-2.5 backdrop-blur md:static md:border-b-0 md:bg-bg md:px-0 md:pt-0">
        <h1 className="sr-only">Search papers</h1>
        <div className="flex items-center gap-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              applyImmediateQuery(text);
            }}
            className="relative min-w-0 flex-1"
          >
            {q.isFetching && enabled ? (
              <Loader2
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-accent"
                aria-hidden="true"
              />
            ) : (
              <SearchIcon
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
            )}
            <input
              ref={inputRef}
              id="search-papers"
              name="q"
              type="search"
              value={text}
              onChange={(e) => {
                setSubmittedQ(null);
                setText(e.target.value);
              }}
              placeholder="Search papers, topics, authors…"
              aria-label="Search papers"
              className="w-full rounded-lg bg-hover py-2.5 pl-10 pr-10 text-sm outline-none placeholder:text-muted focus:ring-2 focus:ring-accent [&::-webkit-search-cancel-button]:hidden"
            />
            {text && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => applyImmediateQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted hover:text-fg"
              >
                <X className="size-4" />
              </button>
            )}
          </form>

          <button
            type="button"
            onClick={() => setFiltersOpen((o) => !o)}
            aria-expanded={filtersOpen}
            aria-controls="search-filters-panel"
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2.5 text-sm font-semibold transition-colors ${
              filtersOpen || activeFilterCount > 0
                ? 'border-accent bg-accent/10 text-accent'
                : 'border-line bg-bg hover:bg-hover'
            }`}
          >
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-accent px-1.5 py-0.5 text-[11px] leading-none text-bg">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Always-accessible quick filter strip */}
        <div className="no-scrollbar mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted">
            <Calendar className="size-3.5" aria-hidden="true" />
          </span>
          {YEAR_PRESETS.map((p) => {
            const on = (p.from ?? undefined) === yearFrom && (p.to ?? undefined) === yearTo;
            return (
              <button
                key={p.label}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  const nextFrom = p.from ? String(p.from) : '';
                  const nextTo = p.to ? String(p.to) : '';
                  setYearFromDraft(nextFrom);
                  setYearToDraft(nextTo);
                  setSyncedYearFrom(nextFrom);
                  setSyncedYearTo(nextTo);
                  patchParams({ yearFrom: nextFrom, yearTo: nextTo });
                }}
                className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                  on ? 'bg-fg text-bg' : 'bg-hover text-muted hover:text-fg'
                }`}
              >
                {p.label}
              </button>
            );
          })}
          <span className="mx-0.5 h-4 w-px shrink-0 bg-line" aria-hidden="true" />
          <button
            type="button"
            aria-pressed={oaOnly}
            onClick={() => patchParams({ oa: oaOnly ? '' : '1' })}
            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
              oaOnly ? 'bg-emerald-600 text-white' : 'bg-hover text-muted hover:text-fg'
            }`}
          >
            <Unlock className="size-3" aria-hidden="true" /> Open Access
          </button>
          <button
            type="button"
            aria-pressed={pubType === 'peer-reviewed'}
            onClick={() =>
              patchParams({ type: pubType === 'peer-reviewed' ? '' : 'peer-reviewed' })
            }
            className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
              pubType === 'peer-reviewed' ? 'bg-fg text-bg' : 'bg-hover text-muted hover:text-fg'
            }`}
          >
            Peer-reviewed
          </button>
          <button
            type="button"
            aria-pressed={pubType === 'preprint'}
            onClick={() => patchParams({ type: pubType === 'preprint' ? '' : 'preprint' })}
            className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
              pubType === 'preprint' ? 'bg-fg text-bg' : 'bg-hover text-muted hover:text-fg'
            }`}
          >
            Preprints
          </button>
          <span className="mx-0.5 h-4 w-px shrink-0 bg-line" aria-hidden="true" />
          <select
            aria-label="Filter by source"
            value={sourceFilter}
            onChange={(e) =>
              patchParams({ source: e.target.value === 'all' ? '' : e.target.value })
            }
            className={`compact-select max-w-[140px] shrink-0 cursor-pointer truncate rounded-full px-2.5 py-1 text-xs font-semibold outline-none transition-colors ${
              sourceFilter !== 'all' ? 'bg-fg text-bg' : 'bg-hover text-muted hover:text-fg'
            }`}
          >
            <option value="all" className="bg-bg text-fg">
              Source: All
            </option>
            <optgroup label="Publishers &amp; Digital Libraries" className="bg-bg text-fg">
              {PUBLISHER_SOURCES.map((s) => (
                <option key={s.id} value={s.id} className="bg-bg text-fg">
                  {s.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Preprint Servers" className="bg-bg text-fg">
              {PREPRINT_SOURCES.map((s) => (
                <option key={s.id} value={s.id} className="bg-bg text-fg">
                  {s.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Indexes & Archives" className="bg-bg text-fg">
              {INDEX_SOURCES.map((s) => (
                <option key={s.id} value={s.id} className="bg-bg text-fg">
                  {s.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Domain Databases" className="bg-bg text-fg">
              {DATABASE_SOURCES.map((s) => (
                <option key={s.id} value={s.id} className="bg-bg text-fg">
                  {s.label}
                </option>
              ))}
            </optgroup>
          </select>
        </div>

        {/* Active filter summary chips */}
        {activeChips.length > 0 && (
          <div className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5 md:flex-wrap md:overflow-visible">
            {activeChips.map((chip) => (
              <span
                key={chip.label}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent/15 px-2.5 py-1 text-xs font-semibold text-accent"
              >
                {chip.label}
                <button
                  type="button"
                  aria-label={`Remove ${chip.label}`}
                  onClick={chip.clear}
                  className="rounded-full p-0.5 hover:bg-accent/20"
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
            {activeChips.length > 1 && (
              <button
                type="button"
                onClick={resetFilters}
                className="shrink-0 px-1 text-xs font-semibold text-muted hover:text-fg"
              >
                Clear filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* Expandable Advanced Filters Drawer (outside sticky bar so mobile scrolling is never trapped) */}
      <AnimatePresence initial={false}>
        {filtersOpen && (
          <motion.div
            id="search-filters-panel"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden px-3 md:px-0"
          >
            <div className="mt-2.5 space-y-4 rounded-xl border border-line bg-surface p-3.5 text-xs md:p-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {/* Year Range */}
                <div className="space-y-1.5">
                  <span className="block font-semibold text-muted">Publication year</span>
                  <div className="flex items-center gap-2">
                    <input
                      id="filter-year-from"
                      name="yearFrom"
                      type="number"
                      min={1900}
                      max={CURRENT_YEAR}
                      placeholder="From (2020)"
                      aria-label="Year from"
                      value={yearFromDraft}
                      onChange={(e) => setYearFromDraft(e.target.value.slice(0, 4))}
                      className="w-full rounded-lg border border-line bg-bg px-2.5 py-1.5 text-xs outline-none focus:border-accent"
                    />
                    <span className="text-muted">–</span>
                    <input
                      id="filter-year-to"
                      name="yearTo"
                      type="number"
                      min={1900}
                      max={CURRENT_YEAR}
                      placeholder={`To (${CURRENT_YEAR})`}
                      aria-label="Year to"
                      value={yearToDraft}
                      onChange={(e) => setYearToDraft(e.target.value.slice(0, 4))}
                      className="w-full rounded-lg border border-line bg-bg px-2.5 py-1.5 text-xs outline-none focus:border-accent"
                    />
                  </div>
                </div>

                {/* Author filter */}
                <div className="space-y-1.5">
                  <label htmlFor="filter-author" className="block font-semibold text-muted">
                    Author
                  </label>
                  <input
                    id="filter-author"
                    name="author"
                    type="text"
                    placeholder="e.g. Yoshua Bengio, Vaswani"
                    value={authorDraft}
                    onChange={(e) => setAuthorDraft(e.target.value)}
                    className="w-full rounded-lg border border-line bg-bg px-2.5 py-1.5 text-xs outline-none focus:border-accent"
                  />
                </div>

                {/* Journal / Venue filter */}
                <div className="space-y-1.5">
                  <label htmlFor="filter-journal" className="block font-semibold text-muted">
                    Journal / Venue
                  </label>
                  <input
                    id="filter-journal"
                    name="journal"
                    type="text"
                    placeholder="e.g. Nature, NeurIPS, Lancet"
                    value={journalDraft}
                    onChange={(e) => setJournalDraft(e.target.value)}
                    className="w-full rounded-lg border border-line bg-bg px-2.5 py-1.5 text-xs outline-none focus:border-accent"
                  />
                </div>
              </div>

              {/* Min Citations */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 font-semibold text-muted">Min citations:</span>
                {CITATION_PRESETS.map((n) => {
                  const on = (minCitations ?? 0) === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={on}
                      onClick={() => patchParams({ minCitations: n ? String(n) : '' })}
                      className={`rounded-full px-2.5 py-1 font-semibold ${
                        on ? 'bg-fg text-bg' : 'bg-bg text-muted ring-1 ring-line hover:text-fg'
                      }`}
                    >
                      {n === 0 ? 'Any' : `${n.toLocaleString()}+`}
                    </button>
                  );
                })}
              </div>

              {/* Research Field */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 font-semibold text-muted">Field:</span>
                <button
                  type="button"
                  aria-pressed={!fieldFilter}
                  onClick={() => patchParams({ field: '' })}
                  className={`rounded-full px-2.5 py-1 font-semibold ${
                    !fieldFilter
                      ? 'bg-fg text-bg'
                      : 'bg-bg text-muted ring-1 ring-line hover:text-fg'
                  }`}
                >
                  All
                </button>
                {QUICK_FIELDS.map((slug) => {
                  const t = fieldTheme(slug);
                  const on = fieldFilter === slug;
                  return (
                    <button
                      key={slug}
                      type="button"
                      aria-pressed={on}
                      onClick={() => patchParams({ field: on ? '' : slug })}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold ${
                        on ? 'bg-fg text-bg' : 'bg-bg text-muted ring-1 ring-line hover:text-fg'
                      }`}
                    >
                      <t.icon className="size-3" aria-hidden="true" /> {t.label}
                    </button>
                  );
                })}
              </div>

              {/* Sources (grouped) + Quality Toggles */}
              <div className="space-y-2.5 border-t border-line pt-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 font-semibold text-muted">Publishers:</span>
                  <button
                    type="button"
                    aria-pressed={sourceFilter === 'all'}
                    onClick={() => patchParams({ source: '' })}
                    className={`rounded-full px-2.5 py-1 font-semibold ${
                      sourceFilter === 'all'
                        ? 'bg-fg text-bg'
                        : 'bg-bg text-muted ring-1 ring-line hover:text-fg'
                    }`}
                  >
                    All (Fast)
                  </button>
                  {PUBLISHER_SOURCES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      aria-pressed={sourceFilter === s.id}
                      onClick={() => patchParams({ source: sourceFilter === s.id ? '' : s.id })}
                      className={`rounded-full px-2.5 py-1 font-semibold ${
                        sourceFilter === s.id
                          ? 'bg-fg text-bg'
                          : 'bg-bg text-muted ring-1 ring-line hover:text-fg'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 font-semibold text-muted">Preprints:</span>
                  {PREPRINT_SOURCES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      aria-pressed={sourceFilter === s.id}
                      onClick={() => patchParams({ source: sourceFilter === s.id ? '' : s.id })}
                      className={`rounded-full px-2.5 py-1 font-semibold ${
                        sourceFilter === s.id
                          ? 'bg-fg text-bg'
                          : 'bg-bg text-muted ring-1 ring-line hover:text-fg'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 font-semibold text-muted">Indexes &amp; Databases:</span>
                  {[...INDEX_SOURCES, ...DATABASE_SOURCES].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      aria-pressed={sourceFilter === s.id}
                      onClick={() => patchParams({ source: sourceFilter === s.id ? '' : s.id })}
                      className={`rounded-full px-2.5 py-1 font-semibold ${
                        sourceFilter === s.id
                          ? 'bg-fg text-bg'
                          : 'bg-bg text-muted ring-1 ring-line hover:text-fg'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
                    <input
                      id="filter-no-retracted"
                      name="noRetracted"
                      type="checkbox"
                      checked={excludeRetracted}
                      onChange={(e) => patchParams({ noRetracted: e.target.checked ? '1' : '' })}
                      className="accent-accent"
                    />
                    Hide retracted
                  </label>
                  <div className="flex items-center gap-3">
                    {activeFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="inline-flex items-center gap-1 font-semibold text-like hover:underline"
                      >
                        <RotateCcw className="size-3.5" /> Reset all
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setFiltersOpen(false)}
                      className="rounded-lg bg-fg px-3.5 py-1.5 text-xs font-semibold text-bg md:hidden"
                    >
                      Show results
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {!enabled ? (
        <div className="space-y-7 px-3 pb-6 pt-2 md:px-0">
          {recent.length > 0 && (
            <section aria-labelledby="recent-h">
              <div className="mb-1 flex items-center justify-between">
                <h2 id="recent-h" className="text-base font-semibold">
                  Recent
                </h2>
                <button onClick={clearSearches} className="text-sm font-semibold text-accent">
                  Clear all
                </button>
              </div>
              <ul>
                {recent.map((r) => (
                  <li key={r} className="flex items-center gap-3 py-1.5">
                    <Clock className="size-5 shrink-0 text-muted" aria-hidden="true" />
                    <button
                      onClick={() => applyImmediateQuery(r)}
                      className="min-w-0 flex-1 truncate text-left text-sm"
                    >
                      {r}
                    </button>
                    <button
                      aria-label={`Remove ${r}`}
                      onClick={() => removeSearch(r)}
                      className="rounded-full p-1 text-muted hover:text-fg"
                    >
                      <X className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="pop-h">
            <h2 id="pop-h" className="mb-2.5 flex items-center gap-1.5 text-base font-semibold">
              <Sparkles className="size-4 text-accent" aria-hidden="true" /> Popular searches
            </h2>
            <div className="flex flex-wrap gap-2">
              {POPULAR_QUERIES.map((term) => (
                <button
                  key={term}
                  onClick={() => applyImmediateQuery(term)}
                  className="rounded-full bg-hover px-3.5 py-1.5 text-sm font-medium hover:bg-line"
                >
                  {term}
                </button>
              ))}
            </div>
          </section>

          <section aria-labelledby="sources-h" className="space-y-3">
            <h2 id="sources-h" className="flex items-center gap-1.5 text-base font-semibold">
              <Database className="size-4 text-accent" aria-hidden="true" /> Browse by publisher,
              preprint server &amp; index
            </h2>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                Publishers &amp; Digital Libraries
              </p>
              <div className="flex flex-wrap gap-1.5">
                {PUBLISHER_SOURCES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => patchParams({ source: s.id })}
                    className="rounded-full border border-line px-3 py-1.5 text-sm font-medium hover:bg-hover"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                Preprint Servers
              </p>
              <div className="flex flex-wrap gap-1.5">
                {PREPRINT_SOURCES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => patchParams({ source: s.id })}
                    className="rounded-full border border-line px-3 py-1.5 text-sm font-medium hover:bg-hover"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                Indexes &amp; Databases
              </p>
              <div className="flex flex-wrap gap-1.5">
                {[...INDEX_SOURCES, ...DATABASE_SOURCES].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => patchParams({ source: s.id })}
                    className="rounded-full border border-line px-3 py-1.5 text-sm font-medium hover:bg-hover"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section aria-labelledby="sugg-h">
            <h2 id="sugg-h" className="mb-3 text-base font-semibold">
              Browse by field
            </h2>
            <div className="flex flex-wrap gap-2">
              {STORY_FIELDS.map((slug) => {
                const t = fieldTheme(slug);
                return (
                  <Link
                    key={slug}
                    to={`/topic/${slug}`}
                    className="flex items-center gap-2 rounded-full border border-line px-3 py-1.5 text-sm font-medium hover:bg-hover"
                  >
                    <t.icon className="size-4" aria-hidden="true" /> {t.label}
                  </Link>
                );
              })}
            </div>
          </section>
        </div>
      ) : (
        <>
          <Tabs
            label="Sort results"
            tabs={SORTS}
            value={sort}
            onChange={(nextSort) => patchParams({ sort: nextSort === 'relevance' ? '' : nextSort })}
            sticky={false}
          />

          {q.warnings.length > 0 && (
            <p
              role="status"
              className="mx-2 mt-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs text-muted md:mx-0"
            >
              {q.warnings[0]}
            </p>
          )}

          <div
            className={`pt-1 transition-opacity duration-150 md:pt-3 ${updating ? 'opacity-60' : 'opacity-100'}`}
            aria-live="polite"
          >
            {q.isPending && q.papers.length === 0 ? (
              <GridSkeleton count={12} />
            ) : q.isError && q.papers.length === 0 ? (
              <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />
            ) : q.papers.length === 0 ? (
              <EmptyState
                title="No results"
                text="No papers matched your search and filters. Try broadening the year range or clearing a filter."
                icon={<SearchIcon className="size-8" />}
                action={
                  activeFilterCount > 0 ? (
                    <button
                      onClick={resetFilters}
                      className="rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-bg"
                    >
                      Reset filters
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-1.5 px-2 sm:grid-cols-3 md:gap-1 md:px-0">
                  {q.papers.map((p) => (
                    <PaperTile key={p.id} paper={p} className="aspect-square" />
                  ))}
                </div>
                <div ref={sentinel} className="py-4">
                  {q.isFetchingNextPage && <GridSkeleton count={3} />}
                  {q.isFetchNextPageError && (
                    <ErrorState
                      compact
                      message={q.error.message}
                      onRetry={() => void q.fetchNextPage()}
                    />
                  )}
                  {!q.hasNextPage && (
                    <p className="text-center text-sm text-muted">
                      That's everything matching your search.
                    </p>
                  )}
                </div>
              </>
            )}
          </div>
        </>
      )}
    </PageContainer>
  );
}
