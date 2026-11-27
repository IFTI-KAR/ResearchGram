import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { jsonStorage, storageKey } from '../lib/storage';

export type Theme = 'light' | 'dark' | 'system';
export type FontSize = 'sm' | 'md' | 'lg' | 'xl';

export const FONT_SIZES: Record<FontSize, string> = {
  sm: '14px',
  md: '16px',
  lg: '18px',
  xl: '20px',
};
export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'pt', label: 'Português' },
  { code: 'zh-CN', label: '中文' },
  { code: 'ja', label: '日本語' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'bn', label: 'বাংলা' },
  { code: 'ar', label: 'العربية' },
] as const;

interface SettingsState {
  theme: Theme;
  fontSize: FontSize;
  /** Preferred language: used for text-to-speech voice and the "Translate" action. */
  language: string;
  readSize: number;
  set: (patch: Partial<Omit<SettingsState, 'set'>>) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      theme: 'system',
      fontSize: 'md',
      language: 'en',
      readSize: 20,
      set: (patch) => set(patch),
    }),
    {
      name: storageKey('settings'),
      version: 1,
      storage: jsonStorage,
      partialize: (s) => ({
        theme: s.theme,
        fontSize: s.fontSize,
        language: s.language,
        readSize: s.readSize,
      }),
    },
  ),
);
