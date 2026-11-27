import { CheckCircle2, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { Virtuoso, type VirtuosoHandle } from 'react-virtuoso';
import { useFeedQuery } from '../hooks/useFeedQuery';
import { useSentinel } from '../hooks/useMisc';
import { useLibrary } from '../store/library';
import { toast } from '../store/ui';
import type { FeedQuery, Paper } from '../types/paper';
import { PostCard } from './PostCard';
import { PostSkeleton } from './Skeletons';
import { EmptyState, ErrorState } from './States';

interface Ctx {
  hasNext: boolean;
  fetching: boolean;
  error: Error | null;
  retry: () => void;
  loadMore: () => void;
  watch: number;
}

function Footer({ context: c }: { context?: Ctx }) {
  const ref = useSentinel(
    () => c && !c.fetching && c.loadMore(),
    !!c?.hasNext && !c?.error,
    c?.watch,
  );
  if (!c) return null;
  if (c.error) return <ErrorState compact message={c.error.message} onRetry={c.retry} />;
  if (c.hasNext)
    return (
      <div ref={ref}>
        <PostSkeleton />
        <PostSkeleton />
      </div>
    );
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <div className="ig-gradient rounded-full p-0.5">
        <div className="rounded-full bg-bg p-3">
          <CheckCircle2 className="size-8 text-fg" aria-hidden="true" />
        </div>
      </div>
      <h2 className="text-base font-semibold">You're all caught up</h2>
      <p className="text-sm text-muted">You've seen all the latest papers for this feed.</p>
      <button
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        className="mt-1 text-sm font-semibold text-accent"
      >
        Back to top
      </button>
    </div>
  );
}

/** Infinite, virtualised feed of PostCards with J/K/L/S keyboard shortcuts. */
export function FeedList({
  query,
  enabled = true,
  empty,
}: {
  query: FeedQuery;
  enabled?: boolean;
  empty?: ReactNode;
}) {
  const q = useFeedQuery(query, enabled);
  const { papers } = q;
  const virtuoso = useRef<VirtuosoHandle>(null);
  const papersRef = useRef<Paper[]>(papers);
  useEffect(() => {
    papersRef.current = papers;
  });

  useFeedShortcuts(virtuoso, papersRef);

  const loadMore = useCallback(() => {
    if (q.hasNextPage && !q.isFetchingNextPage && !q.isFetchNextPageError) void q.fetchNextPage();
  }, [q]);

  if (q.isPending && enabled) {
    return (
      <div aria-busy="true" aria-label="Loading papers">
        <PostSkeleton />
        <PostSkeleton />
        <PostSkeleton />
      </div>
    );
  }
  if (q.isError && papers.length === 0) {
    return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />;
  }
  if (papers.length === 0 && !q.hasNextPage) {
    return (
      <>
        {empty ?? (
          <EmptyState title="Nothing here yet" text="Try another topic or come back later." />
        )}
      </>
    );
  }

  const ctx: Ctx = {
    hasNext: !!q.hasNextPage,
    fetching: q.isFetchingNextPage,
    error: q.isFetchNextPageError ? q.error : null,
    retry: () => void q.fetchNextPage(),
    loadMore,
    watch: papers.length + (q.isFetchingNextPage ? 0.5 : 0),
  };

  return (
    <div id="feed" aria-live="off">
      <Virtuoso
        ref={virtuoso}
        useWindowScroll
        data={papers}
        context={ctx}
        increaseViewportBy={{ top: 800, bottom: 1600 }}
        computeItemKey={(_, p) => p.id}
        itemContent={(i, p) => <PostCard paper={p} index={i} />}
        endReached={loadMore}
        components={{ Footer }}
      />
    </div>
  );
}

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement &&
  (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));

function useFeedShortcuts(
  virtuoso: React.RefObject<VirtuosoHandle | null>,
  papersRef: React.RefObject<Paper[]>,
) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (document.querySelector('[role="dialog"]')) return;
      const key = e.key.toLowerCase();
      if (!['j', 'k', 'l', 's'].includes(key)) return;
      const articles = [...document.querySelectorAll<HTMLElement>('article[data-feed-index]')];
      if (articles.length === 0) return;
      const rects = articles.map((el) => ({
        el,
        idx: Number(el.dataset.feedIndex),
        top: el.getBoundingClientRect().top,
        bottom: el.getBoundingClientRect().bottom,
      }));

      if (key === 'j' || key === 'k') {
        e.preventDefault();
        const target =
          key === 'j'
            ? rects.find((r) => r.top > 90)
            : [...rects].reverse().find((r) => r.top < 40);
        const idx =
          target?.idx ??
          (key === 'j' ? Number(articles[articles.length - 1]!.dataset.feedIndex) + 1 : 0);
        virtuoso.current?.scrollToIndex({
          index: Math.max(0, idx),
          align: 'start',
          behavior: 'smooth',
          offset: -56,
        });
        return;
      }
      // L / S act on the post closest to the middle of the viewport
      const mid = window.innerHeight / 2;
      const cur = rects.reduce(
        (best, r) => {
          const d =
            r.top <= mid && r.bottom >= mid
              ? 0
              : Math.min(Math.abs(r.top - mid), Math.abs(r.bottom - mid));
          return d < best.d ? { d, r } : best;
        },
        { d: Infinity, r: rects[0]! },
      ).r;
      const paper = papersRef.current?.[cur.idx];
      if (!paper) return;
      if (key === 'l') {
        const nowLiked = useLibrary.getState().toggleLike(paper);
        toast(nowLiked ? 'Liked' : 'Like removed');
      } else {
        const nowSaved = useLibrary.getState().toggleSave(paper);
        toast(nowSaved ? 'Saved' : 'Removed from saved');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [virtuoso, papersRef]);
}

export function RefreshIndicator({ pull, refreshing }: { pull: number; refreshing: boolean }) {
  if (pull <= 0 && !refreshing) return null;
  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-14 z-30 flex justify-center md:hidden"
      style={{ transform: `translateY(${refreshing ? 24 : pull * 0.6}px)` }}
    >
      <div className="rounded-full border border-line bg-bg p-2 shadow">
        <RefreshCw
          className={`size-5 ${refreshing ? 'animate-spin' : ''}`}
          style={{ transform: refreshing ? undefined : `rotate(${pull * 4}deg)` }}
          aria-label="Refreshing"
        />
      </div>
    </div>
  );
}
