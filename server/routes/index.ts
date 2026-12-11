import { Router } from 'express';
import { adminRouter } from './admin.ts';
import { conversationsRouter } from './conversations.ts';
import { emergencyRouter } from './emergency.ts';
import { healthRouter } from './health.ts';
import { libraryRouter } from './library.ts';
import { meRouter } from './me.ts';
import { messagesRouter } from './messages.ts';
import { speechRouter } from './speech.ts';
import { systemRouter } from './system.ts';
import { toolsRouter } from './tools.ts';

export function createApiRouter(): Router {
  const api = Router();
  api.use(healthRouter);
  api.use(meRouter);
  api.use(conversationsRouter);
  api.use(messagesRouter);
  api.use(libraryRouter);
  api.use(emergencyRouter);
  api.use(systemRouter);
  api.use(toolsRouter);
  api.use(speechRouter);
  api.use(adminRouter);
  return api;
}
