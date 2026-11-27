import { create } from 'zustand';
import type { Paper } from '../types/paper';

export interface Toast {
  id: number;
  message: string;
  action?: { label: string; run: () => void };
}

interface UiState {
  toasts: Toast[];
  /** Story field currently filtering the home feed (null = no filter). */
  activeField: string | null;
  /** Bumped to force the personalised feed to recompute (pull to refresh). */
  refreshToken: number;
  /** Story viewer open for this field. */
  storyOpen: string | null;
  /** Paper whose "add to collection" picker is open. */
  pickerPaper: Paper | null;
  openPicker: (p: Paper | null) => void;
  setActiveField: (f: string | null) => void;
  openStory: (f: string | null) => void;
  refresh: () => void;
  dismiss: (id: number) => void;
}

let nextId = 1;
export const useUi = create<UiState>((set) => ({
  toasts: [],
  activeField: null,
  refreshToken: 0,
  storyOpen: null,
  pickerPaper: null,
  openPicker: (pickerPaper) => set({ pickerPaper }),
  setActiveField: (activeField) => set({ activeField }),
  openStory: (storyOpen) => set({ storyOpen }),
  refresh: () => set((s) => ({ refreshToken: s.refreshToken + 1 })),
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

export function toast(message: string, action?: Toast['action']) {
  const id = nextId++;
  useUi.setState((s) => ({ toasts: [...s.toasts.slice(-2), { id, message, action }] }));
  setTimeout(() => useUi.getState().dismiss(id), action ? 5000 : 2600);
}
