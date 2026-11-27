import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { jsonStorage, storageKey } from '../lib/storage';
import { localIsoDate } from '../lib/streaks';
import type { LitePaper, Paper } from '../types/paper';

export interface Collection {
  id: string;
  name: string;
  createdAt: number;
}
export interface SavedEntry {
  paper: Paper;
  at: number;
  collections: string[];
}

export type ReadingStatus = 'to_read' | 'reading' | 'done';

export interface PaperHighlight {
  id: string;
  quote: string;
  color: 'amber' | 'sky' | 'emerald' | 'rose';
  at: number;
}

export interface PaperNote {
  status: ReadingStatus;
  text: string;
  tags: string[];
  highlights: PaperHighlight[];
  updatedAt: number;
}

const lite = (p: Paper | LitePaper): LitePaper => ({
  id: p.id,
  title: p.title,
  field: p.field,
  topics: p.topics.slice(0, 4),
});
const uid = () => Math.random().toString(36).slice(2, 10);

const emptyNote = (): PaperNote => ({
  status: 'to_read',
  text: '',
  tags: [],
  highlights: [],
  updatedAt: Date.now(),
});

interface LibraryState {
  likes: Record<string, LitePaper & { at: number }>;
  saved: Record<string, SavedEntry>;
  collections: Collection[];
  notes: Record<string, PaperNote>;
  history: Record<string, LitePaper & { at: number }>;
  readDates: Record<string, number>;
  weeklyGoal: number;
  followed: string[];
  followedAuthors: string[];
  followedJournals: string[];
  followedKeywords: string[];
  recentSearches: string[];
  hidden: string[];
  seenStories: Record<string, number>;

  toggleLike: (p: Paper) => boolean;
  toggleSave: (p: Paper) => boolean;
  markRead: (p: Paper) => void;
  toggleFollow: (key: string) => void;
  toggleFollowAuthor: (name: string) => void;
  toggleFollowJournal: (name: string) => void;
  toggleFollowKeyword: (kw: string) => void;
  hide: (id: string) => void;
  addSearch: (q: string) => void;
  removeSearch: (q: string) => void;
  clearSearches: () => void;
  markStorySeen: (field: string) => void;
  createCollection: (name: string) => string;
  renameCollection: (id: string, name: string) => void;
  deleteCollection: (id: string) => void;
  toggleInCollection: (paperId: string, collectionId: string) => void;
  setNoteText: (paper: Paper, text: string) => void;
  setPaperStatus: (paper: Paper, status: ReadingStatus) => void;
  addPaperTag: (paper: Paper, tag: string) => void;
  removePaperTag: (paperId: string, tag: string) => void;
  addHighlight: (paper: Paper, quote: string, color?: PaperHighlight['color']) => void;
  removeHighlight: (paperId: string, highlightId: string) => void;
  setWeeklyGoal: (goal: number) => void;
  reset: () => void;
}

const initial = {
  likes: {},
  saved: {},
  collections: [] as Collection[],
  notes: {} as Record<string, PaperNote>,
  history: {},
  readDates: {} as Record<string, number>,
  weeklyGoal: 10,
  followed: [] as string[],
  followedAuthors: [] as string[],
  followedJournals: [] as string[],
  followedKeywords: [] as string[],
  recentSearches: [] as string[],
  hidden: [] as string[],
  seenStories: {},
};

const toggleList = (list: string[], value: string) => {
  const clean = value.trim();
  if (!clean) return list;
  return list.includes(clean) ? list.filter((x) => x !== clean) : [...list, clean];
};

/** Ensure a paper is bookmarked if the user annotates or tracks its reading status. */
function ensureSaved(saved: Record<string, SavedEntry>, paper: Paper): Record<string, SavedEntry> {
  if (saved[paper.id]) return saved;
  return { ...saved, [paper.id]: { paper, at: Date.now(), collections: [] } };
}

export const useLibrary = create<LibraryState>()(
  persist(
    (set, get) => ({
      ...initial,
      toggleLike: (p) => {
        const liked = !!get().likes[p.id];
        set((s) => {
          const likes = { ...s.likes };
          if (liked) delete likes[p.id];
          else likes[p.id] = { ...lite(p), at: Date.now() };
          return { likes };
        });
        return !liked;
      },
      toggleSave: (p) => {
        const wasSaved = !!get().saved[p.id];
        set((s) => {
          const saved = { ...s.saved };
          if (wasSaved) delete saved[p.id];
          else saved[p.id] = { paper: p, at: Date.now(), collections: [] };
          return { saved };
        });
        return !wasSaved;
      },
      markRead: (p) => {
        if (get().history[p.id]) return;
        const today = localIsoDate();
        set((s) => {
          const entries = Object.entries({ ...s.history, [p.id]: { ...lite(p), at: Date.now() } });
          const trimmed = entries.sort((a, b) => b[1].at - a[1].at).slice(0, 500);
          return {
            history: Object.fromEntries(trimmed),
            readDates: { ...s.readDates, [today]: (s.readDates[today] ?? 0) + 1 },
          };
        });
      },
      toggleFollow: (key) => set((s) => ({ followed: toggleList(s.followed, key) })),
      toggleFollowAuthor: (name) =>
        set((s) => ({ followedAuthors: toggleList(s.followedAuthors, name) })),
      toggleFollowJournal: (name) =>
        set((s) => ({ followedJournals: toggleList(s.followedJournals, name) })),
      toggleFollowKeyword: (kw) =>
        set((s) => ({ followedKeywords: toggleList(s.followedKeywords, kw) })),
      hide: (id) => set((s) => ({ hidden: [...new Set([...s.hidden, id])] })),
      addSearch: (q) => {
        const term = q.trim();
        if (term.length < 2) return;
        set((s) => ({
          recentSearches: [term, ...s.recentSearches.filter((x) => x !== term)].slice(0, 10),
        }));
      },
      removeSearch: (q) =>
        set((s) => ({ recentSearches: s.recentSearches.filter((x) => x !== q) })),
      clearSearches: () => set({ recentSearches: [] }),
      markStorySeen: (field) =>
        set((s) => ({ seenStories: { ...s.seenStories, [field]: Date.now() } })),
      createCollection: (name) => {
        const id = uid();
        set((s) => ({
          collections: [
            ...s.collections,
            { id, name: name.trim() || 'Untitled', createdAt: Date.now() },
          ],
        }));
        return id;
      },
      renameCollection: (id, name) =>
        set((s) => ({
          collections: s.collections.map((c) =>
            c.id === id ? { ...c, name: name.trim() || c.name } : c,
          ),
        })),
      deleteCollection: (id) =>
        set((s) => ({
          collections: s.collections.filter((c) => c.id !== id),
          saved: Object.fromEntries(
            Object.entries(s.saved).map(([k, v]) => [
              k,
              { ...v, collections: v.collections.filter((c) => c !== id) },
            ]),
          ),
        })),
      toggleInCollection: (paperId, collectionId) =>
        set((s) => {
          const entry = s.saved[paperId];
          if (!entry) return s;
          const has = entry.collections.includes(collectionId);
          const collections = has
            ? entry.collections.filter((c) => c !== collectionId)
            : [...entry.collections, collectionId];
          return { saved: { ...s.saved, [paperId]: { ...entry, collections } } };
        }),
      setNoteText: (paper, text) =>
        set((s) => {
          const cur = s.notes[paper.id] ?? emptyNote();
          return {
            saved: text.trim() ? ensureSaved(s.saved, paper) : s.saved,
            notes: { ...s.notes, [paper.id]: { ...cur, text, updatedAt: Date.now() } },
          };
        }),
      setPaperStatus: (paper, status) =>
        set((s) => {
          const cur = s.notes[paper.id] ?? emptyNote();
          const today = localIsoDate();
          const bumpRead = status === 'done' && cur.status !== 'done' && !s.history[paper.id];
          return {
            saved: ensureSaved(s.saved, paper),
            notes: { ...s.notes, [paper.id]: { ...cur, status, updatedAt: Date.now() } },
            ...(bumpRead
              ? {
                  history: { ...s.history, [paper.id]: { ...lite(paper), at: Date.now() } },
                  readDates: { ...s.readDates, [today]: (s.readDates[today] ?? 0) + 1 },
                }
              : {}),
          };
        }),
      addPaperTag: (paper, raw) => {
        const tag = raw.trim().replace(/^#/, '').slice(0, 28);
        if (!tag) return;
        set((s) => {
          const cur = s.notes[paper.id] ?? emptyNote();
          if (cur.tags.includes(tag)) return s;
          return {
            saved: ensureSaved(s.saved, paper),
            notes: {
              ...s.notes,
              [paper.id]: { ...cur, tags: [...cur.tags, tag].slice(0, 10), updatedAt: Date.now() },
            },
          };
        });
      },
      removePaperTag: (paperId, tag) =>
        set((s) => {
          const cur = s.notes[paperId];
          if (!cur) return s;
          return {
            notes: {
              ...s.notes,
              [paperId]: { ...cur, tags: cur.tags.filter((t) => t !== tag), updatedAt: Date.now() },
            },
          };
        }),
      addHighlight: (paper, quote, color = 'amber') => {
        const clean = quote.trim().slice(0, 400);
        if (clean.length < 4) return;
        set((s) => {
          const cur = s.notes[paper.id] ?? emptyNote();
          return {
            saved: ensureSaved(s.saved, paper),
            notes: {
              ...s.notes,
              [paper.id]: {
                ...cur,
                highlights: [
                  { id: uid(), quote: clean, color, at: Date.now() },
                  ...cur.highlights,
                ].slice(0, 20),
                updatedAt: Date.now(),
              },
            },
          };
        });
      },
      removeHighlight: (paperId, highlightId) =>
        set((s) => {
          const cur = s.notes[paperId];
          if (!cur) return s;
          return {
            notes: {
              ...s.notes,
              [paperId]: {
                ...cur,
                highlights: cur.highlights.filter((h) => h.id !== highlightId),
                updatedAt: Date.now(),
              },
            },
          };
        }),
      setWeeklyGoal: (weeklyGoal) => set({ weeklyGoal: Math.min(100, Math.max(1, weeklyGoal)) }),
      reset: () => set({ ...initial }),
    }),
    {
      name: storageKey('library'),
      version: 2,
      storage: jsonStorage,
      migrate: (persisted) => ({
        ...initial,
        ...((persisted as Partial<LibraryState> | undefined) ?? {}),
      }),
      partialize: (s) => ({
        likes: s.likes,
        saved: s.saved,
        collections: s.collections,
        notes: s.notes,
        history: s.history,
        readDates: s.readDates,
        weeklyGoal: s.weeklyGoal,
        followed: s.followed,
        followedAuthors: s.followedAuthors,
        followedJournals: s.followedJournals,
        followedKeywords: s.followedKeywords,
        recentSearches: s.recentSearches,
        hidden: s.hidden,
        seenStories: s.seenStories,
      }),
    },
  ),
);

/** Topic keys that personalise "For You": followed topics first, then most-liked fields. */
export function personalisationTopics(s: Pick<LibraryState, 'followed' | 'likes'>): string[] {
  const counts = new Map<string, number>();
  for (const l of Object.values(s.likes)) {
    if (l.field && l.field !== 'other') counts.set(l.field, (counts.get(l.field) ?? 0) + 1);
  }
  const liked = [...counts].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  return [...new Set([...s.followed, ...liked])].slice(0, 5);
}
