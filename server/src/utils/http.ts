import { userAgent } from '../config.js';

export class UpstreamError extends Error {
  constructor(
    public service: string,
    message: string,
    public status?: number,
  ) {
    super(`${service}: ${message}`);
    this.name = 'UpstreamError';
  }
}

interface FetchOpts {
  service: string;
  headers?: Record<string, string>;
  method?: 'GET' | 'POST';
  body?: unknown;
  timeoutMs?: number;
  retries?: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchText(url: string, opts: FetchOpts): Promise<string> {
  const { service, timeoutMs = 9000, retries = 1 } = opts;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        method: opts.method ?? 'GET',
        headers: {
          'User-Agent': userAgent,
          Accept: 'application/json, application/atom+xml, */*',
          ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
          ...opts.headers,
        },
        body: opts.body ? JSON.stringify(opts.body) : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        const err = new UpstreamError(service, `HTTP ${res.status}`, res.status);
        // only retry transient server errors; 429 is handled by caching/stale fallback
        if (res.status >= 500 && attempt < retries) {
          lastErr = err;
          await sleep(400 * (attempt + 1));
          continue;
        }
        throw err;
      }
      return await res.text();
    } catch (err) {
      if (err instanceof UpstreamError) throw err;
      lastErr = new UpstreamError(service, err instanceof Error ? err.message : 'network error');
      if (attempt < retries) await sleep(400 * (attempt + 1));
    }
  }
  throw lastErr;
}

export async function fetchJson<T>(url: string, opts: FetchOpts): Promise<T> {
  const text = await fetchText(url, opts);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new UpstreamError(opts.service, 'invalid JSON response');
  }
}
