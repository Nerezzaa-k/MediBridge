import fs from 'node:fs';
import path from 'node:path';
import compression from 'compression';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import explainHandler from '../api/explain';

const ONE_YEAR_SECONDS = 31_536_000;

const CSP_HEADER = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data:",
  "font-src 'self' data: https://fonts.gstatic.com",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

export function createServerApp(distDir = path.resolve(process.cwd(), 'dist')): Express {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(compression());

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy', CSP_HEADER);
    next();
  });

  app.use(express.json({ limit: '32kb' }));

  app.all('/api/explain', async (req: Request, res: Response) => {
    await explainHandler(req, res);
  });

  const indexHtmlPath = path.join(distDir, 'index.html');
  const hasDist = fs.existsSync(distDir);
  const hasIndexHtml = hasDist && fs.existsSync(indexHtmlPath);

  if (hasDist) {
    const assetsDir = path.join(distDir, 'assets');
    if (fs.existsSync(assetsDir)) {
      app.use(
        '/assets',
        express.static(assetsDir, {
          immutable: true,
          maxAge: ONE_YEAR_SECONDS * 1000,
        }),
      );
    }

    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );

    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'GET') {
        next();
        return;
      }
      if (hasIndexHtml) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexHtmlPath);
        return;
      }
      res.status(404).send('Not found');
    });
  }

  return app;
}
