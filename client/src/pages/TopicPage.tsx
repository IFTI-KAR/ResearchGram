import { ArrowLeft, Hash } from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { FeedList } from '../components/FeedList';
import { Tabs } from '../components/FeedTabs';
import { FollowButton } from '../components/FollowButton';
import { FeedLayout } from '../components/Layout';
import { useDocumentMeta } from '../hooks/useMisc';
import { fieldTheme, isField, topicLabel } from '../lib/fields';
import { hashtag } from '../lib/format';
import type { SortMode } from '../types/paper';

const SORTS: { id: SortMode; label: string }[] = [
  { id: 'trending', label: 'Trending' },
  { id: 'latest', label: 'Latest' },
  { id: 'cited', label: 'Most cited' },
];

export default function TopicPage() {
  const { key = '' } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const rawSort = params.get('sort');
  const sort: SortMode = SORTS.some((s) => s.id === rawSort) ? (rawSort as SortMode) : 'trending';
  const setSort = (next: SortMode) =>
    setParams(next === 'trending' ? {} : { sort: next }, { replace: true });
  const label = topicLabel(key);
  const field = isField(key);
  const theme = fieldTheme(field ? key : 'other');
  useDocumentMeta({
    title: `${label} Research Papers — Trending, Latest & Most Cited`,
    description: `Browse trending, latest, and most-cited ${label} research papers with AI summaries and citation exports on Researchgram.`,
    canonicalPath: `/topic/${encodeURIComponent(key)}`,
  });

  return (
    <FeedLayout>
      <header className="flex items-center gap-4 border-b border-line px-4 py-5 md:px-1">
        <button
          aria-label="Go back"
          onClick={() => navigate(-1)}
          className="-ml-1 rounded-full p-1.5 hover:bg-hover md:hidden"
        >
          <ArrowLeft className="size-5" />
        </button>
        <span className="ig-gradient rounded-full p-[3px]">
          <span
            className="grid size-16 place-items-center rounded-full border-2 border-bg text-white"
            style={{
              background: field ? `linear-gradient(135deg, ${theme.from}, ${theme.to})` : '#52525b',
            }}
          >
            {field ? (
              <theme.icon className="size-8" aria-hidden="true" />
            ) : (
              <Hash className="size-8" aria-hidden="true" />
            )}
          </span>
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold">{hashtag(label)}</h1>
          <p className="mb-2 truncate text-sm text-muted">
            {field ? `Research in ${label}` : `Papers mentioning “${label}”`}
          </p>
          <FollowButton topic={key} />
        </div>
      </header>
      <Tabs label="Sort papers" tabs={SORTS} value={sort} onChange={setSort} />
      <div className="pt-1 md:pt-3">
        <FeedList
          key={`${key}:${sort}`}
          query={{ topics: [key], sort }}
          empty={
            <p className="p-10 text-center text-sm text-muted">
              No papers found.{' '}
              <Link to="/explore" className="text-accent">
                Explore other topics
              </Link>
            </p>
          }
        />
      </div>
    </FeedLayout>
  );
}
