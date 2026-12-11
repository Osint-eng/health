import express, { type Express } from 'express';
import { apiNotFoundHandler, jsonErrorHandler } from './middleware/errorHandler.ts';
import { rateLimiter } from './middleware/rateLimiter.ts';
import { createApiRouter } from './routes/index.ts';

export function createApp(): Express {
  const app = express();
  app.set('trust proxy', 1);

  // Larger JSON body limit must be registered BEFORE the global 100kb parser
  app.use(['/api/speech/transcribe', '/api/speech/transcriptions'], express.json({ limit: '5mb' }));
  app.use(express.json({ limit: '100kb' }));

  // Mounted on /api so req.path omits the /api prefix inside rateLimiter
  app.use('/api', rateLimiter);
  app.use('/api', createApiRouter());

  // Unmatched /api routes and JSON error formatting
  app.use('/api', apiNotFoundHandler);
  app.use(jsonErrorHandler);

  return app;
}
