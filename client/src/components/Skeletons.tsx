export function PostSkeleton() {
  return (
    <div className="border-b border-line pb-4 md:mb-4" aria-hidden="true">
      <div className="flex items-center gap-3 px-3 py-3 md:px-1">
        <div className="skeleton size-8 rounded-full" />
        <div className="flex-1 space-y-2">
          <div className="skeleton h-3 w-1/3 rounded" />
          <div className="skeleton h-2.5 w-1/2 rounded" />
        </div>
      </div>
      <div className="skeleton aspect-square w-full md:rounded-sm" />
      <div className="space-y-2 px-3 pt-4 md:px-1">
        <div className="skeleton h-4 w-2/5 rounded" />
        <div className="skeleton h-3 w-full rounded" />
        <div className="skeleton h-3 w-4/5 rounded" />
      </div>
    </div>
  );
}

export function GridSkeleton({ count = 9 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-2 gap-1.5 px-2 sm:grid-cols-3 md:gap-1 md:px-0"
      aria-hidden="true"
    >
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton aspect-square rounded-xs md:rounded-none" />
      ))}
    </div>
  );
}

export function StoriesSkeleton() {
  return (
    <div className="flex gap-4 overflow-hidden px-3 py-3" aria-hidden="true">
      {Array.from({ length: 7 }, (_, i) => (
        <div key={i} className="flex w-[66px] shrink-0 flex-col items-center gap-2">
          <div className="skeleton size-[66px] rounded-full" />
          <div className="skeleton h-2.5 w-10 rounded" />
        </div>
      ))}
    </div>
  );
}
