import type { Paper } from '../types/paper';
import { isPreprintSource } from './sources';

export function relativeDate(date: string | null | undefined, now = Date.now()): string {
  if (!date) return '';
  const t = Date.parse(date);
  if (Number.isNaN(t)) return '';
  const s = Math.max(0, Math.floor((now - t) / 1000));
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  const d = Math.floor(h / 24);
  if (s < 60) return 'now';
  if (m < 60) return `${m}m`;
  if (h < 24) return `${h}h`;
  if (d < 7) return `${d}d`;
  if (d < 30) return `${Math.floor(d / 7)}w`;
  if (d < 365) return `${Math.floor(d / 30)}mo`;
  return `${Math.floor(d / 365)}y`;
}

export function fullDate(date: string | null | undefined): string {
  if (!date) return '';
  const t = Date.parse(date);
  if (Number.isNaN(t)) return '';
  return new Date(t).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export const formatNumber = (n: number) => n.toLocaleString('en-US');

export function compactNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

export function citationsLabel(p: Pick<Paper, 'citations' | 'source'>): string {
  if (p.citations > 0)
    return `${formatNumber(p.citations)} citation${p.citations === 1 ? '' : 's'}`;
  return isPreprintSource(p.source) ? 'New preprint · no citations yet' : 'No citations yet';
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Small deterministic PRNG so covers are stable per paper. */
export function seeded(seed: number) {
  let a = seed || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function initials(name: string): string {
  const parts = name
    .replace(/[^\p{L}\s.-]/gu, '')
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]![0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]![0] ?? '') : '';
  return (first + last).toUpperCase();
}

export const surname = (name: string) => name.trim().split(/\s+/).pop() ?? name;

export const hashtag = (label: string) => `#${label.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')}`;

export const firstAuthor = (p: Pick<Paper, 'authors'>) => p.authors[0] ?? 'Unknown author';

export function avatarGradient(name: string): string {
  const h = hashString(name) % 360;
  return `linear-gradient(135deg, hsl(${h} 78% 52%), hsl(${(h + 55) % 360} 82% 42%))`;
}

export const paperPath = (id: string) => `/paper/${encodeURIComponent(id)}`;
export const topicPath = (key: string) => `/topic/${encodeURIComponent(key)}`;
export const absoluteUrl = (path: string) => `${window.location.origin}${path}`;
