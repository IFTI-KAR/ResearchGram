import fs from 'node:fs';
import path from 'node:path';
import express, { type Express } from 'express';
import { config } from '../config.js';
import { cached } from '../cache/cache.js';
import { fetchArxivById } from '../services/arxiv.js';
import { fetchOpenAlexWork } from '../services/openalex.js';

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** In production the server also serves the built SPA, injecting Open Graph tags for /paper/:id. */
export function mountStatic(app: Express) {
  const indexPath = path.join(config.clientDist, 'index.html');
  if (!fs.existsSync(indexPath)) return;
  const template = fs.readFileSync(indexPath, 'utf8');

  app.use(express.static(config.clientDist, { index: false, maxAge: '1h' }));

  app.get('/paper/:id', async (req, res, next) => {
    try {
      const id = req.params.id;
      const paper = await cached(`og:${id}`, config.cacheTtl * 6, async () =>
        id.startsWith('arxiv:')
          ? fetchArxivById(id.slice(6))
          : /^W\d+$/.test(id)
            ? fetchOpenAlexWork(id)
            : null,
      ).catch(() => null);
      if (!paper) return next();
      const desc = esc(paper.abstract.slice(0, 280) + (paper.abstract.length > 280 ? '…' : ''));
      const title = esc(`${paper.title} · Researchgram`);
      const tags = `<title>${title}</title>
    <meta name="description" content="${desc}" />
    <meta property="og:type" content="article" />
    <meta property="og:title" content="${esc(paper.title)}" />
    <meta property="og:description" content="${desc}" />
    <meta property="og:site_name" content="Researchgram" />
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:title" content="${esc(paper.title)}" />
    <meta name="twitter:description" content="${desc}" />`;
      res.type('html').send(template.replace(/<title>.*?<\/title>/s, tags));
    } catch (e) {
      next(e);
    }
  });

  app.get(/^\/(?!api\/).*/, (_req, res) => {
    res.type('html').send(template);
  });
}
