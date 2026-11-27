export const END = 'END' as const;

/** Composite pagination state across the upstream streams. */
export interface CursorState {
  /** OpenAlex cursors keyed by stream group (field / subfield / text). */
  o?: Record<string, string>;
  /** arXiv start offset or END */
  a?: number | typeof END;
  /** Semantic Scholar offset or END */
  s?: number | typeof END;
  /** Generic cursor/page/offset for dedicated single-source streams */
  x?: string | number | typeof END;
}

export function encodeCursor(state: CursorState): string {
  return Buffer.from(JSON.stringify(state)).toString('base64url');
}

export function decodeCursor(raw: string | undefined): CursorState {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    return parsed && typeof parsed === 'object' ? (parsed as CursorState) : {};
  } catch {
    return {};
  }
}
