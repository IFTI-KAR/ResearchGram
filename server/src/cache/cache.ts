import NodeCache from 'node-cache';
import { config } from '../config.js';

/** Fresh cache (TTL ~10 min) plus a long-lived "stale" copy used when upstreams fail. */
const fresh = new NodeCache({ stdTTL: config.cacheTtl, checkperiod: 120, useClones: false });
const stale = new NodeCache({
  stdTTL: 60 * 60 * 24,
  checkperiod: 600,
  useClones: false,
  maxKeys: 1000,
});
const inflight = new Map<string, Promise<unknown>>();

export async function cached<T>(key: string, ttl: number, fn: () => Promise<T>): Promise<T> {
  const hit = fresh.get<T>(key);
  if (hit !== undefined) return hit;
  const pending = inflight.get(key) as Promise<T> | undefined;
  if (pending) return pending;

  const p = (async () => {
    try {
      const value = await fn();
      fresh.set(key, value, ttl);
      stale.set(key, value);
      return value;
    } catch (err) {
      const old = stale.get<T>(key);
      if (old !== undefined) return old; // serve stale rather than fail
      throw err;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, p);
  return p;
}

export function cacheGet<T>(key: string): T | undefined {
  return fresh.get<T>(key);
}

export function cacheSet<T>(key: string, value: T, ttl: number): void {
  fresh.set(key, value, ttl);
  stale.set(key, value);
}

export function cacheStats() {
  return { fresh: fresh.getStats(), staleKeys: stale.keys().length };
}
