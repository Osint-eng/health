import 'dotenv/config';
import { createServer } from 'node:http';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { createApp } from './server/app.ts';
import { PORT, ROOT_DIR } from './server/config/constants.ts';
import { invalidateKnowledgeCache } from './server/services/knowledge.ts';
import { storage } from './server/storage/fileRepository.ts';

async function startServer() {
  await storage.init();
  invalidateKnowledgeCache();

  const app = createApp();
  const httpServer = createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        host: '0.0.0.0',
        port: PORT,
        allowedHosts: true,
        hmr:
          process.env.DISABLE_HMR === 'true'
            ? false
            : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  for (const sig of ['SIGINT', 'SIGTERM'] as const) {
    process.on(sig, () => {
      void storage.flush().finally(() => process.exit(0));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[Arogya Voice Server] Running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Arogya Voice server:', err);
  process.exit(1);
});
