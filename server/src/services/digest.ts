import { config } from '../config.js';
import type { Paper } from '../types.js';
import { dedupePapers } from '../utils/dedupe.js';
import { findField } from './fields.js';
import { fetchOpenAlexPage, resolveOpenAlexSourceIds } from './openalex.js';

export interface DigestRequest {
  topics: string[];
  authors: string[];
  journals: string[];
  keywords: string[];
  period: 'daily' | 'weekly';
  email?: string;
}

export interface DigestSection {
  kind: 'topic' | 'author' | 'journal' | 'keyword';
  label: string;
  papers: Paper[];
}

export interface DigestResult {
  period: 'daily' | 'weekly';
  generatedAt: string;
  totalPapers: number;
  sections: DigestSection[];
  markdown: string;
  html: string;
  emailConfigured: boolean;
  emailSent: boolean;
  emailMessage?: string;
}

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const isoDaysAgo = (days: number) =>
  new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

export function renderDigestMarkdown(
  sections: DigestSection[],
  period: 'daily' | 'weekly',
): string {
  const title =
    period === 'daily'
      ? 'Researchgram Daily Research Digest'
      : 'Researchgram Weekly Research Digest';
  const lines = [`# ${title}`, `_Generated ${new Date().toISOString().slice(0, 10)}_`, ''];
  for (const s of sections) {
    lines.push(`## ${s.label} (${s.kind})`, '');
    for (const p of s.papers) {
      const author = p.authors[0]
        ? `${p.authors[0]}${p.authors.length > 1 ? ' et al.' : ''}`
        : 'Unknown author';
      const link = p.doi ? `https://doi.org/${p.doi}` : p.url;
      lines.push(
        `- **[${p.title}](${link})** — ${author} (${p.journal}, ${p.year ?? ''}) · ${p.citations} citations`,
      );
      lines.push(`  > ${p.abstract.slice(0, 240)}${p.abstract.length > 240 ? '…' : ''}`);
    }
    lines.push('');
  }
  return lines.join('\n').trim();
}

export function renderDigestHtml(sections: DigestSection[], period: 'daily' | 'weekly'): string {
  const title =
    period === 'daily'
      ? 'Researchgram Daily Research Digest'
      : 'Researchgram Weekly Research Digest';
  const blocks = sections
    .map(
      (s) => `
      <h2 style="font-size:16px;margin:24px 0 8px;border-bottom:1px solid #e5e5e5;padding-bottom:6px;">
        ${esc(s.label)} <span style="font-size:12px;color:#737373;font-weight:400;">(${esc(s.kind)})</span>
      </h2>
      ${s.papers
        .map((p) => {
          const author = p.authors[0]
            ? `${p.authors[0]}${p.authors.length > 1 ? ' et al.' : ''}`
            : 'Unknown author';
          const link = p.doi ? `https://doi.org/${p.doi}` : p.url;
          return `<div style="margin:12px 0;padding:12px;border:1px solid #e5e5e5;border-radius:8px;">
            <a href="${esc(link)}" style="color:#0069c0;font-weight:700;text-decoration:none;font-size:15px;">${esc(p.title)}</a>
            <div style="font-size:12px;color:#737373;margin:4px 0 6px;">${esc(author)} · ${esc(p.journal)} · ${p.citations} citations</div>
            <p style="margin:0;font-size:13px;line-height:1.5;color:#262626;">${esc(p.abstract.slice(0, 280))}${p.abstract.length > 280 ? '…' : ''}</p>
          </div>`;
        })
        .join('')}`,
    )
    .join('');

  return `<!doctype html><html><body style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:640px;margin:0 auto;padding:24px;color:#262626;">
    <h1 style="font-size:22px;margin:0 0 4px;">${esc(title)}</h1>
    <p style="margin:0 0 16px;font-size:13px;color:#737373;">Fresh papers from your followed topics, authors, journals, and keywords.</p>
    ${blocks || '<p>No new papers matched this period.</p>'}
  </body></html>`;
}

export async function generateDigest(req: DigestRequest): Promise<DigestResult> {
  const days = req.period === 'daily' ? 7 : 30;
  const fromFilter = `from_publication_date:${isoDaysAgo(days)}`;

  const tasks: { kind: DigestSection['kind']; label: string; run: () => Promise<Paper[]> }[] = [];

  for (const t of req.topics.slice(0, 4)) {
    const f = findField(t);
    tasks.push({
      kind: 'topic',
      label: f?.label ?? t,
      run: async () => {
        const filters = f?.oa
          ? [fromFilter, `primary_topic.${f.oa.key}.id:${f.oa.ids.join('|')}`]
          : [fromFilter];
        const r = await fetchOpenAlexPage({
          filters,
          search: f ? undefined : `"${t.replace(/["()]/g, ' ')}"`,
          sort: 'latest',
          cursor: '*',
          perPage: 5,
        });
        return r.papers;
      },
    });
  }

  for (const author of req.authors.slice(0, 3)) {
    tasks.push({
      kind: 'author',
      label: author,
      run: async () => {
        const r = await fetchOpenAlexPage({
          filters: [`raw_author_name.search:${author.replace(/[,|]/g, ' ')}`],
          sort: 'latest',
          cursor: '*',
          perPage: 5,
        });
        return r.papers;
      },
    });
  }

  for (const journal of req.journals.slice(0, 3)) {
    tasks.push({
      kind: 'journal',
      label: journal,
      run: async () => {
        const ids = await resolveOpenAlexSourceIds(journal);
        if (!ids.length) return [];
        const r = await fetchOpenAlexPage({
          filters: [`primary_location.source.id:${ids.join('|')}`],
          sort: 'latest',
          cursor: '*',
          perPage: 5,
        });
        return r.papers;
      },
    });
  }

  for (const kw of req.keywords.slice(0, 3)) {
    const cleanKw = kw.replace(/["(),|]/g, ' ').trim();
    tasks.push({
      kind: 'keyword',
      label: kw,
      run: async () => {
        const r = await fetchOpenAlexPage({
          filters: [fromFilter, `title_and_abstract.search:"${cleanKw}"`],
          search: `"${cleanKw}"`,
          sort: 'relevance',
          cursor: '*',
          perPage: 5,
        });
        return r.papers;
      },
    });
  }

  if (tasks.length === 0) {
    tasks.push({
      kind: 'topic',
      label: 'Trending Research',
      run: async () => {
        const r = await fetchOpenAlexPage({
          filters: [],
          sort: 'trending',
          cursor: '*',
          perPage: 8,
        });
        return r.papers;
      },
    });
  }

  const settled = await Promise.allSettled(
    tasks.map(async (t) => ({
      kind: t.kind,
      label: t.label,
      papers: dedupePapers(await t.run()).slice(0, 4),
    })),
  );
  const sections = settled.flatMap((s) =>
    s.status === 'fulfilled' && s.value.papers.length > 0 ? [s.value] : [],
  );

  const totalPapers = sections.reduce((sum, s) => sum + s.papers.length, 0);
  const markdown = renderDigestMarkdown(sections, req.period);
  const html = renderDigestHtml(sections, req.period);

  const emailConfigured = config.digestEmailEnabled && config.resendApiKey.length > 0;
  let emailSent = false;
  let emailMessage: string | undefined;

  if (req.email) {
    if (!emailConfigured) {
      emailMessage =
        'Email sending is disabled. Set DIGEST_EMAIL_ENABLED=true and RESEND_API_KEY in .env to deliver digests by email.';
    } else {
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${config.resendApiKey}`,
          },
          body: JSON.stringify({
            from: config.digestFromEmail,
            to: [req.email],
            subject:
              req.period === 'daily'
                ? 'Your Researchgram Daily Research Digest'
                : 'Your Researchgram Weekly Research Digest',
            html,
          }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) {
          emailMessage = `Email provider returned HTTP ${res.status}`;
        } else {
          emailSent = true;
          emailMessage = `Digest sent to ${req.email}`;
        }
      } catch (e) {
        emailMessage = e instanceof Error ? e.message : 'Email delivery failed';
      }
    }
  }

  return {
    period: req.period,
    generatedAt: new Date().toISOString(),
    totalPapers,
    sections,
    markdown,
    html,
    emailConfigured,
    emailSent,
    emailMessage,
  };
}
