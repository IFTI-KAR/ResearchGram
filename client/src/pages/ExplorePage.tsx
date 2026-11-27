import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { FollowButton } from '../components/FollowButton';
import { PageContainer } from '../components/Layout';
import { PaperTile } from '../components/PaperTile';
import { GridSkeleton } from '../components/Skeletons';
import { ErrorState } from '../components/States';
import { useDocumentMeta } from '../hooks/useMisc';
import { fetchExplore } from '../lib/api';
import { fieldTheme } from '../lib/fields';

/** Instagram "Explore" mosaic: a 2×2 hero tile plus eight small ones, alternating sides. */
export default function ExplorePage() {
  useDocumentMeta({
    title: 'Explore Trending Scientific Research by Field',
    description:
      'Discover trending academic papers across AI, Medicine, Physics, Biology, Chemistry, Climate, Neuroscience, Economics, Engineering, and Space.',
    canonicalPath: '/explore',
  });
  const q = useQuery({
    queryKey: ['explore'],
    queryFn: ({ signal }) => fetchExplore(signal),
    staleTime: 15 * 60_000,
  });
  return (
    <PageContainer>
      <h1 className="px-3 py-3 text-xl font-bold md:px-0 md:pt-0">Explore</h1>
      {q.isPending && (
        <div className="space-y-8">
          <GridSkeleton count={9} />
          <GridSkeleton count={9} />
        </div>
      )}
      {q.isError && <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />}
      <div className="space-y-8 pb-6">
        {q.data?.sections.map((s, si) => {
          const t = fieldTheme(s.field);
          return (
            <section key={s.field} aria-labelledby={`ex-${s.field}`}>
              <div className="mb-2 flex items-center gap-3 px-3 md:px-0">
                <span
                  className="grid size-9 place-items-center rounded-full text-white"
                  style={{ background: `linear-gradient(135deg, ${t.from}, ${t.to})` }}
                >
                  <t.icon className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1 leading-tight">
                  <h2 id={`ex-${s.field}`} className="text-sm font-semibold">
                    Trending in {t.label}
                  </h2>
                  <Link to={`/topic/${s.field}`} className="text-xs text-muted hover:underline">
                    See all {t.label} papers
                  </Link>
                </div>
                <FollowButton topic={s.field} size="sm" />
              </div>
              <div className="grid grid-flow-dense grid-cols-3 gap-0.5 md:gap-1">
                {s.papers.slice(0, 9).map((p, i) => (
                  <PaperTile
                    key={p.id}
                    paper={p}
                    className={
                      i === 0
                        ? `col-span-2 row-span-2 aspect-square ${si % 2 ? 'col-start-2' : ''}`
                        : 'aspect-square'
                    }
                  />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </PageContainer>
  );
}
