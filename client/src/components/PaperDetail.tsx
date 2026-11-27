import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  BookOpenText,
  ChevronDown,
  ExternalLink,
  FileText,
  GraduationCap,
  Heart,
  Link2,
  MessageSquareText,
  Network,
  NotebookPen,
  Quote,
  Send,
  UserPlus,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDocumentMeta } from '../hooks/useMisc';
import { usePaperActions } from '../hooks/usePaperActions';
import { fetchPaper, fetchRelated } from '../lib/api';
import { fieldTheme } from '../lib/fields';
import { citationsLabel, firstAuthor, fullDate, hashtag, topicPath } from '../lib/format';
import { sourceLabel } from '../lib/sources';
import { copyText, paperLink } from '../lib/share';
import { useLibrary } from '../store/library';
import { toast } from '../store/ui';
import type { FullPaperText, Paper } from '../types/paper';
import {
  GlossaryAbstract,
  ListenButton,
  ReadModeButton,
  SimplifyPanel,
  TranslatePanel,
} from './AbstractTools';
import { Avatar } from './Avatar';
import { CitationGraphPanel } from './CitationGraph';
import { CitationModal } from './CitationModal';
import { FullPaperPanel } from './FullPaperPanel';
import { PaperChat } from './PaperChat';
import { PaperCover } from './PaperCover';
import { PaperNotes } from './PaperNotes';
import { PaperStudy } from './PaperStudy';
import { PaperTile } from './PaperTile';
import { QualityBadges, RetractionBanner } from './QualityBadges';
import { ErrorState } from './States';

const pill = 'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold';

type ToolkitTab = 'overview' | 'fulltext' | 'chat' | 'graph' | 'notes' | 'study';

function Related({ paper, modal }: { paper: Paper; modal: boolean }) {
  const q = useQuery({
    queryKey: ['related', paper.id],
    queryFn: ({ signal }) => fetchRelated(paper.id, signal),
    staleTime: 30 * 60_000,
    retry: 0,
  });
  if (q.isError) return null;
  return (
    <section aria-labelledby="related-h">
      <h2 id="related-h" className="mb-2 text-sm font-semibold">
        Related papers
      </h2>
      {q.isPending ? (
        <div className="grid grid-cols-3 gap-1" aria-busy="true">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="skeleton aspect-square" />
          ))}
        </div>
      ) : q.data.length === 0 ? (
        <p className="text-sm text-muted">No related papers found.</p>
      ) : (
        <div className="grid grid-cols-3 gap-1">
          {q.data.slice(0, 6).map((p) => (
            <PaperTile key={p.id} paper={p} plain={!modal} replace />
          ))}
        </div>
      )}
    </section>
  );
}

export function PaperDetail({
  id,
  initial,
  modal,
  onClose,
}: {
  id: string;
  initial?: Paper;
  modal: boolean;
  onClose?: () => void;
}) {
  const q = useQuery({
    queryKey: ['paper', id],
    queryFn: ({ signal }) => fetchPaper(id, signal),
    initialData: initial?.id === id ? initial : undefined,
    initialDataUpdatedAt: 0,
    staleTime: 10 * 60_000,
  });
  const paper = q.data;
  useDocumentMeta(
    paper
      ? {
          title: paper.title,
          description: paper.abstract.slice(0, 200),
          canonicalPath: !modal ? `/paper/${encodeURIComponent(paper.id)}` : undefined,
          jsonLd: !modal
            ? {
                '@context': 'https://schema.org',
                '@type': 'ScholarlyArticle',
                headline: paper.title,
                abstract: paper.abstract,
                url: `https://researchgram.vercel.app/paper/${encodeURIComponent(paper.id)}`,
                author: paper.authors.slice(0, 20).map((name) => ({ '@type': 'Person', name })),
                datePublished: paper.date ?? (paper.year ? String(paper.year) : undefined),
                isPartOf: { '@type': 'Periodical', name: paper.journal },
                identifier: paper.doi ? `https://doi.org/${paper.doi}` : paper.url,
                sameAs: paper.doi ? `https://doi.org/${paper.doi}` : paper.url,
              }
            : null,
        }
      : null,
  );
  const markRead = useLibrary((s) => s.markRead);
  useEffect(() => {
    if (paper) markRead(paper);
  }, [paper, markRead]);

  if (!paper) {
    if (q.isError) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />;
    return (
      <div className="p-6" aria-busy="true">
        <div className="skeleton aspect-square w-full max-w-md" />
        <div className="skeleton mt-4 h-6 w-3/4 rounded" />
        <div className="skeleton mt-2 h-4 w-full rounded" />
      </div>
    );
  }
  return <DetailBody key={paper.id} paper={paper} modal={modal} onClose={onClose} />;
}

function DetailBody({
  paper,
  modal,
  onClose,
}: {
  paper: Paper;
  modal: boolean;
  onClose?: () => void;
}) {
  const { liked, saved, like, likeOnly, save, share } = usePaperActions(paper);
  const [tab, setTab] = useState<ToolkitTab>('overview');
  const [showAllAuthors, setShowAllAuthors] = useState(false);
  const [citeOpen, setCiteOpen] = useState(false);
  const [customFullPaper, setCustomFullPaper] = useState<FullPaperText | null>(null);

  const followedAuthors = useLibrary((s) => s.followedAuthors);
  const followedJournals = useLibrary((s) => s.followedJournals);
  const toggleFollowAuthor = useLibrary((s) => s.toggleFollowAuthor);
  const toggleFollowJournal = useLibrary((s) => s.toggleFollowJournal);
  const noteCount = useLibrary(
    (s) => (s.notes[paper.id]?.text.trim() ? 1 : 0) + (s.notes[paper.id]?.highlights.length ?? 0),
  );

  const theme = fieldTheme(paper.field);
  const author = firstAuthor(paper);
  const authors = showAllAuthors ? paper.authors : paper.authors.slice(0, 10);
  const freePdf = paper.pdfUrl || paper.oaUrl;
  const journalFollowed = followedJournals.includes(paper.journal);

  const iconBtn = 'rounded-full p-2 hover:opacity-60';

  const toolkitTabs: { id: ToolkitTab; label: string; icon: typeof BookOpen; badge?: number }[] = [
    { id: 'overview', label: 'Overview', icon: BookOpen },
    { id: 'fulltext', label: 'Full Paper', icon: BookOpenText },
    { id: 'chat', label: 'Ask Paper', icon: MessageSquareText },
    { id: 'graph', label: 'Graph', icon: Network },
    { id: 'notes', label: 'Notes', icon: NotebookPen, badge: noteCount || undefined },
    { id: 'study', label: 'Study', icon: GraduationCap },
  ];

  return (
    <div
      className={
        modal
          ? 'flex h-full flex-col overflow-y-auto lg:h-[min(88vh,800px)] lg:flex-row lg:overflow-hidden'
          : 'flex flex-col lg:flex-row'
      }
    >
      {modal && onClose && (
        <div className="sticky top-0 z-20 flex shrink-0 items-center gap-2 border-b border-line bg-bg/95 px-2 py-1.5 pt-[max(0.375rem,env(safe-area-inset-top))] backdrop-blur lg:hidden">
          <button
            onClick={onClose}
            aria-label="Close paper"
            data-autofocus
            className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-hover active:scale-95"
          >
            <ArrowLeft className="size-5" />
          </button>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-semibold">{paper.title}</p>
            <p className="truncate text-[11px] text-muted">{sourceLabel(paper.source)}</p>
          </div>
          <button
            aria-label={saved ? 'Remove from saved' : 'Save'}
            aria-pressed={saved}
            onClick={save}
            className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-hover active:scale-95"
          >
            <Bookmark className={`size-5 ${saved ? 'fill-fg' : ''}`} />
          </button>
          <button
            aria-label="Share"
            onClick={share}
            className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-hover active:scale-95"
          >
            <Send className="size-5" />
          </button>
        </div>
      )}

      <div
        className={
          modal
            ? 'relative shrink-0 lg:flex lg:w-[46%] lg:items-center lg:justify-center lg:bg-neutral-950'
            : 'relative shrink-0 lg:w-[46%] lg:self-start'
        }
      >
        <div className="w-full" onDoubleClick={likeOnly}>
          <PaperCover paper={paper} className="aspect-[16/10] sm:aspect-[16/9] lg:aspect-square" />
        </div>
      </div>

      <div
        className={`min-w-0 flex-1 ${modal ? 'lg:overflow-y-auto' : ''} lg:border-l lg:border-line`}
      >
        <div
          className={`sticky z-10 border-b border-line bg-bg/95 backdrop-blur lg:top-0 ${
            modal
              ? 'top-[calc(3.25rem+env(safe-area-inset-top))]'
              : 'top-[calc(3rem+env(safe-area-inset-top))]'
          }`}
        >
          <div className="hidden items-center gap-3 px-4 py-3 lg:flex">
            <Avatar name={author} size={36} />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-sm font-semibold">
                {author}
                {paper.authors.length > 1 && ' et al.'}
              </p>
              <p className="truncate text-xs text-muted">
                {paper.institutions[0] ?? paper.journal}
              </p>
            </div>
            {modal && onClose && (
              <button
                onClick={onClose}
                aria-label="Close"
                className="rounded-full p-1.5 hover:bg-hover"
              >
                <X className="size-5" />
              </button>
            )}
          </div>

          <div
            role="tablist"
            aria-label="Research toolkit"
            className="no-scrollbar flex gap-1 overflow-x-auto px-3 py-2 lg:border-t lg:border-line lg:py-1.5"
          >
            {toolkitTabs.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(t.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors lg:px-2.5 lg:py-1.5 ${
                    active ? 'bg-fg text-bg' : 'text-muted hover:bg-hover hover:text-fg'
                  }`}
                >
                  <t.icon className="size-3.5" aria-hidden="true" />
                  {t.label}
                  {t.badge && (
                    <span
                      className={`rounded-full px-1.5 text-[10px] ${
                        active ? 'bg-bg/20 text-bg' : 'bg-accent/15 text-accent'
                      }`}
                    >
                      {t.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-5 px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-4 lg:pb-6">
          <RetractionBanner retracted={paper.retracted} />

          <div>
            <h1 className="text-lg font-bold leading-snug">{paper.title}</h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
              <span>{paper.journal}</span>
              {paper.journal && paper.journal !== 'Preprint / repository' && (
                <button
                  onClick={() => {
                    toggleFollowJournal(paper.journal);
                    toast(
                      journalFollowed
                        ? `Unfollowed ${paper.journal}`
                        : `Following ${paper.journal}`,
                    );
                  }}
                  className="font-semibold text-accent hover:underline"
                >
                  {journalFollowed ? 'Following venue' : '+ Follow venue'}
                </button>
              )}
              {paper.date && <span>· {fullDate(paper.date)}</span>}
              <span>· {theme.label}</span>
              <span>· via {sourceLabel(paper.source)}</span>
            </div>
            <div className="mt-2">
              <QualityBadges paper={paper} />
            </div>
          </div>

          <div className="-ml-2 flex items-center">
            <button
              aria-label={liked ? 'Unlike' : 'Like'}
              aria-pressed={liked}
              onClick={like}
              className={iconBtn}
            >
              <Heart className={`size-6 ${liked ? 'fill-like text-like' : ''}`} />
            </button>
            <button aria-label="Share" onClick={share} className={iconBtn}>
              <Send className="size-6" />
            </button>
            <button
              aria-label="Copy link"
              onClick={() => void copyText(paperLink(paper), 'Link copied')}
              className={iconBtn}
            >
              <Link2 className="size-6" />
            </button>
            <button
              aria-label={saved ? 'Remove from saved' : 'Save'}
              aria-pressed={saved}
              onClick={save}
              className={`${iconBtn} ml-auto`}
            >
              <Bookmark className={`size-6 ${saved ? 'fill-fg' : ''}`} />
            </button>
          </div>
          <p className="-mt-3 text-sm font-semibold">{citationsLabel(paper)}</p>

          {tab === 'overview' && (
            <>
              {paper.tldr && (
                <p className="flex items-start gap-2 rounded-lg bg-accent/10 px-3 py-2 text-sm">
                  <span className="mt-px shrink-0 rounded bg-accent px-1.5 py-0.5 text-[11px] font-extrabold leading-none text-bg">
                    TL;DR
                  </span>
                  <span>{paper.tldr}</span>
                </p>
              )}

              <section aria-labelledby="abs-h" className="space-y-3">
                <GlossaryAbstract paper={paper} />
                <div className="flex flex-wrap items-start gap-2">
                  <button
                    type="button"
                    onClick={() => setTab('fulltext')}
                    className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-semibold text-accent hover:bg-accent/20"
                  >
                    <BookOpenText className="size-4" aria-hidden="true" /> Read full paper
                  </button>
                  <ListenButton paper={paper} />
                  <ReadModeButton paper={paper} fullPaper={customFullPaper} />
                </div>
                <SimplifyPanel paper={paper} customFullText={customFullPaper?.fullText} />
                <TranslatePanel paper={paper} />
              </section>

              <div className="flex flex-wrap gap-2">
                {freePdf && (
                  <a
                    href={freePdf}
                    target="_blank"
                    rel="noreferrer noopener"
                    className={`${pill} bg-emerald-600 text-white hover:bg-emerald-700`}
                  >
                    <FileText className="size-4" aria-hidden="true" /> Free PDF
                  </a>
                )}
                {paper.doi && (
                  <a
                    href={`https://doi.org/${paper.doi}`}
                    target="_blank"
                    rel="noreferrer noopener"
                    className={`${pill} bg-hover hover:bg-line`}
                  >
                    <ExternalLink className="size-4" aria-hidden="true" /> Open DOI
                  </a>
                )}
                <button
                  onClick={() => setCiteOpen(true)}
                  className={`${pill} bg-accent text-bg hover:opacity-90`}
                >
                  <Quote className="size-4" aria-hidden="true" /> Cite &amp; Export
                </button>
              </div>

              {paper.topics.length > 0 && (
                <p className="flex flex-wrap gap-x-2 gap-y-1 text-sm text-accent">
                  {paper.topics.map((t) => (
                    <Link key={t} to={topicPath(t)} className="hover:underline">
                      {hashtag(t)}
                    </Link>
                  ))}
                </p>
              )}

              <section aria-labelledby="auth-h">
                <h2 id="auth-h" className="mb-1.5 text-sm font-semibold">
                  Authors ({paper.authors.length})
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {authors.map((name) => {
                    const following = followedAuthors.includes(name);
                    return (
                      <button
                        key={name}
                        type="button"
                        onClick={() => {
                          toggleFollowAuthor(name);
                          toast(following ? `Unfollowed ${name}` : `Following ${name}`);
                        }}
                        aria-pressed={following}
                        title={following ? `Unfollow ${name}` : `Follow ${name} for alerts`}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors ${
                          following
                            ? 'border-accent bg-accent/10 font-semibold text-accent'
                            : 'border-line bg-surface hover:bg-hover'
                        }`}
                      >
                        <UserPlus className="size-3" aria-hidden="true" />
                        {name}
                      </button>
                    );
                  })}
                </div>
                {paper.authors.length > 10 && (
                  <button
                    onClick={() => setShowAllAuthors((v) => !v)}
                    className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-accent"
                  >
                    {showAllAuthors ? 'Show fewer' : `Show all ${paper.authors.length}`}{' '}
                    <ChevronDown className={`size-3.5 ${showAllAuthors ? 'rotate-180' : ''}`} />
                  </button>
                )}
                {paper.institutions.length > 0 && (
                  <p className="mt-2 text-xs text-muted">{paper.institutions.join(' · ')}</p>
                )}
                {paper.doi && (
                  <p className="mt-1.5 break-all text-xs text-muted">DOI: {paper.doi}</p>
                )}
              </section>

              <Related paper={paper} modal={modal} />
            </>
          )}

          {tab === 'fulltext' && (
            <FullPaperPanel
              paper={paper}
              customFullPaper={customFullPaper}
              onCustomFullPaper={setCustomFullPaper}
            />
          )}
          {tab === 'chat' && <PaperChat paper={paper} customFullText={customFullPaper?.fullText} />}
          {tab === 'graph' && <CitationGraphPanel paper={paper} />}
          {tab === 'notes' && <PaperNotes paper={paper} />}
          {tab === 'study' && (
            <PaperStudy paper={paper} customFullText={customFullPaper?.fullText} />
          )}
        </div>
      </div>

      <CitationModal paper={paper} open={citeOpen} onClose={() => setCiteOpen(false)} />
    </div>
  );
}
