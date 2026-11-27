import { motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { fieldTheme, STORY_FIELDS } from '../lib/fields';
import { useLibrary } from '../store/library';
import { useUi } from '../store/ui';

const SIX_HOURS = 6 * 3600 * 1000;

function Ring({
  unseen,
  active,
  children,
}: {
  unseen: boolean;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <span className="relative block size-[68px]">
      <span
        aria-hidden="true"
        className={`absolute inset-0 rounded-full group-hover:animate-ring ${unseen || active ? 'ig-gradient' : 'bg-line'} ${active ? 'animate-ring' : ''}`}
      />
      <span className="absolute inset-[3px] rounded-full bg-bg p-[2.5px]">{children}</span>
    </span>
  );
}

/** Instagram-style "Stories" row: one gradient-ring avatar per research field. */
export function StoriesRow() {
  const [now] = useState(() => Date.now());
  const seen = useLibrary((s) => s.seenStories);
  const markSeen = useLibrary((s) => s.markStorySeen);
  const active = useUi((s) => s.activeField);
  const setActive = useUi((s) => s.setActiveField);
  const openStory = useUi((s) => s.openStory);

  return (
    <nav aria-label="Research fields" className="border-b border-line">
      <ul className="no-scrollbar flex gap-3.5 overflow-x-auto px-3 py-3 md:px-1">
        <li className="shrink-0">
          <button
            onClick={() => setActive(null)}
            aria-pressed={active === null}
            className="group flex w-[72px] flex-col items-center gap-1.5"
          >
            <Ring unseen={false} active={false}>
              <span
                className={`grid size-full place-items-center rounded-full ${active === null ? 'bg-fg text-bg' : 'bg-hover text-fg'}`}
              >
                <Sparkles className="size-6" aria-hidden="true" />
              </span>
            </Ring>
            <span
              className={`w-full truncate text-center text-xs ${active === null ? 'font-semibold' : 'text-muted'}`}
            >
              All fields
            </span>
          </button>
        </li>
        {STORY_FIELDS.map((slug) => {
          const t = fieldTheme(slug);
          const unseen = !seen[slug] || now - seen[slug] > SIX_HOURS;
          const isActive = active === slug;
          return (
            <li key={slug} className="shrink-0">
              <motion.button
                whileTap={{ scale: 0.92 }}
                onClick={() => {
                  setActive(slug);
                  markSeen(slug);
                  openStory(slug);
                }}
                aria-label={`${t.label} stories${isActive ? ' (filtering feed)' : ''}`}
                className="group flex w-[72px] flex-col items-center gap-1.5"
              >
                <Ring unseen={unseen} active={isActive}>
                  <span
                    className="grid size-full place-items-center rounded-full text-white"
                    style={{ background: `linear-gradient(135deg, ${t.from}, ${t.to})` }}
                  >
                    <t.icon className="size-6" aria-hidden="true" />
                  </span>
                </Ring>
                <span
                  className={`w-full truncate text-center text-xs ${isActive ? 'font-semibold' : 'text-muted'}`}
                >
                  {t.label}
                </span>
              </motion.button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
