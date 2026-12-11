import { Router, type Request, type Response } from 'express';
import type { UserPreferences } from '../../src/types/index.ts';
import { resolveSessionContext } from '../middleware/session.ts';
import { storage } from '../storage/fileRepository.ts';

const ALLOWED_PREFERENCE_KEYS = new Set([
  'language',
  'playback_speed',
  'text_size',
  'save_history',
  'retain_audio',
  'contribute_recordings',
  'speech_engine',
]);

export const meRouter = Router();

// GET /api/me
meRouter.get('/me', async (req: Request, res: Response) => {
  const ctx = resolveSessionContext(req, res, true)!;
  const prefs = await storage.getPreferences(ctx.sessionId);
  res.json({
    user_id: ctx.sessionId,
    session_token: ctx.sessionToken,
    is_guest: true,
    preferences: prefs,
    processing_mode: 'Cloud-assisted (Server RAG + Verified Sources)',
    audio_retention: prefs.retain_audio ? 'Enabled' : 'Off (Privacy Compliant)',
    conversation_history: prefs.save_history ? 'Active' : 'Ephemeral',
  });
});

// PATCH /api/me/preferences
meRouter.patch('/me/preferences', async (req: Request, res: Response) => {
  const ctx = resolveSessionContext(req, res, true)!;
  const current = await storage.getPreferences(ctx.sessionId);
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    res.status(400).json({ error: 'Request body must be a JSON object.' });
    return;
  }
  const body = req.body as Record<string, unknown>;
  const unknownKeys = Object.keys(body).filter((k) => !ALLOWED_PREFERENCE_KEYS.has(k));
  if (unknownKeys.length > 0) {
    res.status(400).json({ error: `Unknown preference key(s): ${unknownKeys.join(', ')}` });
    return;
  }

  const sanitizedUpdates: Partial<UserPreferences> = {};
  if ('language' in body) {
    if (body.language !== 'en' && body.language !== 'te') {
      res.status(400).json({ error: 'Invalid language. Must be "en" or "te".' });
      return;
    }
    sanitizedUpdates.language = body.language;
  }
  if ('playback_speed' in body) {
    if (typeof body.playback_speed !== 'number' || ![0.75, 1, 1.25].includes(body.playback_speed)) {
      res.status(400).json({ error: 'Invalid playback_speed. Must be 0.75, 1, or 1.25.' });
      return;
    }
    sanitizedUpdates.playback_speed = body.playback_speed;
  }
  if ('text_size' in body) {
    if (body.text_size !== 'normal' && body.text_size !== 'large' && body.text_size !== 'extra_large') {
      res.status(400).json({ error: 'Invalid text_size. Must be "normal", "large", or "extra_large".' });
      return;
    }
    sanitizedUpdates.text_size = body.text_size;
  }
  if ('save_history' in body) {
    if (typeof body.save_history !== 'boolean') {
      res.status(400).json({ error: 'save_history must be a boolean.' });
      return;
    }
    sanitizedUpdates.save_history = body.save_history;
  }
  if ('retain_audio' in body) {
    if (typeof body.retain_audio !== 'boolean') {
      res.status(400).json({ error: 'retain_audio must be a boolean.' });
      return;
    }
    sanitizedUpdates.retain_audio = body.retain_audio;
  }
  if ('contribute_recordings' in body) {
    if (typeof body.contribute_recordings !== 'boolean') {
      res.status(400).json({ error: 'contribute_recordings must be a boolean.' });
      return;
    }
    sanitizedUpdates.contribute_recordings = body.contribute_recordings;
  }
  if ('speech_engine' in body) {
    if (body.speech_engine !== 'browser_native' && body.speech_engine !== 'gemini_tts') {
      res.status(400).json({ error: 'Invalid speech_engine. Must be "browser_native" or "gemini_tts".' });
      return;
    }
    sanitizedUpdates.speech_engine = body.speech_engine;
  }

  const updated = await storage.savePreferences(ctx.sessionId, { ...current, ...sanitizedUpdates });
  res.json({ success: true, session_token: ctx.sessionToken, preferences: updated });
});
