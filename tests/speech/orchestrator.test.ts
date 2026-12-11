import { describe, expect, it } from 'vitest';
import {
  TtsAudioCache,
  computeCloudCooldownMs,
  getSpeechErrorMessage,
  normalizeTextForSpeech,
  rankVoiceForLanguage,
  resolveTtsOrder,
  shouldFallbackSttToCloud,
  truncateForCloudTts,
} from '../../src/services/speech';

describe('Speech Orchestrator decision helpers (src/services/speech)', () => {
  it('normalizes URLs, markdown syntax, and numeric citation brackets before TTS', () => {
    const raw = '**Warning [1, 2]:** Visit https://www.who.int/dengue for `details`.';
    expect(normalizeTextForSpeech(raw)).toBe('Warning : Visit for details.');
  });

  it('truncates long responses cleanly at sentence boundaries for cloud TTS limit', () => {
    const text = 'Sentence one is concise. '.repeat(50);
    const result = truncateForCloudTts(text, 200);
    expect(result.length).toBeLessThanOrEqual(200);
    expect(result.endsWith('.')).toBe(true);
  });

  it('ranks natural te-IN Telugu voices first and never falls back to English for Telugu', () => {
    const enOnly = [{ lang: 'en-IN', name: 'Google English India' }];
    expect(rankVoiceForLanguage('te', enOnly)).toBeUndefined();

    const mixed = [
      { lang: 'en-IN', name: 'Google English India' },
      { lang: 'te-IN', name: 'Generic Telugu' },
      { lang: 'te-IN', name: 'Google తెలుగు' },
    ];
    expect(rankVoiceForLanguage('te', mixed)?.name).toBe('Google తెలుగు');
  });

  it('resolves browser-first TTS order for English and routes Telugu directly to Gemini when no local voice exists', () => {
    expect(resolveTtsOrder('en', 'browser_native', true, true, true)).toEqual(['browser', 'gemini']);
    expect(resolveTtsOrder('te', 'browser_native', true, false, true)).toEqual(['gemini']);
    expect(resolveTtsOrder('te', 'browser_native', true, false, false)).toEqual([]);
    expect(resolveTtsOrder('te', 'browser_native', true, true, true)).toEqual(['browser', 'gemini']);
    expect(resolveTtsOrder('en', 'gemini_tts', true, true, true)).toEqual(['gemini', 'browser']);
  });

  it('only falls back STT to cloud for recoverable engine/network failures', () => {
    expect(shouldFallbackSttToCloud('network')).toBe(true);
    expect(shouldFallbackSttToCloud('language-not-supported')).toBe(true);
    expect(shouldFallbackSttToCloud('service-not-allowed')).toBe(true);
    expect(shouldFallbackSttToCloud('audio-capture')).toBe(true);
    expect(shouldFallbackSttToCloud('not-allowed')).toBe(false);
    expect(shouldFallbackSttToCloud('no-speech')).toBe(false);
  });

  it('evicts the least-recently-used TTS audio entry when capacity is reached', () => {
    const cache = new TtsAudioCache(2);
    cache.set('en', 'first', 'data:audio/wav;base64,111');
    cache.set('en', 'second', 'data:audio/wav;base64,222');
    expect(cache.get('en', 'first')).toBe('data:audio/wav;base64,111');
    cache.set('te', 'third', 'data:audio/wav;base64,333');
    expect(cache.size).toBe(2);
    expect(cache.get('en', 'second')).toBeUndefined();
    expect(cache.get('en', 'first')).toBe('data:audio/wav;base64,111');
    expect(cache.get('te', 'third')).toBe('data:audio/wav;base64,333');
  });

  it('provides localized bilingual error strings', () => {
    expect(getSpeechErrorMessage('NO_TELUGU_VOICE', 'en')).toContain('Telugu audio');
    expect(getSpeechErrorMessage('NO_TELUGU_VOICE', 'te')).toContain('తెలుగు ఆడియో');
    expect(getSpeechErrorMessage('AUTOPLAY_BLOCKED', 'en')).toContain('tap play');
    expect(getSpeechErrorMessage('AUTOPLAY_BLOCKED', 'te')).toContain('ప్లే');
    expect(getSpeechErrorMessage('STT_SWITCHED_TO_CLOUD', 'en')).toContain('cloud recording');
    expect(getSpeechErrorMessage('STT_SWITCHED_TO_CLOUD', 'te')).toContain('క్లౌడ్ రికార్డింగ్');
  });

  it('applies tiered cloud cooldowns for unconfigured vs transient errors', () => {
    expect(computeCloudCooldownMs({ status: 503, code: 'NOT_CONFIGURED' })).toBe(60_000);
    expect(computeCloudCooldownMs({ status: 503, message: 'GEMINI_API_KEY is not configured' })).toBe(60_000);
    expect(computeCloudCooldownMs({ status: 504, code: 'TIMEOUT' })).toBe(15_000);
    expect(computeCloudCooldownMs({ status: 502, code: 'EMPTY_OUTPUT' })).toBe(15_000);
    expect(computeCloudCooldownMs({ status: 400, message: 'Bad request' })).toBe(0);
  });
});
