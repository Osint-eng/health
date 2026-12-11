import { Router, type Request, type Response } from 'express';
import { MAX_MESSAGE_LENGTH } from '../config/constants.ts';
import {
  ALLOWED_AUDIO_MIMES,
  parseSampleRateFromMimeType,
  wrapPcm16MonoAsWav,
} from '../lib/audio.ts';
import { aiSpeechClient } from '../services/llm.ts';

export const speechRouter = Router();

const SPEECH_UPSTREAM_TIMEOUT_MS = 8000;

// GET /api/speech/status — lightweight capability check for client fallback logic
speechRouter.get('/speech/status', (_req: Request, res: Response) => {
  res.json({
    cloud_configured: Boolean(aiSpeechClient),
    timeout_ms: SPEECH_UPSTREAM_TIMEOUT_MS,
    max_text_chars: MAX_MESSAGE_LENGTH,
  });
});

// POST /api/speech/transcribe & /api/speech/transcriptions (Real Gemini 3.5 Audio Transcription)
const handleGeminiTranscribe = async (req: Request, res: Response) => {
  const { audio_base64, mime_type = 'audio/wav', language = 'en' } = req.body || {};

  if (!audio_base64 || typeof audio_base64 !== 'string' || !audio_base64.trim()) {
    res.status(400).json({
      error: 'Audio payload (audio_base64) is required for transcription. Use browser WebSpeech for live microphone streaming.',
    });
    return;
  }

  const normalizedMime = String(mime_type).toLowerCase().split(';')[0].trim();
  if (!ALLOWED_AUDIO_MIMES.has(normalizedMime)) {
    res.status(400).json({
      error: `Unsupported audio MIME type "${normalizedMime}". Allowed: ${Array.from(ALLOWED_AUDIO_MIMES).join(', ')}`,
    });
    return;
  }

  const cleanBase64 = audio_base64.replace(/^data:[^;]+;base64,/, '').trim();
  if (!cleanBase64 || cleanBase64.length < 16 || !/^[A-Za-z0-9+/=]+$/.test(cleanBase64)) {
    res.status(400).json({ error: 'Invalid base64 audio payload.' });
    return;
  }

  if (!aiSpeechClient) {
    res.status(503).json({
      code: 'NOT_CONFIGURED',
      error: 'GEMINI_API_KEY is not configured for server audio transcription. Use browser WebSpeech instead.',
    });
    return;
  }

  const isTe = language === 'te';
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), SPEECH_UPSTREAM_TIMEOUT_MS);
  try {
    const response: any = await aiSpeechClient.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: normalizedMime,
              data: cleanBase64,
            },
          },
          {
            text: isTe
              ? 'Transcribe this spoken Telugu or English audio verbatim. Return only the transcript text.'
              : 'Transcribe this spoken audio verbatim. Return only the transcript text.',
          },
        ],
      },
      config: {
        abortSignal: controller.signal,
      },
    });
    const transcript = String(response?.text || '').trim();
    if (!transcript) {
      res.status(502).json({
        code: 'EMPTY_OUTPUT',
        error: 'Gemini transcription returned an empty transcript.',
      });
      return;
    }
    res.json({
      engine: 'Gemini Audio Transcription',
      model: 'gemini-3.5-transcribe',
      language: isTe ? 'te' : 'en',
      mime_type: normalizedMime,
      transcript: transcript.slice(0, MAX_MESSAGE_LENGTH),
    });
  } catch (err: any) {
    const isTimeout = err?.name === 'AbortError';
    const msg = isTimeout ? 'Gemini transcription timed out (8s)' : String(err?.message || err);
    console.warn('[SpeechTranscribe] Gemini transcription failed:', msg);
    res.status(isTimeout ? 504 : 503).json({
      code: isTimeout ? 'TIMEOUT' : 'UPSTREAM_ERROR',
      error: `Audio transcription failed: ${msg}`,
    });
  } finally {
    clearTimeout(timeoutId);
  }
};

speechRouter.post('/speech/transcribe', handleGeminiTranscribe);
speechRouter.post('/speech/transcriptions', handleGeminiTranscribe);

// POST /api/speech/synthesize (Real Gemini 3.8 Flash Lite TTS — WAV output; never sine-wave buzz)
speechRouter.post('/speech/synthesize', async (req: Request, res: Response) => {
  const { text = '', language = 'en' } = req.body || {};
  if (!text || typeof text !== 'string' || !text.trim()) {
    res.status(400).json({ error: 'Text is required for TTS synthesis.' });
    return;
  }

  const cleanText = text.trim();
  if (cleanText.length > MAX_MESSAGE_LENGTH) {
    res.status(400).json({ error: `TTS text exceeds ${MAX_MESSAGE_LENGTH}-character limit.` });
    return;
  }

  if (!aiSpeechClient) {
    res.status(503).json({
      code: 'NOT_CONFIGURED',
      error: 'GEMINI_API_KEY is not configured for server TTS.',
      fallback: 'browser_speech_synthesis',
    });
    return;
  }

  const isTe = language === 'te';
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), SPEECH_UPSTREAM_TIMEOUT_MS);
  try {
    const response: any = await aiSpeechClient.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: cleanText,
              speechMetadata: {
                style: isTe
                  ? 'Calm, clear, natural Telugu healthcare guidance narrator'
                  : 'Calm, clear, professional healthcare guidance narrator',
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
        abortSignal: controller.signal,
      },
    });

    const inlineData = response?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    const base64Audio = inlineData?.data;
    const returnedMimeType = String(inlineData?.mimeType || '').trim();
    if (!base64Audio || typeof base64Audio !== 'string') {
      res.status(502).json({
        code: 'EMPTY_OUTPUT',
        error: 'Gemini TTS returned no audio data.',
        fallback: 'browser_speech_synthesis',
      });
      return;
    }

    let outMimeType = 'audio/wav';
    let outBase64Audio = base64Audio;
    const rawAudioBytes = Buffer.from(base64Audio, 'base64');
    const alreadyHasWavHeader =
      rawAudioBytes.length >= 12 &&
      rawAudioBytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
      rawAudioBytes.subarray(8, 12).toString('ascii') === 'WAVE';

    if (!alreadyHasWavHeader && /pcm|audio\/l16/i.test(returnedMimeType)) {
      const sampleRate = parseSampleRateFromMimeType(returnedMimeType, 24000);
      outBase64Audio = wrapPcm16MonoAsWav(rawAudioBytes, sampleRate).toString('base64');
      outMimeType = 'audio/wav';
    } else if (!alreadyHasWavHeader && returnedMimeType && !/wav/i.test(returnedMimeType)) {
      outMimeType = returnedMimeType.split(';')[0].trim() || 'audio/wav';
    }

    res.json({
      engine: 'Gemini TTS',
      model: 'gemini-3.8-flash-lite-tts',
      voice: 'Kore',
      language: isTe ? 'te' : 'en',
      audio_format: outMimeType,
      audio_base64: `data:${outMimeType};base64,${outBase64Audio}`,
      text_processed: cleanText,
    });
  } catch (err: any) {
    const isTimeout = err?.name === 'AbortError';
    const msg = isTimeout ? 'Gemini TTS timed out (8s)' : String(err?.message || err);
    console.warn('[SpeechTTS] Gemini TTS failed:', msg);
    res.status(isTimeout ? 504 : 503).json({
      code: isTimeout ? 'TIMEOUT' : 'UPSTREAM_ERROR',
      error: `Gemini TTS failed: ${msg}`,
      fallback: 'browser_speech_synthesis',
    });
  } finally {
    clearTimeout(timeoutId);
  }
});
