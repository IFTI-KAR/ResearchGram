import { BookmarkPlus, CheckCircle2, Clock, Highlighter, Plus, Tag, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useLibrary, type PaperHighlight, type ReadingStatus } from '../store/library';
import { toast, useUi } from '../store/ui';
import type { Paper } from '../types/paper';

const STATUSES: { id: ReadingStatus; label: string; icon: typeof Clock }[] = [
  { id: 'to_read', label: 'To read', icon: Clock },
  { id: 'reading', label: 'Reading', icon: BookmarkPlus },
  { id: 'done', label: 'Done', icon: CheckCircle2 },
];

const COLORS: { id: PaperHighlight['color']; cls: string }[] = [
  { id: 'amber', cls: 'border-l-amber-400 bg-amber-500/10' },
  { id: 'sky', cls: 'border-l-sky-400 bg-sky-500/10' },
  { id: 'emerald', cls: 'border-l-emerald-400 bg-emerald-500/10' },
  { id: 'rose', cls: 'border-l-rose-400 bg-rose-500/10' },
];

export function PaperNotes({ paper }: { paper: Paper }) {
  const note = useLibrary((s) => s.notes[paper.id]);
  const setNoteText = useLibrary((s) => s.setNoteText);
  const setStatus = useLibrary((s) => s.setPaperStatus);
  const addTag = useLibrary((s) => s.addPaperTag);
  const removeTag = useLibrary((s) => s.removePaperTag);
  const addHighlight = useLibrary((s) => s.addHighlight);
  const removeHighlight = useLibrary((s) => s.removeHighlight);
  const openPicker = useUi((s) => s.openPicker);

  const [tagInput, setTagInput] = useState('');
  const [quoteInput, setQuoteInput] = useState('');
  const [hlColor, setHlColor] = useState<PaperHighlight['color']>('amber');

  const status = note?.status ?? 'to_read';
  const tags = note?.tags ?? [];
  const highlights = note?.highlights ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="radiogroup"
          aria-label="Reading status"
          className="inline-flex rounded-lg bg-hover p-1"
        >
          {STATUSES.map((s) => (
            <button
              key={s.id}
              role="radio"
              aria-checked={status === s.id}
              onClick={() => {
                setStatus(paper, s.id);
                toast(`Marked as ${s.label}`);
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                status === s.id ? 'bg-bg text-fg shadow-xs' : 'text-muted hover:text-fg'
              }`}
            >
              <s.icon className="size-3.5" aria-hidden="true" />
              {s.label}
            </button>
          ))}
        </div>
        <button
          onClick={() => openPicker(paper)}
          className="text-xs font-semibold text-accent hover:underline"
        >
          Manage folders
        </button>
      </div>

      <div>
        <label
          htmlFor={`note-${paper.id}`}
          className="mb-1.5 block text-xs font-semibold text-muted"
        >
          Private notes (saved locally)
        </label>
        <textarea
          id={`note-${paper.id}`}
          name="paperNote"
          rows={4}
          value={note?.text ?? ''}
          onChange={(e) => setNoteText(paper, e.target.value)}
          placeholder="Key takeaways, thesis chapter fit, questions for advisor…"
          className="w-full rounded-xl border border-line bg-surface p-3 text-sm leading-relaxed outline-none placeholder:text-muted focus:border-accent"
        />
      </div>

      <div>
        <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-muted">
          <Tag className="size-3.5" aria-hidden="true" /> Personal tags
        </p>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {tags.map((t) => (
            <span
              key={t}
              className="inline-flex items-center gap-1 rounded-full bg-hover px-2.5 py-1 text-xs font-medium"
            >
              #{t}
              <button
                aria-label={`Remove tag ${t}`}
                onClick={() => removeTag(paper.id, t)}
                className="rounded-full text-muted hover:text-fg"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!tagInput.trim()) return;
            addTag(paper, tagInput);
            setTagInput('');
          }}
          className="flex gap-2"
        >
          <input
            id={`tag-${paper.id}`}
            name="paperTag"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            maxLength={28}
            placeholder="Add tag (e.g. chapter-2, baseline)…"
            className="min-w-0 flex-1 rounded-lg bg-hover px-3 py-1.5 text-xs outline-none placeholder:text-muted focus:ring-2 focus:ring-accent"
          />
          <button
            type="submit"
            disabled={!tagInput.trim()}
            className="inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-bg disabled:opacity-40"
          >
            <Plus className="size-3.5" /> Add
          </button>
        </form>
      </div>

      <div>
        <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-muted">
          <Highlighter className="size-3.5" aria-hidden="true" /> Saved highlights (
          {highlights.length})
        </p>
        <p className="mb-2 text-[11px] text-muted">
          Tip: Select text in the Overview abstract to save a highlight, or paste a quote below.
        </p>
        {highlights.length > 0 && (
          <ul className="mb-2.5 space-y-2">
            {highlights.map((h) => {
              const cls = COLORS.find((c) => c.id === h.color)?.cls ?? COLORS[0]!.cls;
              return (
                <li
                  key={h.id}
                  className={`flex items-start justify-between gap-2 rounded-r-lg border-l-4 px-3 py-2 text-xs leading-relaxed ${cls}`}
                >
                  <span>“{h.quote}”</span>
                  <button
                    aria-label="Delete highlight"
                    onClick={() => removeHighlight(paper.id, h.id)}
                    className="shrink-0 rounded p-0.5 text-muted hover:text-like"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (quoteInput.trim().length < 4) return;
            addHighlight(paper, quoteInput, hlColor);
            setQuoteInput('');
          }}
          className="flex items-center gap-2"
        >
          <input
            id={`hl-${paper.id}`}
            name="highlightQuote"
            value={quoteInput}
            onChange={(e) => setQuoteInput(e.target.value)}
            placeholder="Paste a key quote from this paper…"
            className="min-w-0 flex-1 rounded-lg bg-hover px-3 py-1.5 text-xs outline-none placeholder:text-muted focus:ring-2 focus:ring-accent"
          />
          <div className="flex gap-1" role="radiogroup" aria-label="Highlight color">
            {(['amber', 'sky', 'emerald', 'rose'] as const).map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`${c} highlight`}
                aria-checked={hlColor === c}
                role="radio"
                onClick={() => setHlColor(c)}
                className={`size-4 rounded-full ${
                  c === 'amber'
                    ? 'bg-amber-400'
                    : c === 'sky'
                      ? 'bg-sky-400'
                      : c === 'emerald'
                        ? 'bg-emerald-400'
                        : 'bg-rose-400'
                } ${hlColor === c ? 'ring-2 ring-fg ring-offset-1 ring-offset-bg' : ''}`}
              />
            ))}
          </div>
          <button
            type="submit"
            disabled={quoteInput.trim().length < 4}
            className="rounded-lg bg-hover px-2.5 py-1.5 text-xs font-semibold hover:bg-line disabled:opacity-40"
          >
            Save
          </button>
        </form>
      </div>
    </div>
  );
}
