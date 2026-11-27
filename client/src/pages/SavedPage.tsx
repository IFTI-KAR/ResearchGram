import {
  Bookmark,
  FileSpreadsheet,
  FolderPlus,
  MoreHorizontal,
  Pencil,
  Quote,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BulkCitationModal } from '../components/CitationModal';
import { Dialog } from '../components/Dialog';
import { PageContainer } from '../components/Layout';
import { PaperTile } from '../components/PaperTile';
import { EmptyState } from '../components/States';
import { useDocumentMeta } from '../hooks/useMisc';
import { useLibrary, type ReadingStatus } from '../store/library';
import { toast, useUi } from '../store/ui';

const STATUS_FILTER: { id: 'all' | ReadingStatus; label: string }[] = [
  { id: 'all', label: 'All statuses' },
  { id: 'to_read', label: 'To read' },
  { id: 'reading', label: 'Reading' },
  { id: 'done', label: 'Done' },
];

const STATUS_LABEL: Record<ReadingStatus, string> = {
  to_read: 'To read',
  reading: 'Reading',
  done: 'Done',
};

export default function SavedPage() {
  useDocumentMeta({
    title: 'Saved & Reading List',
    noindex: true,
  });
  const saved = useLibrary((s) => s.saved);
  const notes = useLibrary((s) => s.notes);
  const collections = useLibrary((s) => s.collections);
  const create = useLibrary((s) => s.createCollection);
  const rename = useLibrary((s) => s.renameCollection);
  const remove = useLibrary((s) => s.deleteCollection);
  const openPicker = useUi((s) => s.openPicker);
  const [current, setCurrent] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ReadingStatus>('all');
  const [dialog, setDialog] = useState<'new' | 'rename' | 'delete' | null>(null);
  const [name, setName] = useState('');
  const [citeOpen, setCiteOpen] = useState(false);

  const active = collections.find((c) => c.id === current);
  const effective = active ? current : 'all';
  const items = Object.values(saved)
    .filter((e) => effective === 'all' || e.collections.includes(effective))
    .filter((e) => {
      if (statusFilter === 'all') return true;
      const st = notes[e.paper.id]?.status ?? 'to_read';
      return st === statusFilter;
    })
    .sort((a, b) => b.at - a.at);
  const total = Object.keys(saved).length;
  const exportSlug = (active?.name ?? 'researchgram-saved')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');

  const chip = (on: boolean) =>
    `shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold ${on ? 'bg-fg text-bg' : 'bg-hover hover:bg-line'}`;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (dialog === 'new') setCurrent(create(name));
    if (dialog === 'rename' && active) rename(active.id, name);
    setDialog(null);
    setName('');
  };

  return (
    <PageContainer>
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-3 md:px-0 md:pt-0">
        <div>
          <h1 className="text-xl font-bold">Saved &amp; Reading List</h1>
          <span className="text-xs text-muted">
            {total} saved paper{total === 1 ? '' : 's'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => setCiteOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-hover px-3 py-1.5 text-xs font-semibold hover:bg-line"
            >
              <Quote className="size-3.5" /> Export Citations ({items.length})
            </button>
          )}
          <Link
            to="/review"
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-bg hover:opacity-90"
          >
            <FileSpreadsheet className="size-3.5" /> Build Lit Review
          </Link>
        </div>
      </div>

      <div
        className="no-scrollbar flex items-center gap-2 overflow-x-auto px-3 pb-2 md:px-0"
        role="tablist"
        aria-label="Collections"
      >
        <button
          role="tab"
          aria-selected={effective === 'all'}
          className={chip(effective === 'all')}
          onClick={() => setCurrent('all')}
        >
          All saved
        </button>
        {collections.map((c) => (
          <button
            key={c.id}
            role="tab"
            aria-selected={effective === c.id}
            className={chip(effective === c.id)}
            onClick={() => setCurrent(c.id)}
          >
            {c.name}
          </button>
        ))}
        <button
          onClick={() => {
            setName('');
            setDialog('new');
          }}
          className="flex shrink-0 items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-sm font-semibold hover:bg-hover"
        >
          <FolderPlus className="size-4" aria-hidden="true" /> New folder
        </button>
      </div>

      <div
        className="no-scrollbar flex items-center gap-1.5 overflow-x-auto px-3 pb-3 md:px-0"
        role="radiogroup"
        aria-label="Filter by reading status"
      >
        {STATUS_FILTER.map((s) => (
          <button
            key={s.id}
            role="radio"
            aria-checked={statusFilter === s.id}
            onClick={() => setStatusFilter(s.id)}
            className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
              statusFilter === s.id
                ? 'bg-accent/15 text-accent'
                : 'text-muted hover:bg-hover hover:text-fg'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {active && (
        <div className="flex gap-3 px-3 pb-3 text-sm md:px-0">
          <button
            onClick={() => {
              setName(active.name);
              setDialog('rename');
            }}
            className="flex items-center gap-1.5 font-semibold text-accent"
          >
            <Pencil className="size-4" aria-hidden="true" /> Rename
          </button>
          <button
            onClick={() => setDialog('delete')}
            className="flex items-center gap-1.5 font-semibold text-like"
          >
            <Trash2 className="size-4" aria-hidden="true" /> Delete folder
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <EmptyState
          icon={<Bookmark className="size-8" aria-hidden="true" />}
          title={effective === 'all' ? 'No matching saved papers' : 'This folder is empty'}
          text={
            effective === 'all'
              ? 'Bookmark papers to organize them into folders, take notes, export to Zotero/EndNote, or synthesize a literature review.'
              : 'Use “Add to collection” from any paper to fill this folder.'
          }
        />
      ) : (
        <div className="grid grid-cols-2 gap-1.5 px-2 sm:grid-cols-3 md:gap-1 md:px-0">
          {items.map((e) => {
            const note = notes[e.paper.id];
            const st = note?.status;
            return (
              <PaperTile
                key={e.paper.id}
                paper={e.paper}
                className="aspect-square"
                corner={
                  <>
                    {st && (
                      <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur">
                        {STATUS_LABEL[st]}
                      </span>
                    )}
                    <button
                      aria-label={`Collections for ${e.paper.title}`}
                      onClick={() => openPicker(e.paper)}
                      className="absolute right-1 top-1 rounded-full bg-black/50 p-1 text-white opacity-100 backdrop-blur hover:bg-black/70 md:opacity-0 md:focus:opacity-100 md:group-hover:opacity-100"
                    >
                      <MoreHorizontal className="size-4" />
                    </button>
                  </>
                }
              />
            );
          })}
        </div>
      )}

      <Dialog
        open={dialog === 'new' || dialog === 'rename'}
        onClose={() => setDialog(null)}
        label={dialog === 'new' ? 'New folder' : 'Rename folder'}
      >
        <form onSubmit={submit}>
          <h2 className="border-b border-line px-4 py-3 text-center font-semibold">
            {dialog === 'new' ? 'New folder' : 'Rename folder'}
          </h2>
          <div className="p-4">
            <input
              id="saved-collection-name"
              name="collectionName"
              data-autofocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={40}
              aria-label="Folder name"
              placeholder="e.g. Thesis Chapter 2"
              className="w-full rounded-lg bg-hover px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
          <div className="flex border-t border-line text-sm font-semibold">
            <button
              type="button"
              onClick={() => setDialog(null)}
              className="flex-1 py-3 hover:bg-hover"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="flex-1 border-l border-line py-3 text-accent hover:bg-hover disabled:opacity-40"
            >
              {dialog === 'new' ? 'Create' : 'Save'}
            </button>
          </div>
        </form>
      </Dialog>
      <Dialog open={dialog === 'delete'} onClose={() => setDialog(null)} label="Delete folder">
        <div className="text-center text-sm">
          <p className="px-6 py-6">
            Delete “{active?.name}”? Papers stay in <b>All saved</b>.
          </p>
          <button
            className="block w-full border-t border-line py-3 font-bold text-like hover:bg-hover"
            onClick={() => {
              if (active) {
                remove(active.id);
                setCurrent('all');
                toast('Folder deleted');
              }
              setDialog(null);
            }}
          >
            Delete
          </button>
          <button
            data-autofocus
            className="block w-full border-t border-line py-3 hover:bg-hover"
            onClick={() => setDialog(null)}
          >
            Cancel
          </button>
        </div>
      </Dialog>
      <BulkCitationModal
        papers={items.map((i) => i.paper)}
        title={active ? `Export “${active.name}” Citations` : 'Export Saved Citations'}
        slug={exportSlug}
        open={citeOpen}
        onClose={() => setCiteOpen(false)}
      />
    </PageContainer>
  );
}
