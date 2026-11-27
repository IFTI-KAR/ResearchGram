import type {
  CitationGraph,
  DigestResult,
  FeedQuery,
  FeedResponse,
  GlossaryResult,
  Paper,
  ReviewResult,
  SimplifyResponse,
  StudyDeckResult,
  TranslateResult,
} from '../types/paper';

const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? '';

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, init);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ApiError(navigator.onLine ? 'Cannot reach the server.' : 'You are offline.', 0);
  }
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string; message?: string };
      if (body.error || body.message) message = body.error ?? body.message ?? message;
    } catch {
      /* ignore */
    }
    throw new ApiError(message, res.status);
  }
  return (await res.json()) as T;
}

const get = <T>(path: string, signal?: AbortSignal) => request<T>(path, { signal });
const post = <T>(path: string, body: unknown, signal?: AbortSignal) =>
  request<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });

export function fetchFeed(q: FeedQuery, cursor?: string | null, signal?: AbortSignal) {
  const p = new URLSearchParams();
  if (q.topics.length) p.set('topic', q.topics.join(','));
  if (q.authors?.length) p.set('authors', q.authors.join(','));
  if (q.journals?.length) p.set('journals', q.journals.join(','));
  if (q.keywords?.length) p.set('keywords', q.keywords.join(','));
  p.set('sort', q.sort);
  if (q.q) p.set('q', q.q);
  if (q.source) p.set('source', q.source);
  if (q.yearFrom) p.set('yearFrom', String(q.yearFrom));
  if (q.yearTo) p.set('yearTo', String(q.yearTo));
  if (q.oaOnly) p.set('oa', '1');
  if (q.pubType && q.pubType !== 'all') p.set('type', q.pubType);
  if (q.minCitations) p.set('minCitations', String(q.minCitations));
  if (q.author) p.set('author', q.author);
  if (q.journal) p.set('journal', q.journal);
  if (q.excludeRetracted) p.set('noRetracted', '1');
  p.set('limit', String(q.limit ?? 20));
  if (cursor) p.set('cursor', cursor);
  return get<FeedResponse>(`/api/feed?${p}`, signal);
}

export const fetchPaper = (id: string, signal?: AbortSignal) =>
  get<{ paper: Paper }>(`/api/paper/${encodeURIComponent(id)}`, signal).then((r) => r.paper);

export const fetchRelated = (id: string, signal?: AbortSignal) =>
  get<{ papers: Paper[] }>(`/api/paper/${encodeURIComponent(id)}/related`, signal).then(
    (r) => r.papers,
  );

export const fetchCitationGraph = (id: string, signal?: AbortSignal) =>
  get<CitationGraph>(`/api/paper/${encodeURIComponent(id)}/graph`, signal);

export const fetchExplore = (signal?: AbortSignal) =>
  get<{ sections: { field: string; label: string; papers: Paper[] }[] }>('/api/explore', signal);

export const fetchTrending = (signal?: AbortSignal) =>
  get<{ papers: Paper[] }>('/api/trending', signal).then((r) => r.papers);

export const requestSimplify = (paper: Pick<Paper, 'id' | 'title' | 'abstract'>) =>
  post<SimplifyResponse>('/api/simplify', {
    paperId: paper.id,
    title: paper.title,
    abstract: paper.abstract,
  });

export const requestLiteratureReview = (papers: Paper[], focus?: string) =>
  post<ReviewResult>('/api/review', { papers, focus: focus?.trim() || undefined });

export const requestGlossary = (term: string, context?: string) =>
  post<GlossaryResult>('/api/glossary', { term, context });

export const requestStudyDeck = (paper: Pick<Paper, 'id' | 'title' | 'abstract'>) =>
  post<StudyDeckResult>('/api/flashcards', {
    paperId: paper.id,
    title: paper.title,
    abstract: paper.abstract,
  });

export const requestTranslation = (
  paper: Pick<Paper, 'id' | 'title' | 'abstract'>,
  targetLang: string,
) =>
  post<TranslateResult>('/api/translate', {
    paperId: paper.id,
    title: paper.title,
    abstract: paper.abstract,
    targetLang,
  });

export const requestDigest = (payload: {
  topics: string[];
  authors: string[];
  journals: string[];
  keywords: string[];
  period: 'daily' | 'weekly';
  email?: string;
}) => post<DigestResult>('/api/digest', payload);

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

/** Streams Ask This Paper responses over Server-Sent Events (SSE). */
export async function streamPaperChat(
  paper: Paper,
  messages: ChatTurn[],
  callbacks: {
    onDelta: (chunk: string) => void;
    onMeta?: (meta: { usedFullText: boolean }) => void;
    onUnavailable?: (message: string) => void;
  },
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch(`${BASE}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      paperId: paper.id,
      title: paper.title,
      authors: paper.authors,
      journal: paper.journal,
      year: paper.year,
      doi: paper.doi,
      pdfUrl: paper.pdfUrl,
      abstract: paper.abstract,
      messages,
    }),
    signal,
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(body.error ?? `Chat failed (${res.status})`, res.status);
  }
  if (!res.body) throw new ApiError('Streaming not supported in this browser.', 0);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop() ?? '';
    for (const raw of lines) {
      const line = raw.trim();
      if (!line.startsWith('data:')) continue;
      const json = line.slice(5).trim();
      if (!json) continue;
      let evt: {
        delta?: string;
        meta?: { usedFullText?: boolean };
        available?: boolean;
        message?: string;
        error?: string;
      };
      try {
        evt = JSON.parse(json) as typeof evt;
      } catch {
        continue;
      }
      if (evt.available === false) {
        callbacks.onUnavailable?.(evt.message ?? 'LLM not configured.');
        return;
      }
      if (evt.error) throw new ApiError(evt.error, 502);
      if (evt.meta) callbacks.onMeta?.({ usedFullText: Boolean(evt.meta.usedFullText) });
      if (evt.delta) callbacks.onDelta(evt.delta);
    }
  }
}
