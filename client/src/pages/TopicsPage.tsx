import { Bell, BookMarked, KeyRound, Plus, UserCheck, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DigestModal } from '../components/DigestModal';
import { FollowButton } from '../components/FollowButton';
import { PageContainer } from '../components/Layout';
import { useDocumentMeta } from '../hooks/useMisc';
import { fieldTheme, isField, STORY_FIELDS, topicLabel } from '../lib/fields';
import { hashtag, topicPath } from '../lib/format';
import { SOURCE_LIST } from '../lib/sources';
import { useLibrary } from '../store/library';
import { toast } from '../store/ui';

type AlertKind = 'topic' | 'author' | 'journal' | 'keyword';

export default function TopicsPage() {
  useDocumentMeta({
    title: 'Research Fields, Topics & Keyword Alerts',
    description:
      'Browse scientific disciplines and follow topics, authors, journals, and keywords for live paper alerts and weekly research digests.',
    canonicalPath: '/topics',
  });
  const followed = useLibrary((s) => s.followed);
  const followedAuthors = useLibrary((s) => s.followedAuthors);
  const followedJournals = useLibrary((s) => s.followedJournals);
  const followedKeywords = useLibrary((s) => s.followedKeywords);
  const toggleTopic = useLibrary((s) => s.toggleFollow);
  const toggleAuthor = useLibrary((s) => s.toggleFollowAuthor);
  const toggleJournal = useLibrary((s) => s.toggleFollowJournal);
  const toggleKeyword = useLibrary((s) => s.toggleFollowKeyword);

  const [kind, setKind] = useState<AlertKind>('keyword');
  const [value, setValue] = useState('');
  const [digestOpen, setDigestOpen] = useState(false);

  const freeTopics = followed.filter((k) => !isField(k));

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = value.trim();
    if (clean.length < 2) return;
    if (kind === 'topic' && !followed.includes(clean)) toggleTopic(clean);
    if (kind === 'author' && !followedAuthors.includes(clean)) toggleAuthor(clean);
    if (kind === 'journal' && !followedJournals.includes(clean)) toggleJournal(clean);
    if (kind === 'keyword' && !followedKeywords.includes(clean)) toggleKeyword(clean);
    toast(`Alert added for ${kind}: ${clean}`);
    setValue('');
  };

  const placeholder: Record<AlertKind, string> = {
    keyword: 'Add keyword alert (e.g. retrieval augmented generation)…',
    author: 'Follow an author (e.g. Yoshua Bengio)…',
    journal: 'Follow a journal (e.g. Nature Medicine)…',
    topic: 'Follow a custom topic (e.g. oncology)…',
  };

  return (
    <PageContainer>
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-3 md:px-0 md:pt-0">
        <div>
          <h1 className="text-xl font-bold">Topics &amp; Alerts</h1>
          <p className="text-xs text-muted">
            Follow fields, authors, journals, and keywords to power “New for you” and digests.
          </p>
        </div>
        <button
          onClick={() => setDigestOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-bg hover:opacity-90"
        >
          <Bell className="size-4" aria-hidden="true" /> Weekly Digest
        </button>
      </div>

      <form onSubmit={add} className="space-y-2 px-3 pb-5 md:px-0">
        <div role="radiogroup" aria-label="Alert type" className="flex flex-wrap gap-1.5">
          {(
            [
              ['keyword', 'Keyword'],
              ['author', 'Author'],
              ['journal', 'Journal'],
              ['topic', 'Topic'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={kind === id}
              onClick={() => setKind(id)}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                kind === id ? 'bg-fg text-bg' : 'bg-hover text-muted hover:text-fg'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            id="custom-topic"
            name="topic"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            maxLength={80}
            aria-label={placeholder[kind]}
            placeholder={placeholder[kind]}
            className="min-w-0 flex-1 rounded-lg bg-hover px-3 py-2.5 text-sm outline-none placeholder:text-muted focus:ring-2 focus:ring-accent"
          />
          <button
            type="submit"
            disabled={value.trim().length < 2}
            className="flex items-center gap-1.5 rounded-lg bg-accent px-4 text-sm font-semibold text-bg disabled:opacity-40"
          >
            <Plus className="size-4" aria-hidden="true" /> Follow
          </button>
        </div>
      </form>

      {(followedAuthors.length > 0 ||
        followedJournals.length > 0 ||
        followedKeywords.length > 0 ||
        freeTopics.length > 0) && (
        <section className="space-y-3 px-3 pb-6 md:px-0" aria-labelledby="alerts-h">
          <h2 id="alerts-h" className="text-sm font-semibold text-muted">
            Your active alerts
          </h2>

          {followedAuthors.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
                <UserCheck className="size-3.5" /> Authors:
              </span>
              {followedAuthors.map((a) => (
                <span
                  key={a}
                  className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 text-xs"
                >
                  {a}
                  <button
                    aria-label={`Unfollow ${a}`}
                    onClick={() => toggleAuthor(a)}
                    className="text-muted hover:text-fg"
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {followedJournals.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
                <BookMarked className="size-3.5" /> Journals:
              </span>
              {followedJournals.map((j) => (
                <span
                  key={j}
                  className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 text-xs"
                >
                  {j}
                  <button
                    aria-label={`Unfollow ${j}`}
                    onClick={() => toggleJournal(j)}
                    className="text-muted hover:text-fg"
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {followedKeywords.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
                <KeyRound className="size-3.5" /> Keywords:
              </span>
              {followedKeywords.map((k) => (
                <span
                  key={k}
                  className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 text-xs"
                >
                  {k}
                  <button
                    aria-label={`Remove keyword ${k}`}
                    onClick={() => toggleKeyword(k)}
                    className="text-muted hover:text-fg"
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {freeTopics.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {freeTopics.map((k) => (
                <span
                  key={k}
                  className="flex items-center gap-2 rounded-full border border-line py-1 pl-3 pr-1 text-sm"
                >
                  <Link to={topicPath(k)} className="font-medium text-accent hover:underline">
                    {hashtag(k)}
                  </Link>
                  <FollowButton topic={k} size="sm" />
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      <ul className="grid grid-cols-2 gap-3 px-3 pb-6 sm:grid-cols-3 md:px-0">
        {STORY_FIELDS.map((slug) => {
          const t = fieldTheme(slug);
          return (
            <li key={slug} className="overflow-hidden rounded-xl border border-line">
              <Link
                to={`/topic/${slug}`}
                className="relative flex aspect-[4/3] flex-col justify-end p-3 text-white"
                style={{ background: `linear-gradient(135deg, ${t.from}, ${t.to})` }}
                aria-label={`${t.label} papers`}
              >
                <t.icon className="absolute right-3 top-3 size-8 opacity-90" aria-hidden="true" />
                <span className="text-lg font-extrabold leading-tight">{t.label}</span>
                <span className="text-xs text-white/85">{hashtag(topicLabel(slug))}</span>
              </Link>
              <div className="flex justify-center p-2">
                <FollowButton topic={slug} size="sm" />
              </div>
            </li>
          );
        })}
      </ul>

      <section
        className="space-y-3 border-t border-line px-3 pb-8 pt-5 md:px-0"
        aria-labelledby="sources-dir-h"
      >
        <div>
          <h2 id="sources-dir-h" className="text-base font-bold">
            Browse All 37 Academic Sources
          </h2>
          <p className="text-xs text-muted">
            Jump straight into live papers from major publishers, preprint servers, and scholarly
            databases.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {SOURCE_LIST.map((s) => (
            <Link
              key={s.id}
              to={`/source/${s.id}`}
              className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium hover:border-accent/50 hover:text-accent"
            >
              {s.label}
            </Link>
          ))}
        </div>
      </section>

      <DigestModal open={digestOpen} onClose={() => setDigestOpen(false)} />
    </PageContainer>
  );
}
