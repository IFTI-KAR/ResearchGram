import { motion } from 'framer-motion';
import { useId } from 'react';

export interface TabDef<T extends string> {
  id: T;
  label: string;
}

/** Instagram-style underlined tabs. */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  sticky = true,
}: {
  tabs: TabDef<T>[];
  value: T;
  onChange: (t: T) => void;
  label: string;
  sticky?: boolean;
}) {
  const uid = useId();
  return (
    <div
      role="tablist"
      aria-label={label}
      className={`no-scrollbar z-20 flex overflow-x-auto border-b border-line bg-bg/95 backdrop-blur ${
        sticky ? 'sticky top-[calc(3rem+env(safe-area-inset-top))] md:top-0' : ''
      }`}
    >
      {tabs.map((t) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.id)}
            className={`relative shrink-0 flex-1 whitespace-nowrap px-3 py-3 text-sm font-semibold transition-colors ${active ? 'text-fg' : 'text-muted hover:text-fg'}`}
          >
            {t.label}
            {active && (
              <motion.span
                layoutId={`tab-${uid}`}
                className="absolute inset-x-2.5 bottom-0 h-[2px] bg-fg"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
