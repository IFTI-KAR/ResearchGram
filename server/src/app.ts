import compression from 'compression';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { config } from './config.js';
import { api } from './routes/api.js';
import { seoRouter } from './routes/seo.js';
import { mountStatic } from './routes/static.js';
import { UpstreamError } from './utils/http.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  if (!process.env.VERCEL) app.use(compression());
  app.use('/api/extract-pdf', express.raw({ type: 'application/pdf', limit: '4.2mb' }));
  app.use(express.json({ limit: '2mb' }));
  app.use(cors(config.corsOrigins.length ? { origin: config.corsOrigins } : {}));

  app.use(
    '/api',
    rateLimit({
      windowMs: 60_000,
      limit: config.rateLimit,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: { error: 'Too many requests, slow down a little.' },
    }),
  );
  app.use('/api', (req, res, next) => {
    if (req.method === 'GET' && req.path !== '/health') {
      res.setHeader(
        'Cache-Control',
        'public, max-age=60, s-maxage=600, stale-while-revalidate=300',
      );
    } else {
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });
  app.use('/api', api);
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use(seoRouter);

  if (!process.env.VERCEL) mountStatic(app);

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status = err instanceof UpstreamError && err.status === 429 ? 503 : 502;
    const message = err instanceof Error ? err.message : 'Unexpected error';
    if (!config.isProd) console.error('[api error]', message);
    res.setHeader('Cache-Control', 'no-store');
    res.status(status).json({ error: message });
  });
  return app;
}
