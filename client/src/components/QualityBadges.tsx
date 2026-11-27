import { AlertTriangle, Award, FileClock, Unlock } from 'lucide-react';
import type { Paper } from '../types/paper';

export function QualityBadges({
  paper,
  compact = false,
}: {
  paper: Pick<Paper, 'retracted' | 'isOpenAccess' | 'oaStatus' | 'publicationType' | 'pdfUrl'>;
  compact?: boolean;
}) {
  const base = compact
    ? 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold leading-none'
    : 'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold leading-none';

  const isOa = Boolean(paper.isOpenAccess || paper.pdfUrl);

  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="Paper quality signals">
      {paper.retracted && (
        <span
          className={`${base} bg-red-600 text-white`}
          title="OpenAlex flags this work as retracted"
        >
          <AlertTriangle className="size-3" aria-hidden="true" /> Retracted
        </span>
      )}
      {paper.publicationType === 'peer-reviewed' && (
        <span className={`${base} bg-indigo-500/12 text-indigo-700 dark:text-indigo-300`}>
          <Award className="size-3" aria-hidden="true" /> Peer-reviewed
        </span>
      )}
      {paper.publicationType === 'preprint' && (
        <span className={`${base} bg-amber-500/15 text-amber-800 dark:text-amber-300`}>
          <FileClock className="size-3" aria-hidden="true" /> Preprint
        </span>
      )}
      {isOa && (
        <span className={`${base} bg-emerald-500/15 text-emerald-800 dark:text-emerald-300`}>
          <Unlock className="size-3" aria-hidden="true" />
          Open Access
          {!compact && paper.oaStatus && paper.oaStatus !== 'closed' ? ` · ${paper.oaStatus}` : ''}
        </span>
      )}
    </div>
  );
}

export function RetractionBanner({ retracted }: { retracted?: boolean }) {
  if (!retracted) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300"
    >
      <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div>
        <p className="font-bold">Retracted paper</p>
        <p className="text-xs opacity-90">
          OpenAlex marks this publication as retracted. Check the publisher notice via DOI before
          citing.
        </p>
      </div>
    </div>
  );
}
