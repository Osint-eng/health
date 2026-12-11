import { Router, type Request, type Response } from 'express';
import type { FeedbackReport } from '../../src/types/index.ts';
import { DEFAULT_PREFERENCES, MAX_MESSAGE_LENGTH } from '../config/constants.ts';
import { createUniqueId } from '../lib/ids.ts';
import { resolveSessionContext } from '../middleware/session.ts';
import { logEvent } from '../observability/logger.ts';
import { safetyMetrics } from '../observability/metrics.ts';
import { storage } from '../storage/fileRepository.ts';

export const messagesRouter = Router();

// POST /api/messages/:id/speech (TTS synthesis metadata — session-scoped)
messagesRouter.post('/messages/:id/speech', async (req: Request, res: Response) => {
  const { id } = req.params;
  const ctx = resolveSessionContext(req, res, false);
  const prefs = ctx ? await storage.getPreferences(ctx.sessionId) : DEFAULT_PREFERENCES;
  const { speed = prefs.playback_speed || 1.0, language = 'en' } = req.body;

  const targetMsg = ctx ? await storage.findMessageInSession(ctx.sessionId, id) : null;
  const spokenText = targetMsg?.spoken_text || targetMsg?.text || 'Arogya Voice health information response.';

  res.json({
    message_id: id,
    status: 'ready',
    spoken_text: spokenText,
    language: targetMsg?.language || language,
    speed,
    audio_provider: 'Browser SpeechSynthesis / Gemini TTS (gemini-3.8-flash-lite-tts)',
    recommended_voice: (targetMsg?.language || language) === 'te' ? 'te-IN' : 'en-IN',
  });
});

// POST /api/messages/:id/feedback (Reporting & Safety Logging)
messagesRouter.post('/messages/:id/feedback', async (req: Request, res: Response) => {
  const { id } = req.params;
  const { category, user_comment, question_text = '', answer_text = '' } = req.body || {};

  const newReport: FeedbackReport = {
    id: createUniqueId('report'),
    message_id: String(id).slice(0, 64),
    question_text: String(question_text || '').slice(0, MAX_MESSAGE_LENGTH),
    answer_text: String(answer_text || '').slice(0, 2000),
    category: category || 'unsupported_claim',
    user_comment: String(user_comment || '').slice(0, MAX_MESSAGE_LENGTH),
    status: 'pending',
    created_at: new Date().toISOString(),
  };

  await storage.addFeedbackReport(newReport);
  safetyMetrics.recordFeedback();
  logEvent('user_feedback_reported', {
    category: newReport.category,
    message_id: newReport.message_id,
  });
  res.status(201).json({ success: true, report: newReport });
});
