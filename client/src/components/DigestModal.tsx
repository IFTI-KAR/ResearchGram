import { Bell, Copy, Download, Loader2, Mail, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { requestDigest } from '../lib/api';
import { downloadFile } from '../lib/citation';
import { formatNumber, paperPath } from '../lib/format';
import { copyText } from '../lib/share';
import { useLibrary } from '../store/library';
import type { DigestResult } from '../types/paper';
import { Dialog } from './Dialog';

export function DigestModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const followed = useLibrary((s) => s.followed);
  const followedAuthors = useLibrary((s) => s.followedAuthors);
  const followedJournals = useLibrary((s) => s.followedJournals);
  const followedKeywords = useLibrary((s) => s.followedKeywords);

  const [period, setPeriod] = useState<'daily' | 'weekly'>('weekly');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [digest, setDigest] = useState<DigestResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const generate = async (withEmail = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await requestDigest({
        topics: followed,
        authors: followedAuthors,
        journals: followedJournals,
        keywords: followedKeywords,
        period,
        email: withEmail ? email.trim() : undefined,
      });
      setDigest(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not build digest');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      label="Research digest"
      className="md:!w-[min(640px,95vw)] max-h-[88dvh]"
    >
      <div className="flex max-h-[85dvh] flex-col">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Bell className="size-4 text-accent" /> Research Digest Generator
          </h2>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-1 hover:bg-hover">
            <X className="size-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="radiogroup"
              aria-label="Digest period"
              className="inline-flex rounded-lg bg-hover p-1"
            >
              {(['daily', 'weekly'] as const).map((p) => (
                <button
                  key={p}
                  role="radio"
                  aria-checked={period === p}
                  onClick={() => setPeriod(p)}
                  className={`rounded-md px-3 py-1 text-xs font-semibold capitalize ${
                    period === p ? 'bg-bg text-fg shadow-xs' : 'text-muted'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
            <button
              onClick={() => void generate(false)}
              disabled={loading}
              data-autofocus
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-bg hover:opacity-90 disabled:opacity-50"
            >
              {loading && <Loader2 className="size-3.5 animate-spin" />}
              Generate {period} digest
            </button>
          </div>

          <p className="text-xs text-muted">
            Aggregates fresh papers across {followed.length} topics, {followedAuthors.length}{' '}
            authors, {followedJournals.length} journals, and {followedKeywords.length} keywords.
          </p>

          {error && <p className="text-xs text-like">{error}</p>}

          {digest && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => void copyText(digest.markdown, 'Markdown digest copied')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-hover px-3 py-1.5 text-xs font-semibold hover:bg-line"
                >
                  <Copy className="size-3.5" /> Copy Markdown
                </button>
                <button
                  onClick={() =>
                    downloadFile(
                      digest.html,
                      `researchgram-${digest.period}-digest.html`,
                      'text/html;charset=utf-8',
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-hover px-3 py-1.5 text-xs font-semibold hover:bg-line"
                >
                  <Download className="size-3.5" /> Download HTML
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (email.trim()) void generate(true);
                }}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface p-3"
              >
                <Mail className="size-4 text-muted" aria-hidden="true" />
                <input
                  id="digest-email"
                  name="digestEmail"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Send this digest to email (optional)…"
                  className="min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-muted"
                />
                <button
                  type="submit"
                  disabled={!email.trim() || loading}
                  className="rounded-lg bg-fg px-3 py-1.5 text-xs font-semibold text-bg disabled:opacity-40"
                >
                  Send email
                </button>
              </form>
              {digest.emailMessage && (
                <p
                  className={`text-xs ${digest.emailSent ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted'}`}
                >
                  {digest.emailMessage}
                </p>
              )}

              {digest.sections.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted">
                  No matching papers found for this period.
                </p>
              ) : (
                digest.sections.map((s) => (
                  <section key={`${s.kind}-${s.label}`} className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-muted">
                      {s.label} <span className="font-normal">({s.kind})</span>
                    </h3>
                    <ul className="divide-y divide-line rounded-xl border border-line">
                      {s.papers.map((p) => (
                        <li key={p.id}>
                          <Link
                            to={paperPath(p.id)}
                            onClick={onClose}
                            className="block px-3 py-2.5 text-xs hover:bg-hover"
                          >
                            <p className="font-semibold">{p.title}</p>
                            <p className="mt-0.5 text-muted">
                              {p.authors[0] ?? 'Unknown'} · {p.journal} ·{' '}
                              {formatNumber(p.citations)} citations
                            </p>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </Dialog>
  );
}
