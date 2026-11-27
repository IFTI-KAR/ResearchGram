import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Bookmark, ChevronLeft, ChevronRight, Heart, Send, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchFeed } from '../lib/api';
import { fieldTheme } from '../lib/fields';
import { citationsLabel, firstAuthor, relativeDate } from '../lib/format';
import { useOpenPaper } from '../hooks/useOpenPaper';
import { usePaperActions } from '../hooks/usePaperActions';
import { useUi } from '../store/ui';
import type { Paper } from '../types/paper';
import { Dialog } from './Dialog';

const SLIDE_MS = 8000;

export function StoryViewer() {
  const field = useUi((s) => s.storyOpen);
  const close = useCallback(() => useUi.getState().openStory(null), []);
  return (
    <Dialog open={!!field} onClose={close} label="Story viewer" variant="full">
      {field && <StoryBody key={field} field={field} onClose={close} />}
    </Dialog>
  );
}

function StoryBody({ field, onClose }: { field: string; onClose: () => void }) {
  const theme = fieldTheme(field);
  const q = useQuery({
    queryKey: ['story', field],
    queryFn: ({ signal }) =>
      fetchFeed(
        { topics: [field], sort: 'trending', source: 'openalex', limit: 9 },
        null,
        signal,
      ).then((r) => r.papers.slice(0, 8)),
    staleTime: 10 * 60_000,
  });
  const slides = q.data ?? [];
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const progressRef = useRef(0);
  const [paused, setPaused] = useState(false);
  const downAt = useRef(0);

  const next = useCallback(() => {
    progressRef.current = 0;
    if (index >= slides.length - 1) onClose();
    else {
      setIndex(index + 1);
      setProgress(0);
    }
  }, [index, slides.length, onClose]);
  const prev = useCallback(() => {
    progressRef.current = 0;
    setIndex(Math.max(0, index - 1));
    setProgress(0);
  }, [index]);

  useEffect(() => {
    if (!slides.length || paused) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(100, now - last);
      last = now;
      const p = Math.min(1, progressRef.current + dt / SLIDE_MS);
      progressRef.current = p;
      setProgress(p);
      if (p >= 1) {
        next();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [slides.length, paused, index, next]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') next();
      if (e.key === 'ArrowLeft') prev();
      if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, prev]);

  const onZoneDown = () => {
    downAt.current = Date.now();
    setPaused(true);
  };
  const onZoneUp = (dir: 'prev' | 'next') => {
    setPaused(false);
    if (Date.now() - downAt.current < 250) {
      if (dir === 'next') next();
      else prev();
    }
  };

  const paper = slides[index];

  return (
    <div className="relative flex h-full items-center justify-center bg-neutral-950">
      <button
        aria-label="Close stories"
        onClick={onClose}
        className="absolute right-4 top-4 z-20 hidden rounded-full p-2 text-white hover:bg-white/10 md:block"
      >
        <X className="size-7" />
      </button>
      <button
        aria-label="Previous story"
        onClick={prev}
        disabled={index === 0}
        className="mr-4 hidden rounded-full bg-white/15 p-2 text-white hover:bg-white/25 disabled:opacity-30 md:block"
      >
        <ChevronLeft className="size-6" />
      </button>

      <div
        className="relative h-full w-full max-w-[460px] overflow-hidden text-white md:h-[min(94vh,860px)] md:rounded-xl"
        style={{ background: `linear-gradient(160deg, ${theme.from}, ${theme.to})` }}
      >
        <div className="absolute inset-x-0 top-0 z-10 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <div
            className="flex gap-1"
            role="progressbar"
            aria-label="Story progress"
            aria-valuemin={0}
            aria-valuemax={slides.length || 1}
            aria-valuenow={index + 1}
          >
            {(slides.length ? slides : [null]).map((_, i) => (
              <span key={i} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/35">
                <span
                  className="block h-full bg-white"
                  style={{ width: `${i < index ? 100 : i === index ? progress * 100 : 0}%` }}
                />
              </span>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2.5">
            <span className="ig-gradient rounded-full p-[2px]">
              <span className="grid size-9 place-items-center rounded-full bg-black/60">
                <theme.icon className="size-5" aria-hidden="true" />
              </span>
            </span>
            <div className="leading-tight">
              <p className="text-sm font-semibold">{theme.label}</p>
              <p className="text-xs text-white/80">
                Top recent papers{paper?.date ? ` · ${relativeDate(paper.date)}` : ''}
              </p>
            </div>
            <button
              aria-label="Close stories"
              onClick={onClose}
              className="ml-auto rounded-full p-2 hover:bg-white/10 md:hidden"
            >
              <X className="size-6" />
            </button>
          </div>
        </div>

        {q.isPending && (
          <div className="grid h-full place-items-center" role="status">
            <div
              className="size-8 animate-spin rounded-full border-2 border-white/30 border-t-white"
              aria-label="Loading stories"
            />
          </div>
        )}
        {q.isError && (
          <div className="grid h-full place-items-center px-8 text-center" role="alert">
            <div>
              <p className="font-semibold">Couldn't load stories</p>
              <p className="mt-1 text-sm text-white/80">{q.error.message}</p>
              <button
                onClick={() => void q.refetch()}
                className="mt-4 rounded-lg bg-white px-4 py-1.5 text-sm font-semibold text-black"
              >
                Try again
              </button>
            </div>
          </div>
        )}
        {q.isSuccess && slides.length === 0 && (
          <p className="grid h-full place-items-center">No stories right now.</p>
        )}

        <AnimatePresence mode="wait" initial={false}>
          {paper && <Slide key={paper.id} paper={paper} onOpen={onClose} />}
        </AnimatePresence>

        {paper && (
          <>
            <button
              aria-label="Previous paper"
              className="absolute bottom-40 left-0 top-28 z-10 w-1/3 cursor-w-resize touch-manipulation"
              onPointerDown={onZoneDown}
              onPointerUp={() => onZoneUp('prev')}
              onPointerLeave={() => setPaused(false)}
              onKeyDown={(e) => e.key === 'Enter' && prev()}
            />
            <button
              aria-label="Next paper"
              className="absolute bottom-40 right-0 top-28 z-10 w-2/3 cursor-e-resize touch-manipulation"
              onPointerDown={onZoneDown}
              onPointerUp={() => onZoneUp('next')}
              onPointerLeave={() => setPaused(false)}
              onKeyDown={(e) => e.key === 'Enter' && next()}
            />
          </>
        )}
      </div>

      <button
        aria-label="Next story"
        onClick={next}
        className="ml-4 hidden rounded-full bg-white/15 p-2 text-white hover:bg-white/25 md:block"
      >
        <ChevronRight className="size-6" />
      </button>
    </div>
  );
}

function Slide({ paper, onOpen }: { paper: Paper; onOpen: () => void }) {
  const { liked, saved, like, save, share } = usePaperActions(paper);
  const openPaper = useOpenPaper();
  const excerpt =
    paper.abstract.length > 360
      ? `${paper.abstract.slice(0, 360).replace(/\s+\S*$/, '')}…`
      : paper.abstract;
  const ib = 'relative z-20 rounded-full p-2.5 hover:bg-white/15';
  return (
    <motion.div
      className="absolute inset-0 flex flex-col justify-center gap-4 px-6 pb-36 pt-28"
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -24 }}
      transition={{ duration: 0.2 }}
    >
      <h2 className="line-clamp-6 text-[1.4rem] font-extrabold leading-[1.12] tracking-tight [text-wrap:balance] sm:text-[1.7rem]">
        {paper.title}
      </h2>
      <p className="text-sm font-medium text-white/85">
        {firstAuthor(paper)}
        {paper.authors.length > 1 && ' et al.'} · {paper.journal}
      </p>
      <p className="line-clamp-[8] text-[15px] leading-relaxed text-white/95">{excerpt}</p>
      <p className="w-fit rounded-full bg-black/30 px-3 py-1 text-xs font-semibold">
        {citationsLabel(paper)}
      </p>

      <div className="absolute inset-x-0 bottom-0 z-20 flex items-center gap-1 px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <button
          onClick={() => {
            onOpen();
            openPaper(paper);
          }}
          className="mr-auto rounded-lg bg-white px-4 py-2 text-sm font-bold text-black hover:bg-white/90"
        >
          Read abstract
        </button>
        <button
          aria-label={liked ? 'Unlike' : 'Like'}
          aria-pressed={liked}
          onClick={like}
          className={ib}
        >
          <Heart className={`size-6 ${liked ? 'fill-rose-500 text-rose-500' : ''}`} />
        </button>
        <button aria-label="Share" onClick={share} className={ib}>
          <Send className="size-6" />
        </button>
        <button
          aria-label={saved ? 'Remove from saved' : 'Save'}
          aria-pressed={saved}
          onClick={save}
          className={ib}
        >
          <Bookmark className={`size-6 ${saved ? 'fill-white' : ''}`} />
        </button>
      </div>
    </motion.div>
  );
}
