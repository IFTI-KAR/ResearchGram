import { Check, Copy, Download, X } from 'lucide-react';
import { useState } from 'react';
import {
  collectionToBibTeX,
  collectionToBibliography,
  collectionToCSLJson,
  collectionToCSV,
  collectionToRIS,
  downloadFile,
  formatCitation,
  inTextCitation,
  TEXT_CITATION_STYLES,
  toBibTeX,
  toCSLJson,
  toRIS,
  type CitationStyle,
  type TextCitationStyle,
} from '../lib/citation';
import { copyText } from '../lib/share';
import type { Paper } from '../types/paper';
import { Dialog } from './Dialog';

const STYLES: { id: CitationStyle; label: string }[] = [
  ...TEXT_CITATION_STYLES,
  { id: 'bibtex', label: 'BibTeX' },
  { id: 'ris', label: 'RIS' },
  { id: 'csl', label: 'CSL-JSON' },
];

const isTextStyle = (s: CitationStyle): s is TextCitationStyle =>
  s !== 'bibtex' && s !== 'ris' && s !== 'csl';

export function CitationModal({
  paper,
  open,
  onClose,
}: {
  paper: Paper;
  open: boolean;
  onClose: () => void;
}) {
  const [style, setStyle] = useState<CitationStyle>('apa');
  const [copied, setCopied] = useState(false);
  const formatted = formatCitation(paper, style);
  const inText = isTextStyle(style) ? inTextCitation(paper, style) : null;
  const slug = paper.id.replace(/[^a-z0-9_-]/gi, '_');

  const copy = async () => {
    await copyText(formatted, `${style.toUpperCase()} citation copied`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      label="Cite and export"
      className="md:!w-[min(600px,94vw)]"
    >
      <div>
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="text-base font-semibold">Cite &amp; Export</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-1 hover:bg-hover">
            <X className="size-5" />
          </button>
        </div>

        <div className="p-4">
          <div role="tablist" aria-label="Citation format" className="flex flex-wrap gap-1.5">
            {STYLES.map((s) => (
              <button
                key={s.id}
                role="tab"
                aria-selected={style === s.id}
                onClick={() => setStyle(s.id)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  style === s.id ? 'bg-fg text-bg' : 'bg-hover text-fg hover:bg-line'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {inText && (
            <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs">
              <span className="truncate text-muted">
                In-text: <code className="font-mono font-semibold text-fg">{inText}</code>
              </span>
              <button
                type="button"
                onClick={() => void copyText(inText, 'In-text citation copied')}
                className="inline-flex shrink-0 items-center gap-1 font-semibold text-accent hover:underline"
              >
                <Copy className="size-3" /> Copy
              </button>
            </div>
          )}

          <pre className="mt-2.5 max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-line bg-surface p-3 font-mono text-xs leading-relaxed">
            {formatted}
          </pre>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              onClick={() => void copy()}
              data-autofocus
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-bg hover:opacity-90"
            >
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              Copy {style.toUpperCase()}
            </button>
            <button
              onClick={() =>
                downloadFile(toBibTeX(paper) + '\n', `${slug}.bib`, 'application/x-bibtex')
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-hover px-3 py-2 text-xs font-semibold hover:bg-line"
            >
              <Download className="size-3.5" /> .bib
            </button>
            <button
              onClick={() =>
                downloadFile(
                  toRIS(paper) + '\r\n',
                  `${slug}.ris`,
                  'application/x-research-info-systems',
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-hover px-3 py-2 text-xs font-semibold hover:bg-line"
            >
              <Download className="size-3.5" /> .ris (Zotero / EndNote)
            </button>
            <button
              onClick={() =>
                downloadFile(toCSLJson(paper) + '\n', `${slug}.csl.json`, 'application/json')
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-hover px-3 py-2 text-xs font-semibold hover:bg-line"
            >
              <Download className="size-3.5" /> CSL-JSON
            </button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

/** Multi-paper bibliography & citation manager export modal (Saved folders & Lit Review). */
export function BulkCitationModal({
  papers,
  title = 'Export Citations',
  slug = 'researchgram-citations',
  open,
  onClose,
}: {
  papers: Paper[];
  title?: string;
  slug?: string;
  open: boolean;
  onClose: () => void;
}) {
  const [style, setStyle] = useState<CitationStyle>('apa');
  const [copied, setCopied] = useState(false);

  const preview = isTextStyle(style)
    ? collectionToBibliography(papers, style)
    : style === 'bibtex'
      ? collectionToBibTeX(papers)
      : style === 'ris'
        ? collectionToRIS(papers)
        : collectionToCSLJson(papers);

  const copy = async () => {
    await copyText(preview, `Copied ${papers.length} ${style.toUpperCase()} citations`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <Dialog open={open} onClose={onClose} label={title} className="md:!w-[min(640px,94vw)]">
      <div>
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div>
            <h2 className="text-base font-semibold">{title}</h2>
            <p className="text-xs text-muted">
              {papers.length} paper{papers.length === 1 ? '' : 's'} ready for Zotero, Mendeley,
              EndNote, Overleaf, or Word
            </p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-1 hover:bg-hover">
            <X className="size-5" />
          </button>
        </div>

        <div className="p-4">
          <div role="tablist" aria-label="Citation format" className="flex flex-wrap gap-1.5">
            {STYLES.map((s) => (
              <button
                key={s.id}
                role="tab"
                aria-selected={style === s.id}
                onClick={() => setStyle(s.id)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  style === s.id ? 'bg-fg text-bg' : 'bg-hover text-fg hover:bg-line'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <pre className="mt-3 max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-line bg-surface p-3 font-mono text-xs leading-relaxed">
            {preview}
          </pre>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              onClick={() => void copy()}
              data-autofocus
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-bg hover:opacity-90"
            >
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              Copy all ({style.toUpperCase()})
            </button>
            <button
              onClick={() =>
                downloadFile(collectionToBibTeX(papers), `${slug}.bib`, 'application/x-bibtex')
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-hover px-3 py-2 text-xs font-semibold hover:bg-line"
            >
              <Download className="size-3.5" /> .bib
            </button>
            <button
              onClick={() =>
                downloadFile(
                  collectionToRIS(papers),
                  `${slug}.ris`,
                  'application/x-research-info-systems',
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-hover px-3 py-2 text-xs font-semibold hover:bg-line"
            >
              <Download className="size-3.5" /> .ris
            </button>
            <button
              onClick={() =>
                downloadFile(collectionToCSLJson(papers), `${slug}.csl.json`, 'application/json')
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-hover px-3 py-2 text-xs font-semibold hover:bg-line"
            >
              <Download className="size-3.5" /> CSL-JSON
            </button>
            <button
              onClick={() =>
                downloadFile(collectionToCSV(papers), `${slug}.csv`, 'text/csv;charset=utf-8')
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-hover px-3 py-2 text-xs font-semibold hover:bg-line"
            >
              <Download className="size-3.5" /> .csv
            </button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
