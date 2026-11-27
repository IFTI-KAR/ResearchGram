import { toast } from '../store/ui';
import { absoluteUrl, paperPath } from './format';
import type { Paper } from '../types/paper';

export async function copyText(text: string, success = 'Copied to clipboard') {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  toast(success);
}

export const paperLink = (p: Pick<Paper, 'id'>) => absoluteUrl(paperPath(p.id));

/** Web Share API with copy-link fallback. */
export async function sharePaper(p: Paper) {
  const url = paperLink(p);
  if (navigator.share) {
    try {
      await navigator.share({
        title: p.title,
        text: p.tldr ?? p.abstract.slice(0, 140) + '…',
        url,
      });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
    }
  }
  await copyText(url, 'Link copied');
}
