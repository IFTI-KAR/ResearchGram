import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

export function useDebounce<T>(value: T, delay = 400): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

export function useOnline(): boolean {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener('online', cb);
      window.addEventListener('offline', cb);
      return () => {
        window.removeEventListener('online', cb);
        window.removeEventListener('offline', cb);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}

/**
 * IntersectionObserver-based sentinel for infinite scroll. `watch` should change whenever new
 * data arrives so the observer re-fires if the sentinel is still on screen.
 */
export function useSentinel(onVisible: () => void, enabled: boolean, watch: unknown) {
  const ref = useRef<HTMLDivElement | null>(null);
  const cb = useRef(onVisible);
  useEffect(() => {
    cb.current = onVisible;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) cb.current();
      },
      { rootMargin: '900px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [enabled, watch]);
  return ref;
}

/** Pull-to-refresh for touch devices; only active when scrolled to the very top. */
export function usePullToRefresh(onRefresh: () => Promise<unknown> | void, enabled = true) {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const cb = useRef(onRefresh);
  useEffect(() => {
    cb.current = onRefresh;
  });

  useEffect(() => {
    if (!enabled) return;
    let startY: number | null = null;
    let dist = 0;
    const onStart = (e: TouchEvent) => {
      startY = window.scrollY <= 0 && e.touches.length === 1 ? e.touches[0]!.clientY : null;
      dist = 0;
    };
    const onMove = (e: TouchEvent) => {
      if (startY === null) return;
      dist = Math.max(0, e.touches[0]!.clientY - startY);
      if (window.scrollY > 0) {
        startY = null;
        setPull(0);
        return;
      }
      setPull(Math.min(90, dist * 0.5));
    };
    const onEnd = async () => {
      if (startY === null) return;
      const triggered = dist * 0.5 > 60;
      startY = null;
      setPull(0);
      if (triggered) {
        setRefreshing(true);
        try {
          await cb.current();
        } finally {
          setTimeout(() => setRefreshing(false), 400);
        }
      }
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onEnd);
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
    };
  }, [enabled]);

  return { pull, refreshing };
}

const SITE_ORIGIN = 'https://researchgram.vercel.app';
const DEFAULT_ROBOTS =
  'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

/** Sets document title, description, canonical URL, robots, Open Graph, and JSON-LD (client side). */
export function useDocumentMeta(
  meta: {
    title: string;
    description?: string;
    canonicalPath?: string;
    noindex?: boolean;
    jsonLd?: Record<string, unknown> | null;
  } | null,
) {
  const title = meta?.title;
  const description = meta?.description;
  const canonicalPath = meta?.canonicalPath;
  const noindex = meta?.noindex ?? false;
  const jsonLdStr = meta?.jsonLd ? JSON.stringify(meta.jsonLd) : null;

  useEffect(() => {
    if (!title) return;
    const prevTitle = document.title;
    const fullTitle = title.includes('Researchgram') ? title : `${title} · Researchgram`;
    document.title = fullTitle;

    const touched: [Element, string, string | null][] = [];
    const setAttr = (sel: string, attr: string, value: string) => {
      const el = document.querySelector(sel);
      if (el) {
        touched.push([el, attr, el.getAttribute(attr)]);
        el.setAttribute(attr, value);
      }
    };

    setAttr('meta[property="og:title"]', 'content', fullTitle);
    setAttr('meta[name="twitter:title"]', 'content', fullTitle);
    setAttr('meta[name="robots"]', 'content', noindex ? 'noindex, nofollow' : DEFAULT_ROBOTS);

    if (description) {
      setAttr('meta[name="description"]', 'content', description);
      setAttr('meta[property="og:description"]', 'content', description);
      setAttr('meta[name="twitter:description"]', 'content', description);
    }

    if (canonicalPath) {
      const canonicalUrl = `${SITE_ORIGIN}${canonicalPath.startsWith('/') ? canonicalPath : `/${canonicalPath}`}`;
      setAttr('link[rel="canonical"]', 'href', canonicalUrl);
      setAttr('meta[property="og:url"]', 'content', canonicalUrl);
    }

    let ldScript: HTMLScriptElement | null = null;
    if (jsonLdStr) {
      ldScript = document.createElement('script');
      ldScript.type = 'application/ld+json';
      ldScript.dataset.rgJsonld = 'true';
      ldScript.textContent = jsonLdStr;
      document.head.appendChild(ldScript);
    }

    return () => {
      document.title = prevTitle;
      touched.forEach(([el, attr, v]) => v !== null && el.setAttribute(attr, v));
      ldScript?.remove();
    };
  }, [title, description, canonicalPath, noindex, jsonLdStr]);
}
