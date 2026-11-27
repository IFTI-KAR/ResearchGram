import { useQuery } from '@tanstack/react-query';
import {
  Bookmark,
  Compass,
  FileSpreadsheet,
  Hash,
  Home,
  Moon,
  Search,
  Sun,
  User,
  WifiOff,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useIsDark } from '../hooks/useAppearance';
import { useOnline } from '../hooks/useMisc';
import { fetchTrending } from '../lib/api';
import { fieldTheme, STORY_FIELDS } from '../lib/fields';
import { formatNumber, paperPath } from '../lib/format';
import { useModalState } from '../hooks/useOpenPaper';
import { useLibrary } from '../store/library';
import { useSettings } from '../store/settings';
import { FollowButton } from './FollowButton';

export function Logo({
  compact = false,
  className = '',
}: {
  compact?: boolean;
  className?: string;
}) {
  if (compact)
    return (
      <span
        aria-hidden="true"
        className={`ig-gradient grid size-9 place-items-center rounded-xl text-base font-black italic text-white ${className}`}
      >
        Rg
      </span>
    );
  return (
    <span
      className={`ig-gradient-text font-serif text-[1.6rem] font-semibold italic leading-none tracking-tight ${className}`}
    >
      Researchgram
    </span>
  );
}

const NAV = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/saved', label: 'Saved', icon: Bookmark },
  { to: '/review', label: 'Lit Review', icon: FileSpreadsheet },
  { to: '/topics', label: 'Topics', icon: Hash },
  { to: '/search', label: 'Search', icon: Search },
  { to: '/profile', label: 'Profile', icon: User },
] as const;

function useToggleTheme() {
  const dark = useIsDark();
  const set = useSettings((s) => s.set);
  return { dark, toggle: () => set({ theme: dark ? 'light' : 'dark' }) };
}

export function Sidebar() {
  const { dark, toggle } = useToggleTheme();
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[72px] flex-col border-r border-line bg-bg px-3 pb-5 pt-7 md:flex xl:w-[244px] xl:px-4">
      <Link to="/" aria-label="Researchgram home" className="mb-7 px-2.5 xl:px-3">
        <span className="hidden xl:block">
          <Logo />
        </span>
        <span className="xl:hidden">
          <Logo compact />
        </span>
      </Link>
      <nav aria-label="Main" className="flex flex-1 flex-col gap-1">
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            aria-label={label}
            className={({ isActive }) =>
              `flex items-center gap-4 rounded-lg p-3 transition-colors hover:bg-hover ${isActive ? 'font-bold' : ''}`
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  className="size-6 shrink-0"
                  strokeWidth={isActive ? 2.8 : 2}
                  aria-hidden="true"
                />
                <span className="hidden text-base xl:inline">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <button
        onClick={toggle}
        aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
        className="flex items-center gap-4 rounded-lg p-3 hover:bg-hover"
      >
        {dark ? (
          <Sun className="size-6 shrink-0" aria-hidden="true" />
        ) : (
          <Moon className="size-6 shrink-0" aria-hidden="true" />
        )}
        <span className="hidden text-base xl:inline">{dark ? 'Light mode' : 'Dark mode'}</span>
      </button>
    </aside>
  );
}

export function TopBar() {
  const { dark, toggle } = useToggleTheme();
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/95 pt-safe backdrop-blur md:hidden">
      <div className="flex h-12 items-center justify-between px-3">
        <Link to="/" aria-label="Researchgram home" className="py-1">
          <Logo className="text-[1.45rem]" />
        </Link>
        <div className="flex items-center gap-0.5">
          <button
            onClick={toggle}
            aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="grid size-10 place-items-center rounded-full hover:bg-hover active:scale-95"
          >
            {dark ? <Sun className="size-5" /> : <Moon className="size-5" />}
          </button>
          <Link
            to="/review"
            aria-label="Literature Review Builder"
            className="grid size-10 place-items-center rounded-full hover:bg-hover active:scale-95"
          >
            <FileSpreadsheet className="size-5" />
          </Link>
          <Link
            to="/topics"
            aria-label="Topics and alerts"
            className="grid size-10 place-items-center rounded-full hover:bg-hover active:scale-95"
          >
            <Hash className="size-5" />
          </Link>
        </div>
      </div>
    </header>
  );
}

const TABS = [NAV[0], NAV[5], NAV[1], NAV[2], NAV[6]] as const;
export function BottomTabs() {
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-bg/95 pb-safe backdrop-blur md:hidden"
    >
      {TABS.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === '/'}
          aria-label={label}
          className={({ isActive }) =>
            `flex flex-1 flex-col items-center justify-center gap-0.5 py-2 transition-colors active:scale-95 ${
              isActive ? 'text-fg' : 'text-muted'
            }`
          }
        >
          {({ isActive }) => (
            <>
              <Icon className="size-[22px]" strokeWidth={isActive ? 2.6 : 1.9} aria-hidden="true" />
              <span
                className={`text-[10px] leading-none ${isActive ? 'font-bold' : 'font-medium'}`}
              >
                {label}
              </span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-[60] flex items-center justify-center gap-2 bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white pt-safe"
    >
      <WifiOff className="size-3.5" aria-hidden="true" /> You're offline — showing cached papers
    </div>
  );
}

function TrendingRow({ paper }: { paper: import('../types/paper').Paper }) {
  const modalState = useModalState();
  const t = fieldTheme(paper.field);
  return (
    <li>
      <Link
        to={paperPath(paper.id)}
        state={modalState(paper)}
        className="flex items-center gap-3 rounded-lg px-1.5 py-1.5 hover:bg-hover"
      >
        <span
          className="grid size-11 shrink-0 place-items-center rounded-lg text-white shadow-xs"
          style={{ background: `linear-gradient(135deg, ${t.from}, ${t.to})` }}
        >
          <t.icon className="size-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 leading-tight">
          <span className="line-clamp-2 text-[13px] font-semibold">{paper.title}</span>
          <span className="text-xs text-muted">{formatNumber(paper.citations)} citations</span>
        </span>
      </Link>
    </li>
  );
}

export function RightColumn() {
  const followed = useLibrary((s) => s.followed);
  const trending = useQuery({
    queryKey: ['trending'],
    queryFn: ({ signal }) => fetchTrending(signal),
    staleTime: 10 * 60_000,
    retry: 1,
  });
  const suggestions = STORY_FIELDS.filter((f) => !followed.includes(f)).slice(0, 5);
  return (
    <aside
      aria-label="Suggestions"
      className="sticky top-8 hidden h-fit w-[300px] shrink-0 pt-4 lg:block"
    >
      <section aria-labelledby="sug-h">
        <div className="mb-2 flex items-center justify-between">
          <h2 id="sug-h" className="text-sm font-semibold text-muted">
            Suggested topics
          </h2>
          <Link to="/topics" className="text-xs font-semibold hover:text-muted">
            See all
          </Link>
        </div>
        <ul className="space-y-2.5">
          {suggestions.map((slug) => {
            const t = fieldTheme(slug);
            return (
              <li key={slug} className="flex items-center gap-3">
                <Link to={`/topic/${slug}`} className="flex min-w-0 flex-1 items-center gap-3">
                  <span
                    className="grid size-10 shrink-0 place-items-center rounded-full text-white"
                    style={{ background: `linear-gradient(135deg, ${t.from}, ${t.to})` }}
                  >
                    <t.icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="truncate text-sm font-semibold">{t.label}</span>
                </Link>
                <FollowButton topic={slug} size="sm" />
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="trend-h" className="mt-7">
        <h2 id="trend-h" className="mb-2 text-sm font-semibold text-muted">
          Trending papers
        </h2>
        {trending.isPending && (
          <div className="space-y-3" aria-busy="true">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="skeleton h-12 rounded-lg" />
            ))}
          </div>
        )}
        {trending.isError && (
          <p className="text-xs text-muted">Trending is unavailable right now.</p>
        )}
        {trending.data && (
          <ul>
            {trending.data.slice(0, 5).map((p) => (
              <TrendingRow key={p.id} paper={p} />
            ))}
          </ul>
        )}
      </section>

      <footer className="mt-8 text-xs leading-relaxed text-muted">
        <p>Live data from OpenAlex, arXiv, PubMed, bioRxiv, Crossref, DOAJ &amp; 15+ sources.</p>
        <p className="mt-1">
          Shortcuts: <kbd className="rounded border border-line px-1">J</kbd>/
          <kbd className="rounded border border-line px-1">K</kbd> navigate ·{' '}
          <kbd className="rounded border border-line px-1">L</kbd> like ·{' '}
          <kbd className="rounded border border-line px-1">S</kbd> save
        </p>
      </footer>
    </aside>
  );
}

/** Centered feed column + right rail (Home, topic pages). */
export function FeedLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-[860px] justify-center gap-10 md:px-4 lg:gap-14">
      <div className="w-full min-w-0 max-w-[470px]">{children}</div>
      <RightColumn />
    </div>
  );
}

export function PageContainer({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`mx-auto w-full max-w-[935px] px-0 md:px-6 md:pt-6 ${className}`}>
      {children}
    </div>
  );
}
