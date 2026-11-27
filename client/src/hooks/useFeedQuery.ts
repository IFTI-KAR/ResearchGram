import { useInfiniteQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { fetchFeed } from '../lib/api';
import { useLibrary } from '../store/library';
import type { FeedQuery, Paper } from '../types/paper';

export const FEED_STALE_MS = 10 * 60 * 1000;

export function useFeedQuery(
  query: FeedQuery,
  enabled = true,
  opts: { keepPrevious?: boolean } = {},
) {
  const q = useInfiniteQuery({
    queryKey: ['feed', query],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) => fetchFeed(query, pageParam, signal),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    placeholderData: opts.keepPrevious ? (prev) => prev : undefined,
    staleTime: FEED_STALE_MS,
    enabled,
  });
  const hidden = useLibrary((s) => s.hidden);
  const papers = useMemo(() => {
    const seen = new Set<string>(hidden);
    const out: Paper[] = [];
    for (const page of q.data?.pages ?? []) {
      for (const p of page.papers) {
        const key = p.doi?.toLowerCase() ?? p.id;
        if (seen.has(p.id) || seen.has(key)) continue;
        seen.add(p.id);
        seen.add(key);
        out.push(p);
      }
    }
    return out;
  }, [q.data, hidden]);
  const warnings = useMemo(() => {
    const first = q.data?.pages[0]?.meta?.warnings ?? [];
    return [...new Set(first)];
  }, [q.data]);
  return { ...q, papers, warnings };
}
