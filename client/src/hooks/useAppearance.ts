import { useEffect } from 'react';
import { FONT_SIZES, useSettings } from '../store/settings';

/** Applies theme (light/dark/system) and base font size to <html>. */
export function useAppearance() {
  const theme = useSettings((s) => s.theme);
  const fontSize = useSettings((s) => s.fontSize);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches);
      document.documentElement.classList.toggle('dark', dark);
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', dark ? '#000000' : '#ffffff');
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  useEffect(() => {
    document.documentElement.style.fontSize = FONT_SIZES[fontSize];
  }, [fontSize]);
}

export function useIsDark() {
  const theme = useSettings((s) => s.theme);
  return (
    theme === 'dark' ||
    (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  );
}
