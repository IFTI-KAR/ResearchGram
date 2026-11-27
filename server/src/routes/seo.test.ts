import { describe, expect, it } from 'vitest';
import type { Paper } from '../types.js';
import { buildRssFeedXml, injectSeoMeta, SEO_SOURCES, SITE_ORIGIN } from './seo.js';

const TEMPLATE = `<!doctype html>
<html lang="en">
  <head>
    <title>Default Title</title>
    <meta name="description" content="Default desc" />
    <link rel="canonical" href="${SITE_ORIGIN}/" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${SITE_ORIGIN}/" />
    <meta property="og:title" content="Default OG" />
    <meta property="og:description" content="Default OG desc" />
    <meta name="twitter:title" content="Default TW" />
    <meta name="twitter:description" content="Default TW desc" />
  </head>
  <body>
    <div id="root"></div>
    <noscript>Fallback</noscript>
  </body>
</html>`;

describe('SEO metadata & RSS', () => {
  it('rewrites title, description, canonical, OG/Twitter, extra head tags, and noscript safely', () => {
    const html = injectSeoMeta(TEMPLATE, {
      title: 'Attention & Scaling "2026" · Researchgram',
      description: 'Novel transformer <method> for long context.',
      canonicalUrl: `${SITE_ORIGIN}/paper/W42`,
      ogType: 'article',
      extraHead: '<meta name="citation_title" content="Attention" />',
      noscriptHtml: '<main><h1>Attention</h1></main>',
    });

    expect(html).toContain(
      '<title>Attention &amp; Scaling &quot;2026&quot; · Researchgram</title>',
    );
    expect(html).toContain(
      '<meta name="description" content="Novel transformer &lt;method&gt; for long context." />',
    );
    expect(html).toContain(`<link rel="canonical" href="${SITE_ORIGIN}/paper/W42" />`);
    expect(html).toContain('<meta property="og:type" content="article" />');
    expect(html).toContain('<meta name="citation_title" content="Attention" />');
    expect(html).toContain('<noscript><main><h1>Attention</h1></main></noscript>');
  });

  it('includes all 37 research sources and generates valid RSS XML', () => {
    expect(SEO_SOURCES).toHaveLength(37);
    const sample: Paper = {
      id: 'W42',
      title: 'Transformers & Scaling <2026>',
      abstract: 'We study scaling laws.',
      authors: ['Ada Lovelace'],
      institutions: [],
      journal: 'Nature',
      year: 2026,
      date: '2026-11-20',
      citations: 120,
      doi: null,
      pdfUrl: null,
      url: 'https://openalex.org/W42',
      topics: ['AI'],
      source: 'nature',
      field: 'ai',
    };
    const rss = buildRssFeedXml([sample]);
    expect(rss).toContain('<rss version="2.0"');
    expect(rss).toContain('<title>Transformers &amp; Scaling &lt;2026&gt;</title>');
    expect(rss).toContain(`${SITE_ORIGIN}/paper/W42`);
  });
});
