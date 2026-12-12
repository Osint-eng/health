import { Router, type Request, type Response } from 'express';
import type { Conversation, Language, Message } from '../../src/types/index.ts';
import { MAX_MESSAGE_LENGTH, VALID_CONVERSATION_ID_RE } from '../config/constants.ts';
import { createUniqueId, truncateWithEllipsis } from '../lib/ids.ts';
import { resolveSessionContext } from '../middleware/session.ts';
import { detectConversationalIntent } from '../safety/triageDetectors.ts';
import { evaluateAndGenerateAnswer } from '../services/answerService.ts';
import { storage } from '../storage/fileRepository.ts';

const PLACEHOLDER_CONVERSATION_TITLES = new Set(['New Health Inquiry', 'కొత్త సంభాషణ']);

function isPlaceholderOrConversationalTitle(title: string | undefined): boolean {
  const trimmed = (title || '').trim();
  if (!trimmed || PLACEHOLDER_CONVERSATION_TITLES.has(trimmed)) return true;
  return detectConversationalIntent(trimmed) !== null;
}

export const conversationsRouter = Router();

// POST /api/conversations
conversationsRouter.post('/conversations', async (req: Request, res: Response) => {
  const ctx = resolveSessionContext(req, res, true)!;
  const prefs = await storage.getPreferences(ctx.sessionId);
  const { title, topic, language } = req.body || {};
  const safeTitle =
    typeof title === 'string' && title.trim()
      ? truncateWithEllipsis(title.trim(), 120)
      : language === 'te'
      ? 'కొత్త సంభాషణ'
      : 'New Health Inquiry';
  const id = createUniqueId('conv');
  const newConv: Conversation = {
    id,
    session_id: ctx.sessionId,
    title: safeTitle,
    topic: typeof topic === 'string' ? topic.slice(0, 60) : 'general',
    language: language === 'te' ? 'te' : prefs.language,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    messages: [],
    is_guest: true,
  };

  const created = await storage.createConversation(newConv);
  res.status(201).json(created);
});

// GET /api/conversations
conversationsRouter.get('/conversations', async (req: Request, res: Response) => {
  const ctx = resolveSessionContext(req, res, true)!;
  const convList = await storage.listConversations(ctx.sessionId);
  res.json(convList);
});

// GET /api/conversations/:id
conversationsRouter.get('/conversations/:id', async (req: Request, res: Response) => {
  if (!VALID_CONVERSATION_ID_RE.test(req.params.id || '')) {
    res.status(400).json({ error: 'Invalid conversation id.' });
    return;
  }
  const ctx = resolveSessionContext(req, res, false);
  const conv = await storage.getConversation(req.params.id);
  if (!conv || !ctx || conv.session_id !== ctx.sessionId) {
    res.status(404).json({ error: 'Conversation not found' });
    return;
  }
  res.json(conv);
});

// DELETE /api/conversations/:id
conversationsRouter.delete('/conversations/:id', async (req: Request, res: Response) => {
  if (!VALID_CONVERSATION_ID_RE.test(req.params.id || '')) {
    res.status(400).json({ error: 'Invalid conversation id.' });
    return;
  }
  const ctx = resolveSessionContext(req, res, false);
  const deleted = ctx ? await storage.deleteConversation(req.params.id, ctx.sessionId) : false;
  if (!deleted) {
    res.status(404).json({ error: 'Conversation not found' });
    return;
  }
  res.json({ success: true, deleted_id: req.params.id });
});

// DELETE /api/conversations (Clear caller's session history only)
conversationsRouter.delete('/conversations', async (req: Request, res: Response) => {
  const ctx = resolveSessionContext(req, res, true)!;
  const clearedCount = await storage.clearSessionConversations(ctx.sessionId);
  res.json({
    success: true,
    cleared_count: clearedCount,
    message: 'Your saved session conversation history has been cleared.',
  });
});

// POST /api/conversations/:id/messages (Core Grounded RAG + Safety Gateway)
conversationsRouter.post('/conversations/:id/messages', async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!VALID_CONVERSATION_ID_RE.test(id || '')) {
    res.status(400).json({ error: 'Invalid conversation id.' });
    return;
  }

  const ctx = resolveSessionContext(req, res, true)!;
  const prefs = await storage.getPreferences(ctx.sessionId);
  const rawText = req.body?.text;
  const language: Language =
    req.body?.language === 'te' ? 'te' : req.body?.language === 'en' ? 'en' : prefs.language;

  if (!rawText || typeof rawText !== 'string' || !rawText.trim()) {
    res.status(400).json({ error: 'Message text is required' });
    return;
  }

  const text = rawText.trim();
  if (text.length > MAX_MESSAGE_LENGTH) {
    res.status(400).json({
      error: `Message text exceeds the ${MAX_MESSAGE_LENGTH}-character limit.`,
      max_length: MAX_MESSAGE_LENGTH,
    });
    return;
  }

  // Scope conversation strictly to caller's session
  const existingConv = await storage.getConversation(id);
  if (existingConv && existingConv.session_id !== ctx.sessionId) {
    res.status(404).json({ error: 'Conversation not found' });
    return;
  }

  if (!prefs.save_history) {
    const result = await evaluateAndGenerateAnswer(text, language, id);
    res.json(result.message);
    await storage.deleteConversation(id, ctx.sessionId);
    return;
  }

  const incomingIntent = detectConversationalIntent(text);
  const conv: Conversation = existingConv ?? {
    id,
    session_id: ctx.sessionId,
    title: truncateWithEllipsis(text, 60),
    language,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    messages: [],
    is_guest: true,
  };

  if (existingConv && isPlaceholderOrConversationalTitle(conv.title)) {
    const trimmedTitle = conv.title.trim();
    const isPlaceholder = !trimmedTitle || PLACEHOLDER_CONVERSATION_TITLES.has(trimmedTitle);
    const currentIntent = isPlaceholder ? null : detectConversationalIntent(trimmedTitle);
    const shouldUpgrade =
      incomingIntent === null ||
      isPlaceholder ||
      (currentIntent === 'greeting' && incomingIntent !== 'greeting');
    if (shouldUpgrade) {
      conv.title = truncateWithEllipsis(text, 60);
    }
  }

  const userMsg: Message = {
    id: createUniqueId('msg_u'),
    conversation_id: id,
    role: 'user',
    text,
    language,
    status: 'supported_by_reviewed_sources',
    citations: [],
    created_at: new Date().toISOString(),
  };

  const result = await evaluateAndGenerateAnswer(text, language, id);
  await storage.appendMessages(conv, [userMsg, result.message]);
  res.json(result.message);
});
