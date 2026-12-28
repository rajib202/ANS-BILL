import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, 'dist');
const INDEX_FILE = path.join(DIST_DIR, 'index.html');
const PORT = Number(process.env.PORT) || 3000;

async function startServer(): Promise<void> {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ ok: true });
  });

  let useViteDev = process.env.NODE_ENV !== 'production';
  if (useViteDev) {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch {
      // Fallback to built dist/ assets when devDependencies (vite) are omitted on Hostinger
      useViteDev = false;
    }
  }

  if (!useViteDev) {
    app.use((req: Request, res: Response, next: NextFunction) => {
      const segments = req.path.split('/').filter(Boolean);
      if (segments.some((seg) => seg.startsWith('.'))) {
        res.status(403).type('text/plain').send('Forbidden');
        return;
      }
      next();
    });

    if (fs.existsSync(DIST_DIR)) {
      app.use(
        express.static(DIST_DIR, {
          dotfiles: 'ignore',
          index: false,
          setHeaders: (res, filePath) => {
            const base = path.basename(filePath);
            if (filePath.endsWith('.html')) {
              res.setHeader('Cache-Control', 'no-cache');
            } else if (/-[a-zA-Z0-9_-]{8,}\.[a-zA-Z0-9]+$/.test(base)) {
              res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            } else {
              res.setHeader('Cache-Control', 'public, max-age=86400');
            }
          },
        })
      );
    }

    app.get('*', (req: Request, res: Response) => {
      if (!fs.existsSync(INDEX_FILE)) {
        res.status(500).json({
          error: 'Build output not found (dist/index.html). Run "npm run build" before starting the server.',
        });
        return;
      }

      if (path.extname(req.path)) {
        res.status(404).type('text/plain').send('Not Found');
        return;
      }

      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(INDEX_FILE);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
