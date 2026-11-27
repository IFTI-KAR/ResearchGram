import { AnimatePresence, motion } from 'framer-motion';
import {
  Bookmark,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Quote,
  Send,
  Sparkles,
} from 'lucide-react';
import { memo, useCallback, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useModalState } from '../hooks/useOpenPaper';
import { usePaperActions } from '../hooks/usePaperActions';
import {
  citationsLabel,
  firstAuthor,
  fullDate,
  hashtag,
  paperPath,
  relativeDate,
  topicPath,
} from '../lib/format';
import { useLibrary } from '../store/library';
import type { Paper } from '../types/paper';
import { ListenButton, ReadModeButton, SimplifyPanel } from './AbstractTools';
import { Avatar } from './Avatar';
import { CitationModal } from './CitationModal';
import { PaperCover } from './PaperCover';
import { PostMenu } from './PostMenu';
import { QualityBadges } from './QualityBadges';

const PREVIEW_CHARS = 118;

function previewText(abstract: string, nameLen: number): { text: string; truncated: boolean } {
  const budget = Math.max(60, PREVIEW_CHARS - nameLen);
  if (abstract.length <= budget) return { text: abstract, truncated: false };
  const cut = abstract.slice(0, budget);
  return {
    text: cut.slice(0, Math.max(cut.lastIndexOf(' '), 30)).replace(/[\s,;:.-]+$/, ''),
    truncated: true,
  };
}

export const PostCard = memo(function PostCard({ paper, index }: { paper: Paper; index: number }) {
  const { liked, saved, like, likeOnly, save, share } = usePaperActions(paper);
  const markRead = useLibrary((s) => s.markRead);
  const modalState = useModalState();
  const [expanded, setExpanded] = useState(false);
  const [simplifyOpen, setSimplifyOpen] = useState(false);
  const [citeOpen, setCiteOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [burst, setBurst] = useState(0);
  const lastTap = useRef(0);
  const burstTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const author = firstAuthor(paper);
  const etAl = paper.authors.length > 1;
  const institution = paper.institutions[0];
  const rel = relativeDate(paper.date);
  const { text: preview, truncated } = previewText(paper.abstract, author.length + (etAl ? 6 : 0));

  const onCoverTap = useCallback(() => {
    const now = Date.now();
    if (now - lastTap.current < 320) {
      lastTap.current = 0;
      likeOnly();
      setBurst((b) => b + 1);
      clearTimeout(burstTimer.current);
      burstTimer.current = setTimeout(() => setBurst(0), 800);
    } else lastTap.current = now;
  }, [likeOnly]);

  const expand = () => {
    setExpanded(true);
    markRead(paper);
  };

  const iconBtn = 'rounded-full p-2 transition-opacity hover:opacity-60';

  return (
    <article
      data-feed-index={index}
      data-paper-id={paper.id}
      aria-label={paper.title}
      className="border-b border-line pb-3 md:mb-3"
    >
      <header className="flex items-center gap-3 px-3 py-2.5 md:px-1">
        <Avatar name={author} size={34} />
        <div className="min-w-0 flex-1 leading-tight">
          <div className="flex items-center gap-1 text-sm">
            <span className="max-w-[60%] shrink-0 truncate font-semibold">{author}</span>
            {institution && <span className="min-w-0 truncate text-muted">· {institution}</span>}
            {rel && <span className="shrink-0 text-muted">• {rel}</span>}
          </div>
          <div className="truncate text-xs text-muted">{paper.journal}</div>
        </div>
        <button
          aria-label="More options"
          aria-haspopup="dialog"
          onClick={() => setMenu(true)}
          className={iconBtn}
        >
          <MoreHorizontal className="size-5" />
        </button>
      </header>

      <div
        className="relative cursor-pointer select-none touch-manipulation md:overflow-hidden md:rounded-sm md:border md:border-line"
        onClick={onCoverTap}
        role="img"
        aria-label={`Cover: ${paper.title}. Double-tap to like.`}
      >
        <PaperCover paper={paper} />
        <AnimatePresence>
          {burst > 0 && (
            <motion.div
              key={burst}
              className="pointer-events-none absolute inset-0 grid place-items-center"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: [0, 1.3, 1], opacity: [0, 1, 1] }}
              exit={{ scale: 1.25, opacity: 0 }}
              transition={{ duration: 0.45, times: [0, 0.6, 1] }}
            >
              <Heart className="size-28 fill-white text-white drop-shadow-xl" />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="flex items-center px-1 pt-1 md:px-0">
        <motion.button
          aria-label={liked ? 'Unlike' : 'Like'}
          aria-pressed={liked}
          onClick={like}
          className={iconBtn}
          animate={liked ? { scale: [1, 1.4, 0.92, 1] } : { scale: 1 }}
          transition={{ duration: 0.38 }}
        >
          <Heart className={`size-6 ${liked ? 'fill-like text-like' : ''}`} />
        </motion.button>
        <button
          aria-label={expanded ? 'Collapse abstract' : 'Read abstract'}
          aria-expanded={expanded}
          onClick={() => (expanded ? setExpanded(false) : expand())}
          className={iconBtn}
        >
          <MessageCircle className="size-6 -scale-x-100" />
        </button>
        <button aria-label="Share" onClick={share} className={iconBtn}>
          <Send className="size-6" />
        </button>
        <button
          aria-label={simplifyOpen ? 'Hide AI Simplify' : 'AI Simplify'}
          aria-expanded={simplifyOpen}
          title="AI Simplify (ELI5 / Student / Expert)"
          onClick={() => {
            setSimplifyOpen((v) => !v);
            markRead(paper);
          }}
          className={`${iconBtn} ${simplifyOpen ? 'text-accent' : ''}`}
        >
          <Sparkles className="size-6" />
        </button>
        <button
          aria-label="Cite and export"
          title="Cite & Export"
          onClick={() => setCiteOpen(true)}
          className={iconBtn}
        >
          <Quote className="size-6" />
        </button>
        <motion.button
          aria-label={saved ? 'Remove from saved' : 'Save'}
          aria-pressed={saved}
          onClick={save}
          className={`${iconBtn} ml-auto`}
          animate={saved ? { y: [0, -7, 2, 0], scale: [1, 1.15, 0.95, 1] } : { y: 0, scale: 1 }}
          transition={{ duration: 0.4 }}
        >
          <Bookmark className={`size-6 ${saved ? 'fill-fg' : ''}`} />
        </motion.button>
      </div>

      <div className="space-y-1.5 px-3 text-sm md:px-1">
        {simplifyOpen && <SimplifyPanel paper={paper} autoRun hideTrigger />}
        <p className="font-semibold">
          {citationsLabel(paper)}
          {liked && <span className="font-normal text-muted"> · You liked this</span>}
        </p>

        <QualityBadges paper={paper} compact />

        {paper.tldr && (
          <p className="flex items-start gap-2 rounded-lg bg-accent/10 px-2.5 py-1.5">
            <span className="mt-px shrink-0 rounded bg-accent px-1.5 py-0.5 text-[11px] font-extrabold leading-none text-bg">
              TL;DR
            </span>
            <span>{paper.tldr}</span>
          </p>
        )}

        <div>
          <AnimatePresence initial={false} mode="wait">
            {expanded ? (
              <motion.div
                key="full"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.25, ease: 'easeOut' }}
                className="overflow-hidden"
              >
                <p className="leading-relaxed">
                  <span className="font-semibold">{author}</span>
                  {etAl && ' et al.'} {paper.abstract}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <ListenButton paper={paper} />
                  <ReadModeButton paper={paper} />
                  <button
                    onClick={() => setExpanded(false)}
                    className="px-1 text-xs font-semibold text-muted hover:text-fg"
                  >
                    Show less
                  </button>
                </div>
              </motion.div>
            ) : (
              <motion.p
                key="short"
                initial={false}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.1 }}
                className="line-clamp-3"
              >
                <span className="font-semibold">{author}</span>
                {etAl && ' et al.'} {preview}
                {truncated && (
                  <>
                    {'… '}
                    <button
                      onClick={expand}
                      className="text-muted hover:text-fg"
                      aria-label="Show full abstract"
                    >
                      more
                    </button>
                  </>
                )}
              </motion.p>
            )}
          </AnimatePresence>
        </div>

        {paper.topics.length > 0 && (
          <p className="flex flex-wrap gap-x-2 text-accent">
            {paper.topics.slice(0, 4).map((t) => (
              <Link key={t} to={topicPath(t)} className="hover:underline">
                {hashtag(t)}
              </Link>
            ))}
          </p>
        )}

        <Link
          to={paperPath(paper.id)}
          state={modalState(paper)}
          onClick={() => markRead(paper)}
          className="block text-muted hover:text-fg"
        >
          View all details
        </Link>
        {paper.date && <p className="pt-0.5 text-[11px] text-muted">{fullDate(paper.date)}</p>}
      </div>
      <PostMenu
        paper={paper}
        open={menu}
        onClose={() => setMenu(false)}
        onCite={() => setCiteOpen(true)}
      />
      <CitationModal paper={paper} open={citeOpen} onClose={() => setCiteOpen(false)} />
    </article>
  );
});
