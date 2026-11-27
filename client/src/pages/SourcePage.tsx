import { ArrowLeft, Database, FileSpreadsheet, SlidersHorizontal } from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { FeedList } from '../components/FeedList';
import { Tabs } from '../components/FeedTabs';
import { FeedLayout } from '../components/Layout';
import { useDocumentMeta } from '../hooks/useMisc';
import { isValidSource, SOURCE_LIST, sourceLabel } from '../lib/sources';
import type { SortMode, Source } from '../types/paper';

const SORTS: { id: SortMode; label: string }[] = [
  { id: 'trending', label: 'Top' },
  { id: 'latest', label: 'Latest' },
  { id: 'cited', label: 'Most cited' },
];

export default function SourcePage() {
  const { source: rawSource = '' } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const valid = isValidSource(rawSource);
  const source: Source = valid ? rawSource : 'openalex';
  const meta = SOURCE_LIST.find((s) => s.id === source);
  const label = sourceLabel(source);

  const rawSort = params.get('sort');
  const sort: SortMode = SORTS.some((s) => s.id === rawSort) ? (rawSort as SortMode) : 'trending';
  const setSort = (next: SortMode) =>
    setParams(next === 'trending' ? {} : { sort: next }, { replace: true });

  useDocumentMeta({
    title: `${label} Research Papers — Search, AI Simplify & Cite`,
    description: `Browse live ${label} research papers with 1-tap AI ELI5 summaries, literature review matrix synthesis, citation graphs, and APA/IEEE/BibTeX/RIS citation export on Researchgram.`,
    canonicalPath: `/source/${encodeURIComponent(source)}`,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: `${label} Research Papers`,
      url: `https://researchgram.vercel.app/source/${encodeURIComponent(source)}`,
      description: `Live ${label} academic papers searchable with AI simplification and citation export on Researchgram.`,
    },
  });

  const peerSources = SOURCE_LIST.filter((s) => s.group === meta?.group && s.id !== source).slice(
    0,
    8,
  );

  return (
    <FeedLayout>
      <header className="space-y-3 border-b border-line px-4 py-5 md:px-1">
        <div className="flex items-start gap-3">
          <button
            type="button"
            aria-label="Go back"
            onClick={() => navigate(-1)}
            className="-ml-1 mt-1 rounded-full p-1.5 hover:bg-hover md:hidden"
          >
            <ArrowLeft className="size-5" />
          </button>
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-accent/15 text-accent">
            <Database className="size-6" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold leading-tight">{label} Research Papers</h1>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Live papers from {label} — simplify abstracts with AI, explore citation graphs, or
              export citations in 9 formats.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/search?source=${encodeURIComponent(source)}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-bg hover:opacity-90"
          >
            <SlidersHorizontal className="size-3.5" aria-hidden="true" /> Filter {label} in Search
          </Link>
          <Link
            to="/review"
            className="inline-flex items-center gap-1.5 rounded-lg bg-hover px-3 py-1.5 text-xs font-semibold hover:bg-line"
          >
            <FileSpreadsheet className="size-3.5" aria-hidden="true" /> Build Lit Review
          </Link>
        </div>
      </header>

      <Tabs label={`Sort ${label} papers`} tabs={SORTS} value={sort} onChange={setSort} />

      <div className="pt-1 md:pt-3">
        <FeedList
          key={`source:${source}:${sort}`}
          query={{ topics: [], source, sort }}
          empty={
            <p className="p-10 text-center text-sm text-muted">
              No papers returned for {label} right now.{' '}
              <Link to={`/search?source=${encodeURIComponent(source)}`} className="text-accent">
                Try searching with keywords
              </Link>
            </p>
          }
        />
      </div>

      {peerSources.length > 0 && (
        <section className="mt-4 border-t border-line px-4 py-5 md:px-1" aria-label="More sources">
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">
            More academic sources
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {peerSources.map((s) => (
              <Link
                key={s.id}
                to={`/source/${s.id}`}
                className="rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-medium hover:border-accent/50 hover:text-accent"
              >
                {s.label}
              </Link>
            ))}
            <Link
              to="/topics"
              className="rounded-full bg-hover px-2.5 py-1 text-xs font-semibold text-accent hover:bg-line"
            >
              All 37 sources →
            </Link>
          </div>
        </section>
      )}
    </FeedLayout>
  );
}
