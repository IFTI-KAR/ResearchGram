import { Flame, Monitor, Moon, Sun, Target, Trash2, Trophy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { Dialog } from '../components/Dialog';
import { PageContainer } from '../components/Layout';
import { useDocumentMeta } from '../hooks/useMisc';
import { clearAllLocalData } from '../lib/storage';
import { computeReadingStats } from '../lib/streaks';
import { useLibrary } from '../store/library';
import { FONT_SIZES, LANGUAGES, useSettings, type FontSize, type Theme } from '../store/settings';
import { toast } from '../store/ui';

const THEMES: { id: Theme; label: string; icon: typeof Sun }[] = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'system', label: 'System', icon: Monitor },
];
const SIZES: { id: FontSize; label: string; shortLabel?: string }[] = [
  { id: 'sm', label: 'Small' },
  { id: 'md', label: 'Default' },
  { id: 'lg', label: 'Large' },
  { id: 'xl', label: 'Extra large', shortLabel: 'XL' },
];
const GOALS = [5, 10, 20, 30];

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { id: T; label: string; shortLabel?: string; icon?: typeof Sun }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-lg bg-hover p-1">
      {options.map((o) => (
        <button
          key={o.id}
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2 py-2 text-xs font-semibold transition-colors sm:py-1.5 sm:text-sm ${value === o.id ? 'bg-bg shadow-sm' : 'text-muted hover:text-fg'}`}
        >
          {o.icon && <o.icon className="size-4 shrink-0" aria-hidden="true" />}
          {o.shortLabel ? (
            <>
              <span className="sm:hidden">{o.shortLabel}</span>
              <span className="hidden sm:inline">{o.label}</span>
            </>
          ) : (
            o.label
          )}
        </button>
      ))}
    </div>
  );
}

export default function ProfilePage() {
  useDocumentMeta({
    title: 'Profile & Settings',
    noindex: true,
  });
  const settings = useSettings();
  const likes = useLibrary((s) => s.likes);
  const saved = useLibrary((s) => s.saved);
  const notes = useLibrary((s) => s.notes);
  const history = useLibrary((s) => s.history);
  const readDates = useLibrary((s) => s.readDates);
  const weeklyGoal = useLibrary((s) => s.weeklyGoal);
  const setWeeklyGoal = useLibrary((s) => s.setWeeklyGoal);
  const followed = useLibrary((s) => s.followed);
  const [confirm, setConfirm] = useState(false);

  const streak = useMemo(() => computeReadingStats(readDates), [readDates]);
  const goalPct = Math.min(100, Math.round((streak.thisWeekCount / weeklyGoal) * 100));
  const maxDay = Math.max(1, ...streak.last7Days.map((d) => d.count));

  const statusCounts = useMemo(() => {
    const counts = { to_read: 0, reading: 0, done: 0 };
    for (const id of Object.keys(saved)) {
      const st = notes[id]?.status ?? 'to_read';
      counts[st]++;
    }
    return counts;
  }, [saved, notes]);

  const topTopics = useMemo(() => {
    const counts = new Map<string, number>();
    const add = (topics: string[], w: number) =>
      topics.slice(0, 3).forEach((t) => counts.set(t, (counts.get(t) ?? 0) + w));
    Object.values(history).forEach((h) => add(h.topics, 1));
    Object.values(likes).forEach((h) => add(h.topics, 2));
    Object.values(saved).forEach((e) => add(e.paper.topics, 2));
    return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [history, likes, saved]);
  const max = topTopics[0]?.[1] ?? 1;

  const stats = [
    { label: 'Papers read', value: Object.keys(history).length },
    { label: 'Saved', value: Object.keys(saved).length },
    { label: 'Liked', value: Object.keys(likes).length },
    { label: 'Following', value: followed.length },
  ];

  const clear = () => {
    clearAllLocalData();
    useLibrary.getState().reset();
    settings.set({ theme: 'system', fontSize: 'md', language: 'en', readSize: 20 });
    setConfirm(false);
    toast('Local data cleared');
  };

  const section = 'border-t border-line px-4 py-5 md:px-0';
  return (
    <PageContainer className="max-w-[640px]">
      <header className="flex items-center gap-5 px-4 pb-5 pt-4 md:px-0 md:pt-0">
        <Avatar name="You Reader" size={80} />
        <div>
          <h1 className="text-xl font-bold">Your reading profile</h1>
          <p className="text-sm text-muted">Stored privately on this device. No account needed.</p>
        </div>
      </header>

      <dl className="grid grid-cols-2 gap-2 px-4 pb-5 text-center sm:grid-cols-4 md:px-0">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl bg-hover py-3">
            <dd className="text-xl font-bold tabular-nums">{s.value}</dd>
            <dt className="text-xs text-muted">{s.label}</dt>
          </div>
        ))}
      </dl>

      <section className={section} aria-labelledby="streak-h">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="streak-h" className="text-sm font-semibold">
            Reading streaks &amp; weekly goal
          </h2>
          <div className="flex items-center gap-1" role="group" aria-label="Weekly reading goal">
            {GOALS.map((g) => (
              <button
                key={g}
                onClick={() => setWeeklyGoal(g)}
                className={`rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums ${
                  weeklyGoal === g ? 'bg-fg text-bg' : 'bg-hover text-muted hover:text-fg'
                }`}
              >
                {g}/wk
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border border-line bg-surface p-3">
            <Flame className="mx-auto mb-1 size-5 text-orange-500" aria-hidden="true" />
            <p className="text-lg font-bold tabular-nums">{streak.currentStreak}d</p>
            <p className="text-[11px] text-muted">Current streak</p>
          </div>
          <div className="rounded-xl border border-line bg-surface p-3">
            <Trophy className="mx-auto mb-1 size-5 text-amber-500" aria-hidden="true" />
            <p className="text-lg font-bold tabular-nums">{streak.longestStreak}d</p>
            <p className="text-[11px] text-muted">Best streak</p>
          </div>
          <div className="rounded-xl border border-line bg-surface p-3">
            <Target className="mx-auto mb-1 size-5 text-accent" aria-hidden="true" />
            <p className="text-lg font-bold tabular-nums">
              {streak.thisWeekCount}/{weeklyGoal}
            </p>
            <p className="text-[11px] text-muted">This week</p>
          </div>
        </div>

        <div className="mt-3">
          <div className="mb-1 flex justify-between text-xs text-muted">
            <span>Weekly progress</span>
            <span className="font-semibold text-fg tabular-nums">{goalPct}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-hover">
            <div
              className="ig-gradient h-full rounded-full transition-all duration-300"
              style={{ width: `${goalPct}%` }}
            />
          </div>
        </div>

        <div className="mt-4 flex h-20 items-end gap-2" aria-label="Last 7 days reading activity">
          {streak.last7Days.map((d) => (
            <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
              <div className="flex h-12 w-full items-end">
                <div
                  className={`w-full rounded-t-md transition-all ${d.count > 0 ? 'ig-gradient' : 'bg-hover'}`}
                  style={{
                    height: d.count > 0 ? `${Math.max(20, (d.count / maxDay) * 100)}%` : '4px',
                  }}
                  title={`${d.date}: ${d.count} paper${d.count === 1 ? '' : 's'}`}
                />
              </div>
              <span className="text-[11px] text-muted">{d.label}</span>
            </div>
          ))}
        </div>

        <div className="mt-4 flex justify-between rounded-lg bg-hover px-3 py-2 text-xs text-muted">
          <span>
            To read: <b className="text-fg">{statusCounts.to_read}</b>
          </span>
          <span>
            Reading: <b className="text-fg">{statusCounts.reading}</b>
          </span>
          <span>
            Done: <b className="text-fg">{statusCounts.done}</b>
          </span>
        </div>
      </section>

      <section className={section} aria-labelledby="top-h">
        <h2 id="top-h" className="mb-3 text-sm font-semibold">
          Top topics
        </h2>
        {topTopics.length === 0 ? (
          <p className="text-sm text-muted">
            Read, like or save a few papers and your favourite topics will appear here.
          </p>
        ) : (
          <ul className="space-y-2">
            {topTopics.map(([t, n]) => (
              <li key={t}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="truncate">{t}</span>
                  <span className="text-muted tabular-nums">{n}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-hover">
                  <div
                    className="ig-gradient h-full rounded-full"
                    style={{ width: `${(n / max) * 100}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={`${section} space-y-5`} aria-labelledby="set-h">
        <h2 id="set-h" className="text-sm font-semibold">
          Settings
        </h2>
        <div>
          <p className="mb-2 text-sm text-muted">Theme</p>
          <Segmented
            label="Theme"
            options={THEMES}
            value={settings.theme}
            onChange={(theme) => settings.set({ theme })}
          />
        </div>
        <div>
          <p className="mb-2 text-sm text-muted">
            Font size <span className="text-fg">({FONT_SIZES[settings.fontSize]})</span>
          </p>
          <Segmented
            label="Font size"
            options={SIZES}
            value={settings.fontSize}
            onChange={(fontSize) => settings.set({ fontSize })}
          />
        </div>
        <div>
          <label htmlFor="lang" className="mb-2 block text-sm text-muted">
            Abstract language preference
          </label>
          <select
            id="lang"
            name="language"
            value={settings.language}
            onChange={(e) => settings.set({ language: e.target.value })}
            className="w-full rounded-lg border border-line bg-bg px-3 py-2.5 text-sm"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-xs text-muted">
            Sets your default side-by-side translation language and text-to-speech voice.
          </p>
        </div>
      </section>

      <section className={`${section} hidden md:block`} aria-labelledby="kb-h">
        <h2 id="kb-h" className="mb-2 text-sm font-semibold">
          Keyboard shortcuts
        </h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          {[
            ['J', 'Next paper'],
            ['K', 'Previous paper'],
            ['L', 'Like'],
            ['S', 'Save'],
          ].map(([k, d]) => (
            <div key={k} className="contents">
              <dt>
                <kbd className="rounded border border-line bg-hover px-2 py-0.5 text-xs font-semibold">
                  {k}
                </kbd>
              </dt>
              <dd className="text-muted">{d}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className={section} aria-labelledby="data-h">
        <h2 id="data-h" className="mb-2 text-sm font-semibold">
          Data
        </h2>
        <p className="mb-3 text-sm text-muted">
          Likes, saved papers, notes, highlights, streaks, and alerts live in your browser's
          localStorage.
        </p>
        <button
          onClick={() => setConfirm(true)}
          className="flex items-center gap-2 rounded-lg border border-like px-4 py-2 text-sm font-semibold text-like hover:bg-like/10"
        >
          <Trash2 className="size-4" aria-hidden="true" /> Clear all data
        </button>
      </section>

      <p className="px-4 py-4 text-xs text-muted md:px-0">
        Paper data: OpenAlex · arXiv · PubMed · bioRxiv · medRxiv · Crossref · DOAJ · HAL · PLOS ·
        Zenodo · ERIC · OSF · Semantic Scholar · Unpaywall. Researchgram is not affiliated with
        Instagram.
      </p>

      <Dialog open={confirm} onClose={() => setConfirm(false)} label="Confirm clear data">
        <div className="text-center text-sm">
          <h2 className="px-6 pt-6 text-base font-semibold">Clear all data?</h2>
          <p className="px-6 pb-6 pt-2 text-muted">
            This removes your likes, saved papers, folders, notes, streaks, and settings from this
            device.
          </p>
          <button
            onClick={clear}
            className="block w-full border-t border-line py-3 font-bold text-like hover:bg-hover"
          >
            Clear data
          </button>
          <button
            data-autofocus
            onClick={() => setConfirm(false)}
            className="block w-full border-t border-line py-3 hover:bg-hover"
          >
            Cancel
          </button>
        </div>
      </Dialog>
    </PageContainer>
  );
}
