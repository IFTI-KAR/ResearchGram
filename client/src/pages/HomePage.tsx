import { useQueryClient } from '@tanstack/react-query';
import { Bell, Users, X } from 'lucide-react';
import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FeedList, RefreshIndicator } from '../components/FeedList';
import { Tabs } from '../components/FeedTabs';
import { FeedLayout } from '../components/Layout';
import { EmptyState } from '../components/States';
import { StoriesRow } from '../components/StoriesRow';
import { useDocumentMeta, usePullToRefresh } from '../hooks/useMisc';
import { topicLabel } from '../lib/fields';
import { personalisationTopics, useLibrary } from '../store/library';
import { useUi } from '../store/ui';
import type { FeedQuery } from '../types/paper';

type Tab = 'foryou' | 'new' | 'latest' | 'cited' | 'following';
const TABS: { id: Tab; label: string }[] = [
  { id: 'foryou', label: 'For You' },
  { id: 'new', label: 'New for you' },
  { id: 'latest', label: 'Latest' },
  { id: 'cited', label: 'Most Cited' },
  { id: 'following', label: 'Following' },
];

export default function HomePage() {
  useDocumentMeta({
    title: 'Researchgram — AI Research Paper Feed, Search, Lit Review & Citations',
    description:
      'Discover, simplify, and cite live academic research papers from 37 sources including IEEE Xplore, arXiv, PubMed, Nature, Springer, and OpenAlex.',
    canonicalPath: '/',
  });
  const [params, setParams] = useSearchParams();
  const raw = params.get('tab');
  const tab: Tab = TABS.some((t) => t.id === raw) ? (raw as Tab) : 'foryou';
  const active = useUi((s) => s.activeField);
  const setActive = useUi((s) => s.setActiveField);
  const refreshToken = useUi((s) => s.refreshToken);
  const followed = useLibrary((s) => s.followed);
  const followedAuthors = useLibrary((s) => s.followedAuthors);
  const followedJournals = useLibrary((s) => s.followedJournals);
  const followedKeywords = useLibrary((s) => s.followedKeywords);
  const qc = useQueryClient();

  // Personalisation is snapshotted so liking a post doesn't reshuffle the feed under you.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const personal = useMemo(() => personalisationTopics(useLibrary.getState()), [refreshToken]);

  const totalAlerts =
    followed.length + followedAuthors.length + followedJournals.length + followedKeywords.length;

  const subsKey =
    tab === 'following' || tab === 'new'
      ? `${followed.slice(0, 5).join('|')}::${followedAuthors.slice(0, 3).join('|')}::${followedJournals.slice(0, 3).join('|')}::${followedKeywords.slice(0, 4).join('|')}`
      : '';

  const query = useMemo<FeedQuery>(() => {
    const scoped = active ? [active] : [];
    const [tStr, aStr, jStr, kStr] = subsKey.split('::');
    const topicsList = tStr ? tStr.split('|').filter(Boolean) : [];
    const authorsList = aStr ? aStr.split('|').filter(Boolean) : [];
    const journalsList = jStr ? jStr.split('|').filter(Boolean) : [];
    const keywordsList = kStr ? kStr.split('|').filter(Boolean) : [];

    switch (tab) {
      case 'new':
        return {
          topics: topicsList,
          authors: authorsList,
          journals: journalsList,
          keywords: keywordsList,
          sort: 'latest',
        };
      case 'latest':
        return { topics: scoped, sort: 'latest' };
      case 'cited':
        return { topics: scoped, sort: 'cited' };
      case 'following':
        return { topics: topicsList, sort: 'latest' };
      default:
        return { topics: active ? [active] : personal, sort: 'trending' };
    }
  }, [tab, active, personal, subsKey]);

  const { pull, refreshing } = usePullToRefresh(async () => {
    useUi.getState().refresh();
    await qc.resetQueries({ queryKey: ['feed'] });
  });

  return (
    <FeedLayout>
      <RefreshIndicator pull={pull} refreshing={refreshing} />
      <StoriesRow />
      <Tabs
        label="Feed"
        tabs={TABS}
        value={tab}
        onChange={(t) => setParams(t === 'foryou' ? {} : { tab: t }, { replace: true })}
      />
      {active && tab !== 'following' && tab !== 'new' && (
        <div className="flex items-center justify-between border-b border-line bg-surface px-3 py-2 text-sm md:px-2">
          <span>
            Showing <b>{topicLabel(active)}</b> papers
          </span>
          <button
            onClick={() => setActive(null)}
            className="flex items-center gap-1 font-semibold text-accent"
            aria-label="Clear field filter"
          >
            <X className="size-4" aria-hidden="true" /> Clear
          </button>
        </div>
      )}
      <div className="pt-1 md:pt-3">
        {tab === 'following' && followed.length === 0 ? (
          <EmptyState
            icon={<Users className="size-8" aria-hidden="true" />}
            title="Follow topics to build your feed"
            text="Papers from the topics you follow show up here, newest first."
            action={
              <Link
                to="/topics"
                className="rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-bg"
              >
                Browse topics
              </Link>
            }
          />
        ) : tab === 'new' && totalAlerts === 0 ? (
          <EmptyState
            icon={<Bell className="size-8" aria-hidden="true" />}
            title="Set up your research alerts"
            text="Follow topics, authors, journals, or keywords to get a live personalized stream and weekly digest."
            action={
              <Link
                to="/topics"
                className="rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-bg"
              >
                Configure alerts
              </Link>
            }
          />
        ) : (
          <FeedList key={JSON.stringify(query)} query={query} />
        )}
      </div>
    </FeedLayout>
  );
}
