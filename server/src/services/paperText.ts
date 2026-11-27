import { cached } from '../cache/cache.js';
import { cleanText } from '../utils/abstract.js';
import { fetchText } from '../utils/http.js';

const MAX_FULLTEXT_CHARS = 14_000;

/**
 * Best-effort extraction of open-access full text (primarily arXiv HTML versions)
 * so "Ask this paper" can answer deep method/dataset questions beyond the abstract.
 */
export async function fetchOpenAccessFullText(opts: {
  paperId?: string;
  doi?: string | null;
  pdfUrl?: string | null;
}): Promise<string | null> {
  const arxivId = extractArxivId(opts);
  if (!arxivId) return null;

  return cached(`fulltext:${arxivId}`, 60 * 60, async () => {
    try {
      const html = await fetchText(`https://arxiv.org/html/${encodeURIComponent(arxivId)}`, {
        service: 'arXivHTML',
        timeoutMs: 5000,
        retries: 0,
      });
      const article = html.match(/<article[\s\S]*?<\/article>/i)?.[0] ?? html;
      const stripped = article
        .replace(/<(script|style|nav|footer|figure|table|math)[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<h[1-6][^>]*>/gi, '\n\n## ')
        .replace(/<\/h[1-6]>/gi, '\n')
        .replace(/<p[^>]*>/gi, '\n');
      const cleaned = cleanText(stripped);
      return cleaned.length > 600 ? cleaned.slice(0, MAX_FULLTEXT_CHARS) : null;
    } catch {
      return null;
    }
  });
}

function extractArxivId(opts: {
  paperId?: string;
  doi?: string | null;
  pdfUrl?: string | null;
}): string | null {
  if (opts.paperId?.startsWith('arxiv:')) return opts.paperId.slice(6);
  const doiMatch = opts.doi?.match(/10\.48550\/arXiv\.([\w.-]+)/i);
  if (doiMatch) return doiMatch[1]!;
  const pdfMatch = opts.pdfUrl?.match(/arxiv\.org\/(?:pdf|abs|html)\/([\d.]+(?:v\d+)?)/i);
  if (pdfMatch) return pdfMatch[1]!.replace(/\.pdf$/i, '');
  return null;
}
