import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  BookOpenText,
  Check,
  ChevronDown,
  Copy,
  Database,
  ExternalLink,
  Highlighter,
  Languages,
  Loader2,
  Minus,
  Plus,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTts } from '../hooks/useTts';
import { requestGlossary, requestSimplify, requestTranslation } from '../lib/api';
import { copyText } from '../lib/share';
import { useLibrary } from '../store/library';
import { LANGUAGES, useSettings } from '../store/settings';
import { toast } from '../store/ui';
import type { FullPaperText, GlossaryResult, Paper, TranslateResult } from '../types/paper';
import { Dialog } from './Dialog';

const btn =
  'inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-xs font-semibold hover:bg-hover disabled:opacity-50';

export function ListenButton({ paper }: { paper: Paper }) {
  const { speaking, toggle, supported } = useTts(paper.id, `${paper.title}. ${paper.abstract}`);
  if (!supported) return null;
  return (
    <button
      onClick={toggle}
      className={btn}
      aria-pressed={speaking}
      aria-label={speaking ? 'Stop listening' : 'Listen to abstract'}
    >
      {speaking ? (
        <Square className="size-3.5 fill-current" aria-hidden="true" />
      ) : (
        <Volume2 className="size-4" aria-hidden="true" />
      )}
      {speaking ? 'Stop' : 'Listen'}
    </button>
  );
}

export function ReadModeButton({
  paper,
  fullPaper,
}: {
  paper: Paper;
  fullPaper?: FullPaperText | null;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className={btn}>
        <BookOpenText className="size-4" aria-hidden="true" /> Read mode
      </button>
      <ReadMode paper={paper} fullPaper={fullPaper} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function ReadMode({
  paper,
  fullPaper,
  open,
  onClose,
}: {
  paper: Paper;
  fullPaper?: FullPaperText | null;
  open: boolean;
  onClose: () => void;
}) {
  const size = useSettings((s) => s.readSize);
  const set = useSettings((s) => s.set);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      label="Read mode"
      variant="full"
      className="!bg-[#faf8f3] !text-neutral-900 dark:!bg-[#16140f] dark:!text-neutral-100"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-2 border-b border-black/10 px-4 py-3 dark:border-white/10">
          <div className="flex items-center gap-1" role="group" aria-label="Text size">
            <button
              aria-label="Decrease text size"
              onClick={() => set({ readSize: Math.max(14, size - 2) })}
              className="rounded-full p-2 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <Minus className="size-5" />
            </button>
            <span className="w-10 text-center text-sm tabular-nums">{size}px</span>
            <button
              aria-label="Increase text size"
              onClick={() => set({ readSize: Math.min(36, size + 2) })}
              className="rounded-full p-2 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <Plus className="size-5" />
            </button>
          </div>
          <div className="flex items-center gap-2">
            <ListenButton paper={paper} />
            <button
              aria-label="Close read mode"
              onClick={onClose}
              data-autofocus
              className="rounded-full p-2 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="size-6" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-10">
          <article
            className="mx-auto max-w-[38em] font-serif"
            style={{ fontSize: size, lineHeight: 1.7 }}
          >
            <h1 className="mb-3 font-bold leading-tight" style={{ fontSize: size * 1.6 }}>
              {paper.title}
            </h1>
            <p className="mb-8 font-sans text-sm opacity-70">
              {paper.authors.slice(0, 6).join(', ')}
              {paper.authors.length > 6 ? ' et al.' : ''} · {paper.journal} · {paper.year}
            </p>
            {paper.tldr && (
              <p
                className="mb-6 rounded-lg border-l-4 border-sky-600 bg-sky-600/10 px-4 py-2 font-sans"
                style={{ fontSize: size * 0.85 }}
              >
                <b>TL;DR</b> {paper.tldr}
              </p>
            )}
            <p lang="en" className="[hyphens:auto]">
              {paper.abstract}
            </p>
            {fullPaper?.available && fullPaper.sections.length > 0 && (
              <div className="mt-10 space-y-6 border-t border-black/10 pt-8 dark:border-white/10">
                <p className="font-sans text-xs font-semibold uppercase tracking-wide opacity-60">
                  Full Paper ({fullPaper.sourceLabel})
                </p>
                {fullPaper.sections.map((sec, idx) => (
                  <section key={`${sec.heading}-${idx}`} className="space-y-2">
                    <h2
                      className="font-sans font-bold leading-snug"
                      style={{ fontSize: size * 1.15 }}
                    >
                      {sec.heading}
                    </h2>
                    <p lang="en" className="whitespace-pre-line [hyphens:auto]">
                      {sec.text}
                    </p>
                  </section>
                ))}
              </div>
            )}
          </article>
        </div>
      </div>
    </Dialog>
  );
}

/* ---------- AI Simplify with ELI5 / Student / Expert toggle ---------- */

type Level = 'eli5' | 'student' | 'expert';
const LEVELS: { id: Level; label: string }[] = [
  { id: 'eli5', label: 'ELI5' },
  { id: 'student', label: 'Student' },
  { id: 'expert', label: 'Expert' },
];

export function SimplifyPanel({
  paper,
  autoRun = false,
  hideTrigger = false,
  customFullText,
}: {
  paper: Paper;
  autoRun?: boolean;
  hideTrigger?: boolean;
  customFullText?: string;
}) {
  const [level, setLevel] = useState<Level>('eli5');
  const [requested, setRequested] = useState(autoRun);
  const [open, setOpen] = useState(autoRun);
  const [copied, setCopied] = useState(false);

  const q = useQuery({
    queryKey: ['simplify', paper.id, customFullText ? customFullText.length : 0],
    queryFn: () => requestSimplify(paper, customFullText),
    enabled: requested,
    staleTime: 60 * 60_000,
    retry: 0,
  });

  const data = q.data ?? null;
  const loading = q.isFetching;
  const error = q.isError ? (q.error instanceof Error ? q.error.message : 'Simplify failed') : null;

  const summary =
    level === 'eli5'
      ? data?.eli5
      : level === 'student'
        ? data?.studentLevel
        : (data?.expertLevel ?? data?.studentLevel);

  const ttsText = [summary ?? '', data?.whyItMatters ? `Why it matters: ${data.whyItMatters}` : '']
    .filter(Boolean)
    .join(' ');
  const {
    speaking,
    toggle: toggleSpeak,
    supported: ttsSupported,
  } = useTts(`simplify:${paper.id}:${level}`, ttsText);

  const handleTrigger = () => {
    if (!requested) {
      setRequested(true);
      setOpen(true);
    } else if (error) {
      setOpen(true);
      void q.refetch();
    } else {
      setOpen((o) => !o);
    }
  };

  const copySummary = async () => {
    if (!summary) return;
    const parts = [
      `${paper.title} (${level.toUpperCase()} Summary)`,
      '',
      summary,
      ...(data?.dataset ? ['', `Dataset & evaluation: ${data.dataset}`] : []),
      ...(data?.keyTakeaways?.length
        ? ['', 'Key takeaways:', ...data.keyTakeaways.map((t) => `- ${t}`)]
        : []),
      ...(data?.whyItMatters ? ['', `Why it matters: ${data.whyItMatters}`] : []),
    ];
    await copyText(parts.join('\n'), 'Summary copied');
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="w-full">
      {!hideTrigger && (
        <button
          onClick={handleTrigger}
          disabled={loading}
          className={btn}
          aria-expanded={open && Boolean(data || error || loading)}
        >
          {loading ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="size-4 text-accent" aria-hidden="true" />
          )}
          {loading ? 'Simplifying…' : data?.available ? 'AI Summary' : 'AI Simplify'}
          {data?.available && (
            <ChevronDown
              className={`size-3.5 text-muted transition-transform ${open ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          )}
        </button>
      )}

      <AnimatePresence initial={false}>
        {open && (loading || data || error) && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div
              className={`${hideTrigger ? 'mt-2' : 'mt-3'} rounded-xl border border-line bg-surface p-3.5 text-sm`}
            >
              {loading && !data && (
                <div className="flex items-center gap-2 py-2 text-xs text-muted">
                  <Loader2 className="size-4 animate-spin text-accent" />
                  Generating ELI5, Student, and Expert breakdown…
                </div>
              )}

              {error && (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <p className="text-like">{error}</p>
                  <button
                    onClick={() => void q.refetch()}
                    className="shrink-0 font-semibold text-accent hover:underline"
                  >
                    Retry
                  </button>
                </div>
              )}

              {data && !data.available && (
                <div className="space-y-1.5 text-muted">
                  <p className="font-semibold text-fg">AI Simplify requires an LLM key</p>
                  <p className="text-xs leading-relaxed">
                    {data.message ??
                      'Set LLM_API_KEY and LLM_MODEL in .env or Vercel Environment Variables to unlock ELI5, Student, and Expert summaries.'}
                  </p>
                </div>
              )}

              {data?.available && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div
                      role="tablist"
                      aria-label="Explanation level"
                      className="inline-flex rounded-lg bg-hover p-0.5"
                    >
                      {LEVELS.map((l) => (
                        <button
                          key={l.id}
                          role="tab"
                          aria-selected={level === l.id}
                          onClick={() => setLevel(l.id)}
                          className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                            level === l.id ? 'bg-bg text-fg shadow-xs' : 'text-muted hover:text-fg'
                          }`}
                        >
                          {l.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {ttsSupported && summary && (
                        <button
                          type="button"
                          onClick={toggleSpeak}
                          aria-label={speaking ? 'Stop reading summary' : 'Listen to summary'}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-muted hover:bg-hover hover:text-fg"
                        >
                          {speaking ? (
                            <Square className="size-3 fill-current" />
                          ) : (
                            <Volume2 className="size-3.5" />
                          )}
                          {speaking ? 'Stop' : 'Listen'}
                        </button>
                      )}
                      {summary && (
                        <button
                          type="button"
                          onClick={() => void copySummary()}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-muted hover:bg-hover hover:text-fg"
                        >
                          {copied ? (
                            <Check className="size-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="size-3.5" />
                          )}
                          {copied ? 'Copied' : 'Copy'}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    {data.usedFullText ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-600 dark:text-emerald-400">
                        Full paper + abstract
                        {data.fullTextSource ? ` (${data.fullTextSource})` : ''}
                      </span>
                    ) : (
                      <span className="rounded-full bg-hover px-2 py-0.5 font-medium text-muted">
                        Abstract only
                      </span>
                    )}
                  </div>

                  {summary && <p className="leading-relaxed">{summary}</p>}

                  {data.dataset && (
                    <div className="rounded-lg border border-line bg-bg px-3 py-2 text-xs leading-relaxed">
                      <span className="inline-flex items-center gap-1 font-bold text-fg">
                        <Database className="size-3.5 text-accent" aria-hidden="true" />
                        Dataset &amp; Evaluation:{' '}
                      </span>
                      <span className="text-muted">{data.dataset}</span>
                    </div>
                  )}

                  {data.keyTakeaways && data.keyTakeaways.length > 0 && (
                    <div>
                      <p className="mb-1 text-xs font-bold uppercase tracking-wide text-muted">
                        Key takeaways
                      </p>
                      <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed">
                        {data.keyTakeaways.map((t, i) => (
                          <li key={i}>{t}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {data.whyItMatters && (
                    <div className="rounded-lg bg-accent/10 px-3 py-2 text-xs leading-relaxed">
                      <span className="font-bold text-accent">Why it matters: </span>
                      {data.whyItMatters}
                    </div>
                  )}

                  {data.limitations && data.limitations.length > 0 && (
                    <div>
                      <p className="mb-1 text-xs font-bold uppercase tracking-wide text-muted">
                        Limitations &amp; caveats
                      </p>
                      <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-muted">
                        {data.limitations.map((lim, i) => (
                          <li key={i}>{lim}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ---------- Side-by-Side Abstract Translation (Bangla, Hindi, Arabic, etc.) ---------- */

const TRANSLATE_LANGS = LANGUAGES.filter((l) => l.code !== 'en');

export function TranslatePanel({ paper }: { paper: Paper }) {
  const prefLang = useSettings((s) => s.language);
  const [open, setOpen] = useState(false);
  const [targetLang, setTargetLang] = useState(prefLang !== 'en' ? prefLang : 'bn');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<TranslateResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (lang: string) => {
    setTargetLang(lang);
    setOpen(true);
    setLoading(true);
    setError(null);
    try {
      setResult(await requestTranslation(paper, lang));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Translation failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          onClick={() => (open ? setOpen(false) : void run(targetLang))}
          disabled={loading}
          className={btn}
          aria-expanded={open}
        >
          {loading ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Languages className="size-4" aria-hidden="true" />
          )}
          Translate
        </button>
        {open && (
          <select
            id={`translate-lang-${paper.id}`}
            name="translateLang"
            aria-label="Target language"
            value={targetLang}
            onChange={(e) => void run(e.target.value)}
            className="rounded-full border border-line bg-bg px-2.5 py-1 text-xs font-medium"
          >
            {TRANSLATE_LANGS.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        )}
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="mt-3 rounded-xl border border-line bg-surface p-3.5 text-sm">
              {loading && (
                <p className="flex items-center gap-2 text-xs text-muted">
                  <Loader2 className="size-4 animate-spin" /> Translating abstract…
                </p>
              )}
              {error && <p className="text-xs text-like">{error}</p>}
              {!loading && result && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-muted">
                    <span className="font-semibold text-fg">
                      Side-by-side · {result.languageLabel}
                    </span>
                    <span>via {result.provider === 'ai' ? 'AI' : 'MyMemory'}</span>
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="rounded-lg border border-line bg-bg p-2.5">
                      <p className="mb-1 text-[11px] font-semibold uppercase text-muted">
                        Original
                      </p>
                      <p className="mb-1 text-xs font-bold">{paper.title}</p>
                      <p className="text-xs leading-relaxed text-muted">{paper.abstract}</p>
                    </div>
                    <div
                      className="rounded-lg border border-accent/30 bg-bg p-2.5"
                      dir={targetLang === 'ar' ? 'rtl' : 'auto'}
                    >
                      <p className="mb-1 text-[11px] font-semibold uppercase text-accent">
                        {result.languageLabel}
                      </p>
                      <p className="mb-1 text-xs font-bold">{result.translatedTitle}</p>
                      <p className="text-xs leading-relaxed">{result.translatedAbstract}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ---------- Interactive Glossary Abstract (tap technical terms + quick highlight) ---------- */

const COMMON_STOP = new Set([
  'however',
  'therefore',
  'furthermore',
  'moreover',
  'although',
  'because',
  'between',
  'through',
  'without',
  'within',
  'present',
  'results',
  'methods',
  'studies',
  'different',
  'important',
  'proposed',
  'approach',
  'provides',
  'including',
  'following',
  'compared',
  'observed',
  'existing',
  'specific',
  'potential',
  'research',
  'analysis',
  'findings',
  'demonstrate',
  'performance',
  'significant',
  'significantly',
  'experimental',
  'application',
  'applications',
  'understanding',
  'comprehensive',
  'investigate',
  'development',
  'traditional',
  'effectively',
  'particularly',
  'advancement',
  'opportunities',
  'leveraging',
  'increasing',
  'automatically',
  'challenges',
  'techniques',
  'capabilities',
  'sophistication',
  'intelligent',
  'comprehensive',
  'systematic',
  'literature',
  'framework',
  'evaluation',
  'practical',
]);

function isTechnicalToken(word: string): boolean {
  const clean = word.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
  if (clean.length < 3) return false;
  if (/^[A-Z]{2,6}s?$/.test(clean)) return true; // acronyms like LLM, CRISPR, MRI
  if (clean.includes('-') && clean.length >= 7) return true; // hyphenated domain terms
  if (clean.length >= 9 && !COMMON_STOP.has(clean.toLowerCase())) return true;
  return false;
}

export function GlossaryAbstract({ paper }: { paper: Paper }) {
  const [glossaryOn, setGlossaryOn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [entry, setEntry] = useState<GlossaryResult | null>(null);
  const [selection, setSelection] = useState('');
  const addHighlight = useLibrary((s) => s.addHighlight);

  const tokens = useMemo(() => paper.abstract.split(/(\s+)/), [paper.abstract]);

  const lookup = async (rawTerm: string) => {
    const clean = rawTerm.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
    if (clean.length < 2) return;
    setLoading(true);
    try {
      setEntry(await requestGlossary(clean, paper.abstract));
    } catch {
      setEntry({
        term: clean,
        definition: 'Could not look up this term right now.',
        source: 'unavailable',
      });
    } finally {
      setLoading(false);
    }
  };

  const onMouseUp = () => {
    const sel = window.getSelection()?.toString().trim() ?? '';
    setSelection(sel.length >= 4 && sel.length <= 360 ? sel : '');
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h2 id="abs-h" className="text-sm font-semibold">
          Abstract
        </h2>
        <button
          onClick={() => {
            setGlossaryOn((v) => !v);
            if (glossaryOn) setEntry(null);
          }}
          aria-pressed={glossaryOn}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
            glossaryOn ? 'bg-accent text-bg' : 'bg-hover text-muted hover:text-fg'
          }`}
        >
          <BookOpen className="size-3.5" aria-hidden="true" />
          {glossaryOn ? 'Glossary on (tap terms)' : 'Glossary'}
        </button>
      </div>

      <p
        className="whitespace-pre-line text-[15px] leading-relaxed"
        lang="en"
        onMouseUp={onMouseUp}
      >
        {glossaryOn
          ? tokens.map((tok, i) => {
              if (!isTechnicalToken(tok)) return tok;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => void lookup(tok)}
                  className="inline cursor-help rounded-xs border-b border-dotted border-accent/70 text-left hover:bg-accent/15"
                >
                  {tok}
                </button>
              );
            })
          : paper.abstract}
      </p>

      {selection && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs">
          <span className="truncate text-muted">“{selection.slice(0, 60)}…”</span>
          <button
            onClick={() => {
              addHighlight(paper, selection);
              setSelection('');
              window.getSelection()?.removeAllRanges();
              toast('Saved highlight to Notes');
            }}
            className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
          >
            <Highlighter className="size-3.5" /> Save highlight
          </button>
          <button
            onClick={() => void lookup(selection.slice(0, 60))}
            className="inline-flex items-center gap-1 font-semibold text-fg hover:underline"
          >
            <BookOpen className="size-3.5" /> Define
          </button>
        </div>
      )}

      {(loading || entry) && (
        <div
          role="status"
          className="rounded-xl border border-accent/30 bg-accent/5 p-3 text-xs leading-relaxed"
        >
          {loading ? (
            <span className="flex items-center gap-2 text-muted">
              <Loader2 className="size-3.5 animate-spin" /> Looking up term…
            </span>
          ) : (
            entry && (
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-fg">{entry.term}</span>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-hover px-1.5 py-0.5 text-[10px] uppercase text-muted">
                      {entry.source}
                    </span>
                    <button
                      aria-label="Close definition"
                      onClick={() => setEntry(null)}
                      className="rounded-full p-0.5 text-muted hover:text-fg"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                </div>
                <p>{entry.definition}</p>
                {entry.inContext && (
                  <p className="text-muted">
                    <b className="text-fg">In this paper:</b> {entry.inContext}
                  </p>
                )}
                {entry.url && (
                  <a
                    href={entry.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
                  >
                    Read more <ExternalLink className="size-3" />
                  </a>
                )}
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}
