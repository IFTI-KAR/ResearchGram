import { Heart } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useModalState } from '../hooks/useOpenPaper';
import { formatNumber, paperPath } from '../lib/format';
import { useLibrary } from '../store/library';
import type { Paper } from '../types/paper';
import { PaperCover } from './PaperCover';

/** Square grid tile (Explore / Search / Saved). Opens the paper as a modal. */
export function PaperTile({
  paper,
  className = '',
  corner,
  plain = false,
  replace = false,
}: {
  paper: Paper;
  className?: string;
  corner?: ReactNode;
  plain?: boolean;
  replace?: boolean;
}) {
  const modalState = useModalState();
  const markRead = useLibrary((s) => s.markRead);
  return (
    <div className={`group relative overflow-hidden bg-hover ${className}`}>
      <Link
        to={paperPath(paper.id)}
        state={plain ? undefined : modalState(paper)}
        replace={replace}
        onClick={() => markRead(paper)}
        aria-label={`${paper.title} — ${formatNumber(paper.citations)} citations`}
        className="block h-full w-full"
      >
        <PaperCover paper={paper} compact />
        <div className="absolute inset-0 flex items-center justify-center gap-1.5 bg-black/60 text-sm font-bold text-white opacity-0 backdrop-blur-[2px] transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
          <Heart className="size-5 fill-white" aria-hidden="true" /> {formatNumber(paper.citations)}
        </div>
      </Link>
      {corner}
    </div>
  );
}
