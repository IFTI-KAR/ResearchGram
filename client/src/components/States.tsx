import { Compass, RefreshCw, WifiOff } from 'lucide-react';
import type { ReactNode } from 'react';
import { useOnline } from '../hooks/useMisc';

export function ErrorState({
  message,
  onRetry,
  compact,
}: {
  message?: string;
  onRetry?: () => void;
  compact?: boolean;
}) {
  const online = useOnline();
  return (
    <div
      role="alert"
      className={`flex flex-col items-center gap-3 px-6 text-center ${compact ? 'py-6' : 'py-16'}`}
    >
      <div className="rounded-full border-2 border-fg p-4">
        {online ? (
          <RefreshCw className="size-8" aria-hidden="true" />
        ) : (
          <WifiOff className="size-8" aria-hidden="true" />
        )}
      </div>
      <h2 className="text-lg font-semibold">
        {online ? "Couldn't load papers" : "You're offline"}
      </h2>
      <p className="max-w-xs text-sm text-muted">
        {online
          ? (message ?? 'Something went wrong while contacting the research APIs.')
          : 'Reconnect to load fresh papers. Saved papers are still available.'}
      </p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-bg hover:opacity-90"
        >
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  text,
  action,
  icon,
}: {
  title: string;
  text?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
      <div className="rounded-full border-2 border-fg p-4">
        {icon ?? <Compass className="size-8" aria-hidden="true" />}
      </div>
      <h2 className="text-lg font-semibold">{title}</h2>
      {text && <p className="max-w-xs text-sm text-muted">{text}</p>}
      {action}
    </div>
  );
}
