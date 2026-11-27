import { ArrowLeft } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { PaperDetail } from '../components/PaperDetail';
import type { PaperLocationState } from '../hooks/useOpenPaper';

/** Deep-link page for /paper/:id (also used when the page is opened directly). */
export default function PaperPage() {
  const { id = '' } = useParams();
  const state = useLocation().state as PaperLocationState | null;
  return (
    <div className="mx-auto max-w-[935px] md:px-6 md:pt-6">
      <Link
        to="/"
        className="mb-2 flex items-center gap-1.5 px-3 text-sm font-semibold text-muted hover:text-fg md:px-0"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Back to feed
      </Link>
      <div className="md:overflow-hidden md:rounded-xl md:border md:border-line">
        <PaperDetail id={id} initial={state?.paper} modal={false} />
      </div>
    </div>
  );
}
