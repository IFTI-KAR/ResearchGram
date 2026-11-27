import { createJSONStorage, type StateStorage } from 'zustand/middleware';

/**
 * Persistence layer. Everything is namespaced by USER_ID so a future auth layer can
 * swap in a real user id (and/or a remote StateStorage that syncs with an API)
 * without touching the stores.
 */
export const USER_ID = 'local';
export const storageKey = (name: string) => `researchgram:${USER_ID}:${name}`;

const safeStorage: StateStorage = {
  getItem: (name) => {
    try {
      const val = localStorage.getItem(name);
      if (val !== null) return val;
      if (name.startsWith('researchgram:')) {
        return (
          localStorage.getItem(name.replace(/^researchgram:/, 'instaresearch:')) ??
          localStorage.getItem(name.replace(/^researchgram:/, 'abstractgram:'))
        );
      }
      return null;
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    try {
      localStorage.setItem(name, value);
    } catch {
      /* quota exceeded / private mode: ignore */
    }
  },
  removeItem: (name) => {
    try {
      localStorage.removeItem(name);
    } catch {
      /* ignore */
    }
  },
};

export const jsonStorage = createJSONStorage(() => safeStorage);

export function clearAllLocalData() {
  try {
    Object.keys(localStorage)
      .filter(
        (k) =>
          k.startsWith('researchgram:') ||
          k.startsWith('instaresearch:') ||
          k.startsWith('abstractgram:'),
      )
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}
