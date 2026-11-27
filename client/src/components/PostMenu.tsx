import { toast, useUi } from '../store/ui';
import { useLibrary } from '../store/library';
import { copyText, paperLink, sharePaper } from '../lib/share';
import type { Paper } from '../types/paper';
import { Dialog } from './Dialog';

export function PostMenu({
  paper,
  open,
  onClose,
  onCite,
}: {
  paper: Paper;
  open: boolean;
  onClose: () => void;
  onCite?: () => void;
}) {
  const hide = useLibrary((s) => s.hide);
  const toggleSave = useLibrary((s) => s.toggleSave);
  const openPicker = useUi((s) => s.openPicker);
  const row = 'block w-full border-t border-line px-4 py-3.5 text-center text-sm hover:bg-hover';
  const done = (fn: () => void) => () => {
    onClose();
    fn();
  };
  return (
    <Dialog open={open} onClose={onClose} label="Post options">
      <div className="text-sm">
        <button
          className={`${row} !border-t-0 font-bold text-like`}
          onClick={done(() => {
            hide(paper.id);
            toast('Reported and hidden from your feed');
          })}
        >
          Report
        </button>
        <button
          className={`${row} font-bold text-like`}
          onClick={done(() => {
            hide(paper.id);
            toast('Paper hidden');
          })}
        >
          Hide this paper
        </button>
        <button
          className={row}
          onClick={done(() => {
            if (!useLibrary.getState().saved[paper.id]) toggleSave(paper);
            openPicker(paper);
          })}
        >
          Add to collection
        </button>
        {onCite && (
          <button className={row} onClick={done(onCite)}>
            Cite &amp; Export
          </button>
        )}
        <button
          className={row}
          onClick={done(() => void copyText(paperLink(paper), 'Link copied'))}
        >
          Copy link
        </button>
        {paper.doi && (
          <a
            className={row}
            href={`https://doi.org/${paper.doi}`}
            target="_blank"
            rel="noreferrer noopener"
            onClick={onClose}
          >
            Open DOI
          </a>
        )}
        <button className={row} onClick={done(() => void sharePaper(paper))}>
          Share to…
        </button>
        <button className={row} onClick={onClose} data-autofocus>
          Cancel
        </button>
      </div>
    </Dialog>
  );
}
