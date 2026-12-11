import type { Language } from '../types';
import { api } from './api';

export type SpeechEnginePreference = 'browser_native' | 'gemini_tts';
export type ActiveSpeechProvider = 'browser' | 'gemini' | 'none';
export type ListenState = 'idle' | 'listening' | 'recording' | 'transcribing';

export type SpeechErrorCode =
  | 'STT_UNSUPPORTED'
  | 'MIC_PERMISSION_DENIED'
  | 'NO_SPEECH'
  | 'AUDIO_TOO_LONG'
  | 'CLOUD_STT_UNAVAILABLE'
  | 'STT_SWITCHED_TO_CLOUD'
  | 'NO_TELUGU_VOICE'
  | 'TTS_UNSUPPORTED'
  | 'TTS_STALLED'
  | 'TTS_SYNTHESIS_ERROR'
  | 'AUTOPLAY_BLOCKED'
  | 'CLOUD_TTS_UNAVAILABLE';

export interface SpeechError {
  code: SpeechErrorCode;
  providerAttempted: ActiveSpeechProvider;
  recoverable: boolean;
  message: string;
}

export interface SpeechErrorInfo {
  code?: 'NO_TELUGU_VOICE' | 'UNSUPPORTED' | 'SYNTHESIS_ERROR' | SpeechErrorCode;
  message: string;
}

export interface ListenOptions {
  language: Language;
  preferCloud?: boolean;
  maxDurationMs?: number;
  maxBytes?: number;
  onInterim?: (transcript: string) => void;
  onFinal: (transcript: string, provider: ActiveSpeechProvider) => void;
  onStateChange?: (state: ListenState) => void;
  onNotice?: (message: string, code: SpeechErrorCode) => void;
  onError: (error: SpeechError) => void;
}

export interface SpeakOptions {
  text: string;
  language: Language;
  speed?: number;
  preference?: SpeechEnginePreference;
  onLoading?: () => void;
  onStart?: (provider: ActiveSpeechProvider) => void;
  onEnd?: () => void;
  onError?: (error: SpeechError) => void;
}

export interface SpeechCapabilities {
  browserStt: boolean;
  mediaRecorder: boolean;
  browserTts: boolean;
  hasEnglishVoice: boolean;
  hasTeluguVoice: boolean;
}

export interface SpeechService {
  getCapabilities(): Promise<SpeechCapabilities>;
  listen(options: ListenOptions): Promise<void>;
  stopListening(): void;
  speak(options: SpeakOptions): Promise<void>;
  setPlaybackSpeed(speed: number): void;
  pause(): void;
  resume(): void;
  stopSpeaking(): void;
  clearAudioCache(): void;
}

export interface SpeechCloudAdapter {
  transcribeAudio(audioBase64: string, mimeType: string, language: Language): Promise<{ transcript?: string }>;
  synthesizeSpeech(text: string, language: Language): Promise<{ audio_base64?: string }>;
}

const DEFAULT_MAX_RECORDING_MS = 30_000;
const DEFAULT_MAX_RECORDING_BYTES = 3_500_000; // Keeps base64 safely under Express 5 MB limit
const CLOUD_TTS_MAX_CHARS = 950; // Safely under Express 1,000-character limit
const BROWSER_TTS_START_WATCHDOG_MS = 1_500;
const CLOUD_COOLDOWN_MS = 60_000;
const CLOUD_TRANSIENT_COOLDOWN_MS = 15_000;
const VOICE_LOAD_TIMEOUT_MS = 1_000;

const SPEECH_ERROR_MESSAGES: Record<SpeechErrorCode, Record<Language, string>> = {
  MIC_PERMISSION_DENIED: {
    en: 'Microphone access is blocked. Allow permission in your browser settings, or type your question below.',
    te: 'మైక్రోఫోన్ అనుమతి నిలిపివేయబడింది. బ్రౌజర్ సెట్టింగ్‌లలో అనుమతించండి లేదా మీ ప్రశ్నను టైప్ చేయండి.',
  },
  NO_SPEECH: {
    en: "Didn't catch that. Tap the microphone and speak clearly, or type your question.",
    te: 'మీ మాట స్పష్టంగా వినిపించలేదు. మైక్రోఫోన్‌ను మళ్లీ నొక్కి మాట్లాడండి లేదా టైప్ చేయండి.',
  },
  AUDIO_TOO_LONG: {
    en: 'Reached the 30-second voice limit. Transcribing what was recorded now.',
    te: '30 సెకన్ల వాయిస్ పరిమితి పూర్తయింది. రికార్డ్ అయిన మాటను టెక్స్ట్‌గా మారుస్తున్నాము.',
  },
  STT_UNSUPPORTED: {
    en: "Voice typing isn't supported in this browser. Please type your question below.",
    te: 'ఈ బ్రౌజర్‌లో వాయిస్ టైపింగ్ అందుబాటులో లేదు. దయచేసి మీ ప్రశ్నను క్రింద టైప్ చేయండి.',
  },
  CLOUD_STT_UNAVAILABLE: {
    en: 'Voice transcription is temporarily unavailable. You can type your question directly.',
    te: 'వాయిస్ ట్రాన్స్‌క్రిప్షన్ తాత్కాలికంగా అందుబాటులో లేదు. మీరు నేరుగా టైప్ చేయవచ్చు.',
  },
  STT_SWITCHED_TO_CLOUD: {
    en: 'Browser voice unavailable — switched to cloud recording. Tap stop when finished speaking.',
    te: 'బ్రౌజర్ వాయిస్ అందుబాటులో లేదు — క్లౌడ్ రికార్డింగ్ ప్రారంభమైంది. మాట్లాడటం పూర్తయ్యాక స్టాప్ నొక్కండి.',
  },
  NO_TELUGU_VOICE: {
    en: "Telugu audio isn't available on this device right now. The full answer is shown in text.",
    te: 'ఈ పరికరంలో ప్రస్తుతం తెలుగు ఆడియో అందుబాటులో లేదు. పూర్తి సమాధానం టెక్స్ట్‌లో ఉంది.',
  },
  TTS_UNSUPPORTED: {
    en: "Read-aloud isn't supported in this browser. The full answer is shown in text.",
    te: 'ఈ బ్రౌజర్‌లో చదివి వినిపించే సౌకర్యం లేదు. పూర్తి సమాధానం టెక్స్ట్‌లో ఉంది.',
  },
  TTS_STALLED: {
    en: 'Could not play audio in this browser. Tap retry or read the answer above.',
    te: 'ఈ బ్రౌజర్‌లో ఆడియో ప్లే కాలేదు. మళ్లీ ప్రయత్నించండి లేదా పై సమాధానాన్ని చదవండి.',
  },
  TTS_SYNTHESIS_ERROR: {
    en: 'Could not play audio in this browser. Tap retry or read the answer above.',
    te: 'ఈ బ్రౌజర్‌లో ఆడియో ప్లే కాలేదు. మళ్లీ ప్రయత్నించండి లేదా పై సమాధానాన్ని చదవండి.',
  },
  AUTOPLAY_BLOCKED: {
    en: 'Audio is ready — tap play once more to hear it.',
    te: 'ఆడియో సిద్ధంగా ఉంది — వినడానికి ప్లే బటన్‌ను మరోసారి నొక్కండి.',
  },
  CLOUD_TTS_UNAVAILABLE: {
    en: 'Cloud voice is temporarily unavailable. The full answer remains visible to read.',
    te: 'క్లౌడ్ వాయిస్ తాత్కాలికంగా అందుబాటులో లేదు. పూర్తి సమాధానం చదువుకోవడానికి ఇక్కడ ఉంది.',
  },
};

export function getSpeechErrorMessage(code: SpeechErrorCode, language: Language): string {
  return SPEECH_ERROR_MESSAGES[code][language];
}

function createSpeechError(
  code: SpeechErrorCode,
  language: Language,
  providerAttempted: ActiveSpeechProvider,
  recoverable = true
): SpeechError {
  return {
    code,
    providerAttempted,
    recoverable,
    message: getSpeechErrorMessage(code, language),
  };
}

export function normalizeTextForSpeech(text: string): string {
  return text
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\[\d+(?:\s*,\s*\d+)*\]/g, '')
    .replace(/[*_`#>~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function truncateForCloudTts(text: string, maxLength = CLOUD_TTS_MAX_CHARS): string {
  const cleaned = normalizeTextForSpeech(text);
  if (cleaned.length <= maxLength) return cleaned;

  const slice = cleaned.slice(0, maxLength);
  const sentenceEnd = Math.max(
    slice.lastIndexOf('. '),
    slice.lastIndexOf('! '),
    slice.lastIndexOf('? '),
    slice.lastIndexOf('। '),
    slice.lastIndexOf('॥ ')
  );
  if (sentenceEnd >= Math.floor(maxLength * 0.5)) {
    return slice.slice(0, sentenceEnd + 1).trim();
  }
  const lastSpace = slice.lastIndexOf(' ');
  return (lastSpace > 0 ? slice.slice(0, lastSpace) : slice).trim();
}

export function splitTextIntoSpeakableSentences(text: string, maxChunkLength = 160): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];

  // Split by English & Indic sentence terminators
  const rawSentences = cleaned.split(/(?<=[.!?।॥])\s+/).filter(Boolean);
  const chunks: string[] = [];

  for (const sentence of rawSentences) {
    if (sentence.length <= maxChunkLength) {
      chunks.push(sentence);
      continue;
    }
    const clauses = sentence.split(/(?<=[,;:\u2014-])\s+/);
    let buffer = '';
    for (const clause of clauses) {
      if (clause.length > maxChunkLength) {
        if (buffer) {
          chunks.push(buffer.trim());
          buffer = '';
        }
        const words = clause.split(/\s+/);
        let wordBuf = '';
        for (const w of words) {
          if ((wordBuf + ' ' + w).trim().length > maxChunkLength && wordBuf) {
            chunks.push(wordBuf.trim());
            wordBuf = w;
          } else {
            wordBuf = (wordBuf + ' ' + w).trim();
          }
        }
        if (wordBuf) chunks.push(wordBuf.trim());
      } else if ((buffer + ' ' + clause).trim().length > maxChunkLength && buffer) {
        chunks.push(buffer.trim());
        buffer = clause;
      } else {
        buffer = (buffer + ' ' + clause).trim();
      }
    }
    if (buffer) chunks.push(buffer.trim());
  }

  return chunks;
}

export type VoiceDescriptor = Pick<SpeechSynthesisVoice, 'lang' | 'name'>;

const PREFERRED_VOICE_BRAND_RE = /(google|microsoft|natural|neural|enhanced|premium)/i;

export function rankVoiceForLanguage<T extends VoiceDescriptor>(
  language: Language,
  voices: T[]
): T | undefined {
  if (language === 'te') {
    const isTelugu = (v: T) =>
      v.lang.toLowerCase().startsWith('te') || v.name.toLowerCase().includes('telugu');
    const teluguVoices = voices.filter(isTelugu);
    if (teluguVoices.length === 0) return undefined;

    return (
      teluguVoices.find((v) => v.lang.toLowerCase() === 'te-in' && PREFERRED_VOICE_BRAND_RE.test(v.name)) ||
      teluguVoices.find((v) => v.lang.toLowerCase() === 'te-in') ||
      teluguVoices.find((v) => PREFERRED_VOICE_BRAND_RE.test(v.name)) ||
      teluguVoices[0]
    );
  }

  return (
    voices.find((v) => v.lang.toLowerCase() === 'en-in' && PREFERRED_VOICE_BRAND_RE.test(v.name)) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en-in')) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en-gb')) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en'))
  );
}

export function resolveTtsOrder(
  language: Language,
  preference: SpeechEnginePreference,
  browserSupported: boolean,
  hasMatchingVoice: boolean,
  cloudAllowed: boolean
): Array<'browser' | 'gemini'> {
  const canUseBrowser = browserSupported && (language === 'en' ? true : hasMatchingVoice);
  const order: Array<'browser' | 'gemini'> = [];

  if (preference === 'gemini_tts') {
    if (cloudAllowed) order.push('gemini');
    if (canUseBrowser) order.push('browser');
    return order;
  }

  if (canUseBrowser) order.push('browser');
  if (cloudAllowed) order.push('gemini');
  return order;
}

export function shouldFallbackSttToCloud(browserError: string): boolean {
  return (
    browserError === 'network' ||
    browserError === 'service-not-allowed' ||
    browserError === 'language-not-supported' ||
    browserError === 'audio-capture'
  );
}

export class TtsAudioCache {
  private readonly cache = new Map<string, string>();
  private readonly maxEntries: number;

  constructor(maxEntries = 12) {
    this.maxEntries = maxEntries;
  }

  private buildKey(language: Language, text: string): string {
    return `${language}:${normalizeTextForSpeech(text)}`;
  }

  public get(language: Language, text: string): string | undefined {
    const key = this.buildKey(language, text);
    const hit = this.cache.get(key);
    if (!hit) return undefined;
    // Refresh recency for LRU ordering
    this.cache.delete(key);
    this.cache.set(key, hit);
    return hit;
  }

  public set(language: Language, text: string, audioDataUrl: string): void {
    const key = this.buildKey(language, text);
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.maxEntries) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) {
        this.cache.delete(oldestKey);
      }
    }
    this.cache.set(key, audioDataUrl);
  }

  public clear(): void {
    this.cache.clear();
  }

  public get size(): number {
    return this.cache.size;
  }
}

function getBrowserSpeechRecognitionCtor(): any {
  if (typeof window === 'undefined') return null;
  return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;
}

function pickRecorderMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return 'audio/webm';
  }
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg'];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || 'audio/webm';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      if (!base64) {
        reject(new Error('Failed to encode audio payload'));
        return;
      }
      resolve(base64);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read audio recording'));
    reader.readAsDataURL(blob);
  });
}

export function computeCloudCooldownMs(err: any): number {
  const code = String(err?.code || '').toUpperCase();
  const status = Number(err?.status);
  const message = String(err?.message || '').toLowerCase();
  if (code === 'NOT_CONFIGURED' || (status === 503 && message.includes('not configured'))) {
    return CLOUD_COOLDOWN_MS;
  }
  if (code === 'TIMEOUT' || code === 'UPSTREAM_ERROR' || status === 502 || status === 503 || status === 504) {
    return CLOUD_TRANSIENT_COOLDOWN_MS;
  }
  return 0;
}

export class SpeechRecognitionService {
  private recognition: any = null;
  private isListening = false;

  constructor() {
    const SpeechRecognition = getBrowserSpeechRecognitionCtor();
    if (SpeechRecognition) {
      this.recognition = new SpeechRecognition();
      this.recognition.continuous = false;
      this.recognition.interimResults = true;
    }
  }

  public isSupported(): boolean {
    return this.recognition !== null;
  }

  public startListening(
    language: Language,
    onResult: (transcript: string, isFinal: boolean) => void,
    onError: (err: string, rawCode?: string) => void,
    onEnd: () => void
  ) {
    if (!this.recognition) {
      onError(getSpeechErrorMessage('STT_UNSUPPORTED', language), 'unsupported');
      return;
    }

    try {
      this.recognition.lang = language === 'te' ? 'te-IN' : 'en-IN';
      this.isListening = true;

      this.recognition.onresult = (event: any) => {
        let interim = '';
        let final = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            final += event.results[i][0].transcript;
          } else {
            interim += event.results[i][0].transcript;
          }
        }
        onResult(final || interim, Boolean(final));
      };

      this.recognition.onerror = (event: any) => {
        this.isListening = false;
        const rawCode = String(event?.error || 'unknown');
        if (rawCode === 'no-speech' || rawCode === 'aborted') {
          onError(getSpeechErrorMessage('NO_SPEECH', language), rawCode);
        } else if (rawCode === 'not-allowed') {
          onError(getSpeechErrorMessage('MIC_PERMISSION_DENIED', language), rawCode);
        } else {
          onError(`Speech recognition notice: ${rawCode}`, rawCode);
        }
      };

      this.recognition.onend = () => {
        this.isListening = false;
        onEnd();
      };

      this.recognition.start();
    } catch (err: any) {
      this.isListening = false;
      onError(err?.message || 'Failed to start speech recognition', 'start-failed');
    }
  }

  public stopListening() {
    if (this.recognition && this.isListening) {
      try {
        this.recognition.stop();
      } catch {
        // ignore stop race conditions
      }
      this.isListening = false;
    }
  }
}

export class SpeechSynthesisService {
  private synth: SpeechSynthesis | null = null;
  private voices: SpeechSynthesisVoice[] = [];
  private voicesLoaded = false;
  private voiceWaiters: Array<(voices: SpeechSynthesisVoice[]) => void> = [];
  private currentUtterance: SpeechSynthesisUtterance | null = null;
  private playbackRunId = 0;

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.synth = window.speechSynthesis;
      this.refreshVoices();
      if (typeof this.synth.addEventListener === 'function') {
        this.synth.addEventListener('voiceschanged', this.handleVoicesChanged);
      } else {
        this.synth.onvoiceschanged = this.handleVoicesChanged;
      }
    }
  }

  private handleVoicesChanged = () => {
    this.refreshVoices();
  };

  private refreshVoices() {
    if (!this.synth) return;
    const loaded = this.synth.getVoices();
    if (loaded && loaded.length > 0) {
      this.voices = loaded;
      this.voicesLoaded = true;
      const waiters = this.voiceWaiters.splice(0, this.voiceWaiters.length);
      for (const resolve of waiters) {
        resolve(this.voices);
      }
    }
  }

  public async waitForVoices(timeoutMs = VOICE_LOAD_TIMEOUT_MS): Promise<SpeechSynthesisVoice[]> {
    if (!this.synth) return [];
    this.refreshVoices();
    if (this.voicesLoaded && this.voices.length > 0) {
      return this.voices;
    }
    return new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        const idx = this.voiceWaiters.indexOf(onVoices);
        if (idx >= 0) this.voiceWaiters.splice(idx, 1);
        this.refreshVoices();
        resolve(this.voices);
      }, timeoutMs);

      const onVoices = (voices: SpeechSynthesisVoice[]) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(voices);
      };

      this.voiceWaiters.push(onVoices);
    });
  }

  public pickVoice(language: Language, voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
    return rankVoiceForLanguage(language, voices);
  }

  public isSupported(): boolean {
    return this.synth !== null;
  }

  public hasVoiceForLanguage(language: Language): boolean {
    this.refreshVoices();
    return Boolean(this.pickVoice(language, this.voices));
  }

  public async speak(
    text: string,
    language: Language,
    speed: number = 1.0,
    onStart?: () => void,
    onEnd?: () => void,
    onError?: (err: SpeechErrorInfo) => void,
    startWatchdogMs = BROWSER_TTS_START_WATCHDOG_MS
  ) {
    if (!this.synth) {
      onError?.({
        code: 'TTS_UNSUPPORTED',
        message: getSpeechErrorMessage('TTS_UNSUPPORTED', language),
      });
      return;
    }

    this.stop();
    const runId = ++this.playbackRunId;

    if (this.synth.paused) {
      this.synth.resume();
    }

    const voices = await this.waitForVoices();
    if (runId !== this.playbackRunId) return;

    const matchingVoice = this.pickVoice(language, voices);
    if (language === 'te' && !matchingVoice) {
      onError?.({
        code: 'NO_TELUGU_VOICE',
        message: getSpeechErrorMessage('NO_TELUGU_VOICE', language),
      });
      return;
    }

    const chunks = splitTextIntoSpeakableSentences(normalizeTextForSpeech(text), 160);
    if (chunks.length === 0) {
      onEnd?.();
      return;
    }

    let started = false;
    let watchdogTimer: ReturnType<typeof setTimeout> | null = null;

    const clearWatchdog = () => {
      if (watchdogTimer) {
        clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
    };

    const speakChunk = (index: number) => {
      if (!this.synth || runId !== this.playbackRunId) return;
      if (index >= chunks.length) {
        clearWatchdog();
        this.currentUtterance = null;
        onEnd?.();
        return;
      }

      const utterance = new SpeechSynthesisUtterance(chunks[index]);
      utterance.rate = speed;
      utterance.pitch = 1.0;
      utterance.lang = language === 'te' ? 'te-IN' : 'en-IN';
      if (matchingVoice) {
        utterance.voice = matchingVoice;
      }

      if (!started && startWatchdogMs > 0) {
        clearWatchdog();
        watchdogTimer = setTimeout(() => {
          if (started || runId !== this.playbackRunId) return;
          this.stop();
          onError?.({
            code: 'TTS_STALLED',
            message: getSpeechErrorMessage('TTS_STALLED', language),
          });
        }, startWatchdogMs);
      }

      utterance.onstart = () => {
        if (runId !== this.playbackRunId) return;
        clearWatchdog();
        if (!started) {
          started = true;
          onStart?.();
        }
      };

      utterance.onend = () => {
        if (runId !== this.playbackRunId) return;
        clearWatchdog();
        speakChunk(index + 1);
      };

      utterance.onerror = (e: any) => {
        if (runId !== this.playbackRunId) return;
        clearWatchdog();
        this.currentUtterance = null;
        if (e?.error === 'interrupted' || e?.error === 'canceled') {
          onEnd?.();
          return;
        }
        onError?.({
          code: 'TTS_SYNTHESIS_ERROR',
          message: getSpeechErrorMessage('TTS_SYNTHESIS_ERROR', language),
        });
      };

      this.currentUtterance = utterance;
      this.synth.speak(utterance);
    };

    speakChunk(0);
  }

  public pause() {
    if (this.synth && this.synth.speaking) {
      this.synth.pause();
    }
  }

  public resume() {
    if (this.synth && this.synth.paused) {
      this.synth.resume();
    }
  }

  public stop() {
    this.playbackRunId++;
    if (this.synth) {
      this.synth.cancel();
      this.currentUtterance = null;
    }
  }
}

export class SpeechOrchestrator implements SpeechService {
  private readonly recognizer: SpeechRecognitionService;
  private readonly synthesizer: SpeechSynthesisService;
  private readonly cloud: SpeechCloudAdapter;
  private readonly audioCache = new TtsAudioCache(12);

  private currentAudio: HTMLAudioElement | null = null;
  private activeTtsProvider: ActiveSpeechProvider = 'none';
  private activeSpeakOptions: SpeakOptions | null = null;
  private playbackRunId = 0;

  private listenRunId = 0;
  private activeRecorder: MediaRecorder | null = null;
  private activeStream: MediaStream | null = null;
  private recorderTimeout: ReturnType<typeof setTimeout> | null = null;
  private recorderCanceled = false;

  private cloudSttCooldownUntil = 0;
  private cloudTtsCooldownUntil = 0;

  constructor(
    recognizer = new SpeechRecognitionService(),
    synthesizer = new SpeechSynthesisService(),
    cloud: SpeechCloudAdapter = {
      transcribeAudio: (audioBase64, mimeType, language) =>
        api.transcribeAudio(audioBase64, mimeType, language),
      synthesizeSpeech: (text, language) => api.synthesizeSpeech(text, language),
    }
  ) {
    this.recognizer = recognizer;
    this.synthesizer = synthesizer;
    this.cloud = cloud;
  }

  public async getCapabilities(): Promise<SpeechCapabilities> {
    const voices = await this.synthesizer.waitForVoices();
    return {
      browserStt: this.recognizer.isSupported(),
      mediaRecorder:
        typeof window !== 'undefined' &&
        typeof MediaRecorder !== 'undefined' &&
        Boolean(navigator.mediaDevices?.getUserMedia),
      browserTts: this.synthesizer.isSupported(),
      hasEnglishVoice: Boolean(rankVoiceForLanguage('en', voices)),
      hasTeluguVoice: Boolean(rankVoiceForLanguage('te', voices)),
    };
  }

  private hasMediaRecorder(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof MediaRecorder !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia)
    );
  }

  private cleanupRecorderResources(): void {
    if (this.recorderTimeout) {
      clearTimeout(this.recorderTimeout);
      this.recorderTimeout = null;
    }
    if (this.activeStream) {
      for (const track of this.activeStream.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      this.activeStream = null;
    }
    this.activeRecorder = null;
  }

  public async listen(options: ListenOptions): Promise<void> {
    this.stopListening();
    const runId = ++this.listenRunId;
    const cloudAllowed = Date.now() >= this.cloudSttCooldownUntil;

    const tryCloudRecording = async () => {
      if (runId !== this.listenRunId) return;
      if (!this.hasMediaRecorder()) {
        options.onStateChange?.('idle');
        options.onError(createSpeechError('STT_UNSUPPORTED', options.language, 'none', false));
        return;
      }
      if (!cloudAllowed || Date.now() < this.cloudSttCooldownUntil) {
        options.onStateChange?.('idle');
        options.onError(createSpeechError('CLOUD_STT_UNAVAILABLE', options.language, 'gemini', true));
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (runId !== this.listenRunId) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        this.activeStream = stream;
        this.recorderCanceled = false;

        const mimeType = pickRecorderMimeType();
        const recorder = new MediaRecorder(stream, { mimeType });
        this.activeRecorder = recorder;

        const chunks: BlobPart[] = [];
        let totalBytes = 0;
        const maxBytes = options.maxBytes ?? DEFAULT_MAX_RECORDING_BYTES;
        const maxDurationMs = options.maxDurationMs ?? DEFAULT_MAX_RECORDING_MS;

        recorder.ondataavailable = (event: BlobEvent) => {
          if (event.data && event.data.size > 0) {
            chunks.push(event.data);
            totalBytes += event.data.size;
            if (totalBytes >= maxBytes && recorder.state === 'recording') {
              options.onNotice?.(getSpeechErrorMessage('AUDIO_TOO_LONG', options.language), 'AUDIO_TOO_LONG');
              recorder.stop();
            }
          }
        };

        recorder.onstop = async () => {
          const canceled = this.recorderCanceled;
          this.cleanupRecorderResources();
          if (canceled || runId !== this.listenRunId) {
            options.onStateChange?.('idle');
            return;
          }
          if (chunks.length === 0) {
            options.onStateChange?.('idle');
            options.onError(createSpeechError('NO_SPEECH', options.language, 'gemini', true));
            return;
          }

          options.onStateChange?.('transcribing');
          try {
            const normalizedMime = mimeType.split(';')[0].trim() || 'audio/webm';
            const blob = new Blob(chunks, { type: normalizedMime });
            const base64 = await blobToBase64(blob);
            const data = await this.cloud.transcribeAudio(base64, normalizedMime, options.language);
            if (runId !== this.listenRunId) return;

            const transcript = String(data?.transcript || '').trim();
            options.onStateChange?.('idle');
            if (!transcript) {
              options.onError(createSpeechError('NO_SPEECH', options.language, 'gemini', true));
              return;
            }
            options.onFinal(transcript, 'gemini');
          } catch (err: any) {
            if (runId !== this.listenRunId) return;
            const cooldown = computeCloudCooldownMs(err);
            if (cooldown > 0) {
              this.cloudSttCooldownUntil = Date.now() + cooldown;
            }
            options.onStateChange?.('idle');
            options.onError(createSpeechError('CLOUD_STT_UNAVAILABLE', options.language, 'gemini', true));
          }
        };

        recorder.onerror = () => {
          this.cleanupRecorderResources();
          if (runId !== this.listenRunId) return;
          options.onStateChange?.('idle');
          options.onError(createSpeechError('CLOUD_STT_UNAVAILABLE', options.language, 'gemini', true));
        };

        recorder.start(500);
        options.onStateChange?.('recording');

        this.recorderTimeout = setTimeout(() => {
          if (runId === this.listenRunId && recorder.state === 'recording') {
            options.onNotice?.(getSpeechErrorMessage('AUDIO_TOO_LONG', options.language), 'AUDIO_TOO_LONG');
            recorder.stop();
          }
        }, maxDurationMs);
      } catch (err: any) {
        this.cleanupRecorderResources();
        if (runId !== this.listenRunId) return;
        const name = String(err?.name || '');
        const code: SpeechErrorCode =
          name === 'NotAllowedError' || name === 'PermissionDeniedError'
            ? 'MIC_PERMISSION_DENIED'
            : 'CLOUD_STT_UNAVAILABLE';
        options.onStateChange?.('idle');
        options.onError(createSpeechError(code, options.language, 'gemini', code !== 'MIC_PERMISSION_DENIED'));
      }
    };

    if (options.preferCloud || !this.recognizer.isSupported()) {
      await tryCloudRecording();
      return;
    }

    let latestTranscript = '';
    let settled = false;
    options.onStateChange?.('listening');

    this.recognizer.startListening(
      options.language,
      (transcript, isFinal) => {
        if (runId !== this.listenRunId || settled) return;
        latestTranscript = transcript;
        if (isFinal) {
          settled = true;
          this.recognizer.stopListening();
          options.onStateChange?.('idle');
          options.onFinal(transcript.trim(), 'browser');
        } else {
          options.onInterim?.(transcript);
        }
      },
      (_errMessage, rawCode = '') => {
        if (runId !== this.listenRunId || settled) return;
        settled = true;

        if (shouldFallbackSttToCloud(rawCode) && this.hasMediaRecorder() && Date.now() >= this.cloudSttCooldownUntil) {
          options.onNotice?.(getSpeechErrorMessage('STT_SWITCHED_TO_CLOUD', options.language), 'STT_SWITCHED_TO_CLOUD');
          void tryCloudRecording();
          return;
        }

        options.onStateChange?.('idle');
        if (rawCode === 'not-allowed') {
          options.onError(createSpeechError('MIC_PERMISSION_DENIED', options.language, 'browser', false));
        } else if (rawCode === 'no-speech' || rawCode === 'aborted') {
          options.onError(createSpeechError('NO_SPEECH', options.language, 'browser', true));
        } else if (rawCode === 'unsupported') {
          options.onError(createSpeechError('STT_UNSUPPORTED', options.language, 'browser', false));
        } else {
          options.onError(createSpeechError('CLOUD_STT_UNAVAILABLE', options.language, 'browser', true));
        }
      },
      () => {
        if (runId !== this.listenRunId || settled) return;
        settled = true;
        options.onStateChange?.('idle');
        if (latestTranscript.trim()) {
          options.onFinal(latestTranscript.trim(), 'browser');
        }
      }
    );
  }

  public stopListening(): void {
    this.recognizer.stopListening();
    if (this.activeRecorder && this.activeRecorder.state === 'recording') {
      // Allow MediaRecorder's onstop handler to transcribe captured audio
      try {
        this.activeRecorder.stop();
      } catch {
        this.recorderCanceled = true;
        this.cleanupRecorderResources();
      }
      return;
    }
    this.listenRunId++;
    this.recorderCanceled = true;
    this.cleanupRecorderResources();
  }

  public async speak(options: SpeakOptions): Promise<void> {
    this.stopSpeaking();
    const runId = ++this.playbackRunId;
    const speed = options.speed ?? 1.0;
    const preference = options.preference ?? 'browser_native';
    const normalized = normalizeTextForSpeech(options.text);

    if (!normalized) {
      options.onEnd?.();
      return;
    }

    this.activeSpeakOptions = { ...options, text: normalized, speed, preference };

    const browserSupported = this.synthesizer.isSupported();
    const voices = browserSupported ? await this.synthesizer.waitForVoices() : [];
    if (runId !== this.playbackRunId) return;

    const hasMatchingVoice = Boolean(rankVoiceForLanguage(options.language, voices));
    const cachedAudio = this.audioCache.get(options.language, normalized);
    const cloudAllowed = Boolean(cachedAudio) || Date.now() >= this.cloudTtsCooldownUntil;

    const order = resolveTtsOrder(
      options.language,
      preference,
      browserSupported,
      hasMatchingVoice,
      cloudAllowed
    );

    let lastCode: SpeechErrorCode | null = null;
    let lastProvider: ActiveSpeechProvider = 'none';

    for (const provider of order) {
      if (runId !== this.playbackRunId) return;
      lastProvider = provider;

      if (provider === 'browser') {
        const result = await this.playWithBrowser(normalized, options.language, speed, runId, () => {
          this.activeTtsProvider = 'browser';
          options.onStart?.('browser');
        });
        if (runId !== this.playbackRunId) return;
        if (result.ok) {
          this.activeTtsProvider = 'none';
          this.activeSpeakOptions = null;
          options.onEnd?.();
          return;
        }
        lastCode = result.code;
      } else {
        const result = await this.playWithGemini(
          normalized,
          options.language,
          speed,
          runId,
          () => options.onLoading?.(),
          () => {
            this.activeTtsProvider = 'gemini';
            options.onStart?.('gemini');
          }
        );
        if (runId !== this.playbackRunId) return;
        if (result.ok) {
          this.activeTtsProvider = 'none';
          this.activeSpeakOptions = null;
          options.onEnd?.();
          return;
        }
        lastCode = result.code;
        if (result.code === 'AUTOPLAY_BLOCKED') break;
      }
    }

    this.activeTtsProvider = 'none';
    this.activeSpeakOptions = null;

    const finalCode: SpeechErrorCode =
      lastCode === 'AUTOPLAY_BLOCKED'
        ? 'AUTOPLAY_BLOCKED'
        : options.language === 'te' && !hasMatchingVoice
        ? 'NO_TELUGU_VOICE'
        : !browserSupported && !cloudAllowed
        ? 'TTS_UNSUPPORTED'
        : lastCode || 'CLOUD_TTS_UNAVAILABLE';

    options.onError?.(createSpeechError(finalCode, options.language, lastProvider, true));
  }

  private playWithBrowser(
    text: string,
    language: Language,
    speed: number,
    runId: number,
    onStart: () => void
  ): Promise<{ ok: true } | { ok: false; code: SpeechErrorCode }> {
    return new Promise((resolve) => {
      let settled = false;
      const finish = (outcome: { ok: true } | { ok: false; code: SpeechErrorCode }) => {
        if (settled) return;
        settled = true;
        resolve(outcome);
      };

      void this.synthesizer.speak(
        text,
        language,
        speed,
        () => {
          if (runId === this.playbackRunId) onStart();
        },
        () => finish({ ok: true }),
        (err) => {
          const code: SpeechErrorCode =
            err?.code === 'NO_TELUGU_VOICE' ||
            err?.code === 'TTS_UNSUPPORTED' ||
            err?.code === 'TTS_STALLED' ||
            err?.code === 'TTS_SYNTHESIS_ERROR'
              ? err.code
              : 'TTS_SYNTHESIS_ERROR';
          finish({ ok: false, code });
        },
        BROWSER_TTS_START_WATCHDOG_MS
      );
    });
  }

  private async playWithGemini(
    normalizedText: string,
    language: Language,
    speed: number,
    runId: number,
    onLoading: () => void,
    onStart: () => void
  ): Promise<{ ok: true } | { ok: false; code: SpeechErrorCode }> {
    let audioUrl = this.audioCache.get(language, normalizedText);

    if (!audioUrl) {
      onLoading();
      try {
        const cloudText = truncateForCloudTts(normalizedText, CLOUD_TTS_MAX_CHARS);
        const data = await this.cloud.synthesizeSpeech(cloudText, language);
        if (runId !== this.playbackRunId) return { ok: true };
        if (!data?.audio_base64) {
          return { ok: false, code: 'CLOUD_TTS_UNAVAILABLE' };
        }
        audioUrl = data.audio_base64;
        this.audioCache.set(language, normalizedText, audioUrl);
      } catch (err: any) {
        const cooldown = computeCloudCooldownMs(err);
        if (cooldown > 0) {
          this.cloudTtsCooldownUntil = Date.now() + cooldown;
        }
        return { ok: false, code: 'CLOUD_TTS_UNAVAILABLE' };
      }
    }

    if (typeof Audio === 'undefined') {
      return { ok: false, code: 'CLOUD_TTS_UNAVAILABLE' };
    }

    return new Promise((resolve) => {
      let settled = false;
      const finish = (outcome: { ok: true } | { ok: false; code: SpeechErrorCode }) => {
        if (settled) return;
        settled = true;
        resolve(outcome);
      };

      const audio = new Audio(audioUrl);
      audio.playbackRate = speed;
      this.currentAudio = audio;

      audio.onended = () => {
        if (this.currentAudio === audio) this.currentAudio = null;
        finish({ ok: true });
      };
      audio.onerror = () => {
        if (this.currentAudio === audio) this.currentAudio = null;
        finish({ ok: false, code: 'CLOUD_TTS_UNAVAILABLE' });
      };

      audio
        .play()
        .then(() => {
          if (runId !== this.playbackRunId) {
            audio.pause();
            finish({ ok: true });
            return;
          }
          onStart();
        })
        .catch((err: any) => {
          if (this.currentAudio === audio) this.currentAudio = null;
          const code: SpeechErrorCode =
            err?.name === 'NotAllowedError' ? 'AUTOPLAY_BLOCKED' : 'CLOUD_TTS_UNAVAILABLE';
          finish({ ok: false, code });
        });
    });
  }

  public setPlaybackSpeed(speed: number): void {
    if (this.activeSpeakOptions) {
      this.activeSpeakOptions.speed = speed;
    }
    if (this.activeTtsProvider === 'gemini' && this.currentAudio) {
      this.currentAudio.playbackRate = speed;
      return;
    }
    if (this.activeTtsProvider === 'browser' && this.activeSpeakOptions) {
      void this.speak({ ...this.activeSpeakOptions, speed, preference: 'browser_native' });
    }
  }

  public pause(): void {
    if (this.activeTtsProvider === 'gemini' && this.currentAudio) {
      this.currentAudio.pause();
    } else if (this.activeTtsProvider === 'browser') {
      this.synthesizer.pause();
    }
  }

  public resume(): void {
    if (this.activeTtsProvider === 'gemini' && this.currentAudio) {
      void this.currentAudio.play().catch(() => {});
    } else if (this.activeTtsProvider === 'browser') {
      this.synthesizer.resume();
    }
  }

  public stopSpeaking(): void {
    this.playbackRunId++;
    this.synthesizer.stop();
    if (this.currentAudio) {
      this.currentAudio.onended = null;
      this.currentAudio.onerror = null;
      this.currentAudio.pause();
      this.currentAudio.currentTime = 0;
      this.currentAudio = null;
    }
    this.activeTtsProvider = 'none';
    this.activeSpeakOptions = null;
  }

  public clearAudioCache(): void {
    this.audioCache.clear();
  }
}

export const speechRecognizer = new SpeechRecognitionService();
export const speechSynthesizer = new SpeechSynthesisService();
export const speechService: SpeechService = new SpeechOrchestrator(speechRecognizer, speechSynthesizer);
