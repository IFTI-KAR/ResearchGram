import { Check, Plus } from 'lucide-react';
import { useState } from 'react';
import { useLibrary } from '../store/library';
import { useUi } from '../store/ui';
import { Dialog } from './Dialog';

/** Global dialog: put the paper in one or more collections (also creates new ones). */
export function CollectionPicker() {
  const paper = useUi((s) => s.pickerPaper);
  const close = () => useUi.getState().openPicker(null);
  return (
    <Dialog open={!!paper} onClose={close} label="Save to collection">
      {paper && <PickerBody paperId={paper.id} onClose={close} />}
    </Dialog>
  );
}

function PickerBody({ paperId, onClose }: { paperId: string; onClose: () => void }) {
  const collections = useLibrary((s) => s.collections);
  const entry = useLibrary((s) => s.saved[paperId]);
  const toggleIn = useLibrary((s) => s.toggleInCollection);
  const create = useLibrary((s) => s.createCollection);
  const [name, setName] = useState('');

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const id = create(name);
    toggleIn(paperId, id);
    setName('');
  };

  return (
    <div>
      <h2 className="border-b border-line px-4 py-3 text-center text-base font-semibold">
        Save to collection
      </h2>
      <ul className="max-h-64 overflow-y-auto">
        {collections.length === 0 && (
          <li className="px-4 py-4 text-center text-sm text-muted">
            No collections yet — create one below.
          </li>
        )}
        {collections.map((c) => {
          const on = entry?.collections.includes(c.id);
          return (
            <li key={c.id}>
              <button
                onClick={() => toggleIn(paperId, c.id)}
                aria-pressed={!!on}
                className="flex w-full items-center justify-between px-4 py-3 text-sm hover:bg-hover"
              >
                <span className="truncate">{c.name}</span>
                {on && <Check className="size-4 text-accent" aria-hidden="true" />}
              </button>
            </li>
          );
        })}
      </ul>
      <form onSubmit={add} className="flex items-center gap-2 border-t border-line p-3">
        <input
          id="picker-collection-name"
          name="collectionName"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          placeholder="New collection name"
          aria-label="New collection name"
          className="min-w-0 flex-1 rounded-lg bg-hover px-3 py-2 text-sm outline-none placeholder:text-muted focus:ring-2 focus:ring-accent"
        />
        <button
          type="submit"
          aria-label="Create collection"
          className="rounded-lg bg-accent p-2 text-bg disabled:opacity-40"
          disabled={!name.trim()}
        >
          <Plus className="size-4" />
        </button>
      </form>
      <button
        onClick={onClose}
        data-autofocus
        className="w-full border-t border-line px-4 py-3 text-sm font-semibold hover:bg-hover"
      >
        Done
      </button>
    </div>
  );
}
