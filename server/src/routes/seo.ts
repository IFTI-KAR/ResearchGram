import fs from 'node:fs';
import path from 'node:path';
import { Router, type Request } from 'express';
import { cached } from '../cache/cache.js';
import { config } from '../config.js';
import { getExplore, getTrending } from '../services/explore.js';
import { FIELDS, findField } from '../services/fields.js';
import type { Paper, Source } from '../types.js';
import { loadPaper, VALID_PAPER_ID } from './api.js';

export const SITE_ORIGIN = 'https://researchgram.vercel.app';
const OG_IMAGE = `${SITE_ORIGIN}/og-image.png`;

export const SEO_SOURCES: { id: Source; label: string; blurb: string }[] = [
  {
    id: 'ieee',
    label: 'IEEE Xplore',
    blurb: 'electrical engineering, computer science, AI, and signal processing papers',
  },
  {
    id: 'acm',
    label: 'ACM Digital Library',
    blurb: 'computing, systems, HCI, security, and machine learning publications',
  },
  {
    id: 'springer',
    label: 'Springer Nature',
    blurb: 'peer-reviewed science, technology, engineering, and medicine journals',
  },
  {
    id: 'nature',
    label: 'Nature',
    blurb: 'high-impact multidisciplinary scientific research articles',
  },
  {
    id: 'elsevier',
    label: 'Elsevier',
    blurb: 'scientific, technical, and medical research publications',
  },
  {
    id: 'wiley',
    label: 'Wiley',
    blurb: 'peer-reviewed journals across science, medicine, and engineering',
  },
  {
    id: 'science',
    label: 'Science (AAAS)',
    blurb: 'breakthrough scientific papers across life and physical sciences',
  },
  { id: 'mdpi', label: 'MDPI', blurb: 'open-access peer-reviewed scientific journals' },
  {
    id: 'frontiers',
    label: 'Frontiers',
    blurb: 'open-access research across neuroscience, medicine, and AI',
  },
  {
    id: 'tandf',
    label: 'Taylor & Francis',
    blurb: 'academic research across STEM, humanities, and social sciences',
  },
  {
    id: 'oxford',
    label: 'Oxford University Press',
    blurb: 'scholarly journals across bioinformatics, medicine, and humanities',
  },
  {
    id: 'cambridge',
    label: 'Cambridge University Press',
    blurb: 'academic journals across mathematics, physics, and social sciences',
  },
  {
    id: 'acs',
    label: 'ACS Publications',
    blurb: 'chemistry, chemical engineering, and materials science papers',
  },
  {
    id: 'aps',
    label: 'APS Physics',
    blurb: 'Physical Review journals in quantum, condensed matter, and particle physics',
  },
  {
    id: 'sage',
    label: 'SAGE Journals',
    blurb: 'social sciences, psychology, education, and clinical research',
  },
  {
    id: 'iop',
    label: 'IOP Publishing',
    blurb: 'physics, astronomy, nanotechnology, and environmental science papers',
  },
  {
    id: 'arxiv',
    label: 'arXiv',
    blurb: 'latest preprints in AI, CS, physics, mathematics, and quantitative biology',
  },
  {
    id: 'biorxiv',
    label: 'bioRxiv',
    blurb: 'preprints in molecular biology, genomics, neuroscience, and evolution',
  },
  {
    id: 'medrxiv',
    label: 'medRxiv',
    blurb: 'health sciences, epidemiology, and clinical medicine preprints',
  },
  { id: 'chemrxiv', label: 'ChemRxiv', blurb: 'chemistry and materials science preprints' },
  {
    id: 'techrxiv',
    label: 'TechRxiv',
    blurb: 'IEEE-hosted engineering, computer science, and technology preprints',
  },
  { id: 'psyarxiv', label: 'PsyArXiv', blurb: 'psychology and cognitive science preprints' },
  { id: 'socarxiv', label: 'SocArXiv', blurb: 'sociology, policy, and social science preprints' },
  {
    id: 'eartharxiv',
    label: 'EarthArXiv',
    blurb: 'earth, climate, and planetary science preprints',
  },
  { id: 'ssrn', label: 'SSRN', blurb: 'economics, finance, law, and management working papers' },
  {
    id: 'researchsquare',
    label: 'Research Square',
    blurb: 'multidisciplinary scientific preprints',
  },
  {
    id: 'preprintsorg',
    label: 'Preprints.org',
    blurb: 'open multidisciplinary research preprints',
  },
  {
    id: 'osf',
    label: 'OSF Preprints',
    blurb: 'open science repository preprints across disciplines',
  },
  {
    id: 'openalex',
    label: 'OpenAlex',
    blurb: 'open index of 250M+ global scholarly works across every field',
  },
  {
    id: 'semanticscholar',
    label: 'Semantic Scholar',
    blurb: 'AI-indexed computer science and biomedical literature with TL;DRs',
  },
  {
    id: 'crossref',
    label: 'Crossref',
    blurb: 'DOI-registered publisher metadata across 160M+ academic works',
  },
  { id: 'doaj', label: 'DOAJ', blurb: 'Directory of Open Access Journals worldwide' },
  {
    id: 'hal',
    label: 'HAL Open Archive',
    blurb: 'French and international open scholarly archive',
  },
  { id: 'zenodo', label: 'Zenodo', blurb: 'CERN open research papers, datasets, and software' },
  {
    id: 'pubmed',
    label: 'PubMed',
    blurb: 'NCBI biomedical, clinical, and life sciences literature',
  },
  {
    id: 'plos',
    label: 'PLOS',
    blurb: 'open-access biology, medicine, and computational biology research',
  },
  { id: 'eric', label: 'ERIC', blurb: 'education research and teaching sciences database' },
];

const SOURCE_BY_ID = new Map(SEO_SOURCES.map((s) => [s.id, s]));

const escAttr = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const escXml = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const safeJsonLd = (obj: unknown) => JSON.stringify(obj).replace(/</g, '\\u003c');

let cachedTemplate: string | null = null;

async function getHtmlTemplate(req: Request): Promise<string | null> {
  if (cachedTemplate) return cachedTemplate;
  const localPaths = [
    path.join(config.clientDist, 'index.html'),
    path.resolve(process.cwd(), 'client/dist/index.html'),
  ];
  for (const p of localPaths) {
    if (fs.existsSync(p)) {
      cachedTemplate = fs.readFileSync(p, 'utf8');
      return cachedTemplate;
    }
  }
  // On Vercel Lambda, client/dist is served on the static edge CDN — fetch /index.html once and cache.
  const host = req.get('host');
  const proto = req.get('x-forwarded-proto') || 'https';
  const origin = host ? `${proto}://${host}` : SITE_ORIGIN;
  try {
    const res = await fetch(`${origin}/index.html`, { signal: AbortSignal.timeout(4000) });
    if (res.ok) {
      const html = await res.text();
      if (html.includes('<div id="root">')) {
        cachedTemplate = html;
        return cachedTemplate;
      }
    }
  } catch {
    /* ignore */
  }
  return null;
}

interface SeoInjection {
  title: string;
  description: string;
  canonicalUrl: string;
  ogType?: 'website' | 'article';
  extraHead?: string;
  noscriptHtml?: string;
}

export function injectSeoMeta(template: string, seo: SeoInjection): string {
  const title = escAttr(seo.title);
  const desc = escAttr(seo.description);
  const canon = escAttr(seo.canonicalUrl);
  const ogType = seo.ogType ?? 'website';

  let html = template
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${title}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[\s\S]*?"\s*\/>/,
      `<meta name="description" content="${desc}" />`,
    )
    .replace(
      /<link\s+rel="canonical"\s+href="[\s\S]*?"\s*\/>/,
      `<link rel="canonical" href="${canon}" />`,
    )
    .replace(
      /<meta\s+property="og:type"\s+content="[\s\S]*?"\s*\/>/,
      `<meta property="og:type" content="${ogType}" />`,
    )
    .replace(
      /<meta\s+property="og:url"\s+content="[\s\S]*?"\s*\/>/,
      `<meta property="og:url" content="${canon}" />`,
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[\s\S]*?"\s*\/>/,
      `<meta property="og:title" content="${title}" />`,
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[\s\S]*?"\s*\/>/,
      `<meta property="og:description" content="${desc}" />`,
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[\s\S]*?"\s*\/>/,
      `<meta name="twitter:title" content="${title}" />`,
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[\s\S]*?"\s*\/>/,
      `<meta name="twitter:description" content="${desc}" />`,
    );

  if (seo.extraHead) {
    html = html.replace('</head>', `    ${seo.extraHead}\n  </head>`);
  }
  if (seo.noscriptHtml) {
    html = html.replace(
      /<noscript>[\s\S]*?<\/noscript>/,
      `<noscript>${seo.noscriptHtml}</noscript>`,
    );
  }
  return html;
}

function buildPaperHeadTags(paper: Paper, canonicalUrl: string): string {
  const scholarMeta: string[] = [
    `<meta name="citation_title" content="${escAttr(paper.title)}" />`,
    ...paper.authors
      .slice(0, 20)
      .map((a) => `<meta name="citation_author" content="${escAttr(a)}" />`),
    `<meta name="citation_journal_title" content="${escAttr(paper.journal)}" />`,
    `<meta name="citation_abstract_html_url" content="${escAttr(canonicalUrl)}" />`,
  ];
  if (paper.date || paper.year) {
    scholarMeta.push(
      `<meta name="citation_publication_date" content="${escAttr(paper.date ?? String(paper.year))}" />`,
    );
  }
  if (paper.doi) {
    scholarMeta.push(`<meta name="citation_doi" content="${escAttr(paper.doi)}" />`);
  }
  if (paper.pdfUrl) {
    scholarMeta.push(`<meta name="citation_pdf_url" content="${escAttr(paper.pdfUrl)}" />`);
  }

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ScholarlyArticle',
    headline: paper.title,
    name: paper.title,
    abstract: paper.abstract,
    url: canonicalUrl,
    mainEntityOfPage: canonicalUrl,
    image: OG_IMAGE,
    author: paper.authors.slice(0, 20).map((name) => ({ '@type': 'Person', name })),
    datePublished: paper.date ?? (paper.year ? String(paper.year) : undefined),
    isPartOf: { '@type': 'Periodical', name: paper.journal },
    identifier: paper.doi ? `https://doi.org/${paper.doi}` : paper.url,
    sameAs: paper.doi ? `https://doi.org/${paper.doi}` : paper.url,
    isAccessibleForFree: Boolean(paper.isOpenAccess),
    keywords: paper.topics.slice(0, 8).join(', ') || undefined,
  };

  return `${scholarMeta.join('\n    ')}\n    <script type="application/ld+json">${safeJsonLd(jsonLd)}</script>`;
}

function buildPaperNoscript(paper: Paper): string {
  const authors = escAttr(paper.authors.slice(0, 8).join(', '));
  const doiLink = paper.doi
    ? `<p>DOI: <a href="https://doi.org/${escAttr(paper.doi)}">${escAttr(paper.doi)}</a></p>`
    : '';
  return `<main style="max-width:780px;margin:40px auto;padding:0 20px;font-family:system-ui,sans-serif;line-height:1.6">
    <h1>${escAttr(paper.title)}</h1>
    <p><strong>${authors || 'Unknown authors'}</strong> · ${escAttr(paper.journal)} (${paper.year ?? 'n.d.'})</p>
    ${doiLink}
    <p>${escAttr(paper.abstract)}</p>
    <p><a href="/">Back to Researchgram</a> · <a href="/search">Search more research papers</a></p>
  </main>`;
}

const STATIC_PAGES: Record<string, { title: string; description: string; path: string }> = {
  search: {
    title: 'Search 37 Research Sources & Academic Papers · Researchgram',
    description:
      'Search live research papers across IEEE Xplore, ACM, Nature, Springer, Elsevier, arXiv, PubMed, Semantic Scholar, Crossref, and OpenAlex with year, citation, author, journal, and Open Access filters.',
    path: '/search',
  },
  review: {
    title: 'AI Literature Review Builder & Comparison Matrix · Researchgram',
    description:
      'Compare 2 to 20 live or saved research papers to synthesize a structured comparison table, draft Related Work section, and open research gaps. Export to Word (.docx), LaTeX (.tex), Markdown, CSV, and BibTeX.',
    path: '/review',
  },
  explore: {
    title: 'Explore Trending Scientific Research by Field · Researchgram',
    description:
      'Discover trending academic papers across AI, Medicine, Physics, Biology, Chemistry, Climate, Neuroscience, Economics, Engineering, and Space.',
    path: '/explore',
  },
  topics: {
    title: 'Research Fields, Topics & 37 Academic Sources · Researchgram',
    description:
      'Browse scientific disciplines and all 37 research sources (IEEE, arXiv, PubMed, Nature, Springer, Elsevier, OpenAlex) for live alerts and weekly research digests.',
    path: '/topics',
  },
};

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    promise.catch(() => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]);
}

export async function generateSitemapXml(): Promise<string> {
  const today = new Date().toISOString().slice(0, 10);
  const urls: { loc: string; lastmod?: string; changefreq: string; priority: string }[] = [
    { loc: `${SITE_ORIGIN}/`, lastmod: today, changefreq: 'daily', priority: '1.0' },
    { loc: `${SITE_ORIGIN}/search`, lastmod: today, changefreq: 'daily', priority: '0.9' },
    { loc: `${SITE_ORIGIN}/review`, lastmod: today, changefreq: 'weekly', priority: '0.9' },
    { loc: `${SITE_ORIGIN}/explore`, lastmod: today, changefreq: 'daily', priority: '0.85' },
    { loc: `${SITE_ORIGIN}/topics`, lastmod: today, changefreq: 'weekly', priority: '0.8' },
    ...FIELDS.map((f) => ({
      loc: `${SITE_ORIGIN}/topic/${encodeURIComponent(f.slug)}`,
      lastmod: today,
      changefreq: 'daily',
      priority: '0.8',
    })),
    ...SEO_SOURCES.map((s) => ({
      loc: `${SITE_ORIGIN}/source/${encodeURIComponent(s.id)}`,
      lastmod: today,
      changefreq: 'daily',
      priority: '0.8',
    })),
  ];

  const [trending, explore] = await Promise.all([
    withTimeout(getTrending(20), 4000),
    withTimeout(getExplore(), 4000),
  ]);

  const seen = new Set<string>();
  const addPaper = (p: Paper) => {
    if (!p?.id || seen.has(p.id) || seen.size >= 80) return;
    seen.add(p.id);
    urls.push({
      loc: `${SITE_ORIGIN}/paper/${encodeURIComponent(p.id)}`,
      lastmod: p.date ? p.date.slice(0, 10) : today,
      changefreq: 'monthly',
      priority: '0.7',
    });
  };
  for (const p of trending ?? []) addPaper(p);
  for (const sec of explore?.sections ?? []) {
    for (const p of sec.papers.slice(0, 6)) addPaper(p);
  }

  const entries = urls
    .map(
      (u) =>
        `  <url>\n    <loc>${escXml(u.loc)}</loc>${
          u.lastmod ? `\n    <lastmod>${escXml(u.lastmod)}</lastmod>` : ''
        }\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

export function buildRssFeedXml(papers: Paper[]): string {
  const now = new Date().toUTCString();
  const items = papers
    .slice(0, 25)
    .map((p) => {
      const link = `${SITE_ORIGIN}/paper/${encodeURIComponent(p.id)}`;
      const pubDate = p.date ? new Date(p.date).toUTCString() : now;
      const safeDate = pubDate === 'Invalid Date' ? now : pubDate;
      const desc = `${p.authors.slice(0, 5).join(', ')}${p.authors.length > 5 ? ' et al.' : ''} · ${p.journal} (${p.year ?? 'n.d.'}) — ${p.abstract.slice(0, 420)}`;
      return `    <item>
      <title>${escXml(p.title)}</title>
      <link>${escXml(link)}</link>
      <guid isPermaLink="true">${escXml(link)}</guid>
      <pubDate>${escXml(safeDate)}</pubDate>
      <category>${escXml(p.field)}</category>
      <description>${escXml(desc)}</description>
    </item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Researchgram — Trending Research Papers</title>
    <link>${SITE_ORIGIN}/</link>
    <atom:link href="${SITE_ORIGIN}/feed.xml" rel="self" type="application/rss+xml" />
    <description>Live trending academic research papers across 37 sources including IEEE Xplore, arXiv, PubMed, Nature, Springer, and OpenAlex.</description>
    <language>en-us</language>
    <lastBuildDate>${escXml(now)}</lastBuildDate>
${items}
  </channel>
</rss>
`;
}

export const seoRouter = Router();

seoRouter.get('/sitemap.xml', (_req, res, next) => {
  cached('seo:sitemap:v2', 3600, generateSitemapXml)
    .then((xml) => {
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader(
        'Cache-Control',
        'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
      );
      res.send(xml);
    })
    .catch(next);
});

seoRouter.get('/feed.xml', (_req, res, next) => {
  cached('seo:rss:v1', 3600, async () => {
    const papers = (await withTimeout(getTrending(25), 5000)) ?? [];
    return buildRssFeedXml(papers);
  })
    .then((xml) => {
      res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
      res.setHeader(
        'Cache-Control',
        'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
      );
      res.send(xml);
    })
    .catch(next);
});

seoRouter.get('/paper/:id', async (req, res, next) => {
  try {
    const template = await getHtmlTemplate(req);
    if (!template) return next();
    const id = String(req.params.id ?? '').trim();
    const canonicalUrl = `${SITE_ORIGIN}/paper/${encodeURIComponent(id)}`;
    const paper = VALID_PAPER_ID.test(id) ? await withTimeout(loadPaper(id), 4500) : null;

    if (!paper) {
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.type('html').send(template);
      return;
    }

    const cleanAbstract = paper.abstract.replace(/\s+/g, ' ').trim();
    const desc =
      cleanAbstract.length > 220 ? `${cleanAbstract.slice(0, 217).trimEnd()}…` : cleanAbstract;
    const html = injectSeoMeta(template, {
      title: `${paper.title} · Researchgram`,
      description:
        desc || `${paper.title} — published in ${paper.journal} (${paper.year ?? 'n.d.'}).`,
      canonicalUrl,
      ogType: 'article',
      extraHead: buildPaperHeadTags(paper, canonicalUrl),
      noscriptHtml: buildPaperNoscript(paper),
    });

    res.setHeader(
      'Cache-Control',
      'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
    );
    res.type('html').send(html);
  } catch (err) {
    next(err);
  }
});

seoRouter.get('/topic/:key', async (req, res, next) => {
  try {
    const template = await getHtmlTemplate(req);
    if (!template) return next();
    const rawKey = String(req.params.key ?? '').trim();
    const field = findField(rawKey);
    const label = field?.label ?? rawKey;
    const canonicalUrl = `${SITE_ORIGIN}/topic/${encodeURIComponent(rawKey)}`;
    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: `${label} Research Papers`,
      url: canonicalUrl,
      description: `Latest, trending, and most-cited ${label} research papers from IEEE, arXiv, PubMed, Nature, and OpenAlex.`,
    };
    const html = injectSeoMeta(template, {
      title: `${label} Research Papers — Trending, Latest & Most Cited · Researchgram`,
      description: `Browse trending, latest, and most-cited ${label} research papers with AI ELI5 summaries, citation graphs, and APA/IEEE/BibTeX export on Researchgram.`,
      canonicalUrl,
      extraHead: `<script type="application/ld+json">${safeJsonLd(jsonLd)}</script>`,
      noscriptHtml: `<main style="max-width:780px;margin:40px auto;padding:0 20px;font-family:system-ui,sans-serif">
        <h1>${escAttr(label)} Research Papers</h1>
        <p>Explore live ${escAttr(label)} papers across IEEE, arXiv, PubMed, Nature, Springer, and OpenAlex on Researchgram.</p>
        <p><a href="/">Home</a> · <a href="/search">Search all papers</a> · <a href="/review">Literature Review Builder</a></p>
      </main>`,
    });
    res.setHeader(
      'Cache-Control',
      'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
    );
    res.type('html').send(html);
  } catch (err) {
    next(err);
  }
});

seoRouter.get('/source/:source', async (req, res, next) => {
  try {
    const template = await getHtmlTemplate(req);
    if (!template) return next();
    const rawId = String(req.params.source ?? '')
      .trim()
      .toLowerCase() as Source;
    const src = SOURCE_BY_ID.get(rawId);
    if (!src) {
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.type('html').send(template);
      return;
    }
    const canonicalUrl = `${SITE_ORIGIN}/source/${encodeURIComponent(src.id)}`;
    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: `${src.label} Research Papers`,
      url: canonicalUrl,
      description: `Live ${src.label} papers — ${src.blurb}. Search, AI simplify, build literature reviews, and export citations on Researchgram.`,
    };
    const html = injectSeoMeta(template, {
      title: `${src.label} Research Papers — Search, AI Simplify & Cite · Researchgram`,
      description: `Browse and search live ${src.label} papers (${src.blurb}) with 1-tap AI ELI5 summaries, literature review matrix synthesis, and 9-format citation export on Researchgram.`,
      canonicalUrl,
      extraHead: `<script type="application/ld+json">${safeJsonLd(jsonLd)}</script>`,
      noscriptHtml: `<main style="max-width:780px;margin:40px auto;padding:0 20px;font-family:system-ui,sans-serif">
        <h1>${escAttr(src.label)} Research Papers</h1>
        <p>Live ${escAttr(src.label)} feed on Researchgram covering ${escAttr(src.blurb)}.</p>
        <p><a href="/search?source=${escAttr(src.id)}">Search ${escAttr(src.label)}</a> · <a href="/review">Literature Review Builder</a> · <a href="/topics">All 37 Sources</a></p>
      </main>`,
    });
    res.setHeader(
      'Cache-Control',
      'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
    );
    res.type('html').send(html);
  } catch (err) {
    next(err);
  }
});

for (const [slug, meta] of Object.entries(STATIC_PAGES)) {
  seoRouter.get(`/${slug}`, async (req, res, next) => {
    try {
      const template = await getHtmlTemplate(req);
      if (!template) return next();
      const html = injectSeoMeta(template, {
        title: meta.title,
        description: meta.description,
        canonicalUrl: `${SITE_ORIGIN}${meta.path}`,
      });
      res.setHeader(
        'Cache-Control',
        'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
      );
      res.type('html').send(html);
    } catch (err) {
      next(err);
    }
  });
}
