import React, { useEffect, useRef, useState } from 'react';
import {
  Languages,
  Mic,
  Square,
  Volume2,
  AlertCircle,
  Cloud,
  CheckCircle2,
  Trash2,
} from 'lucide-react';
import { Language } from '../types';
import { useFirebase } from '../contexts/FirebaseContext';

interface LiveTranslatePageProps {
  language: Language;
  onOpenAuth: () => void;
}

const TARGET_LANGUAGES = [
  { code: 'te', label: 'తెలుగు (Telugu)' },
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी (Hindi)' },
  { code: 'ta', label: 'தமிழ் (Tamil)' },
  { code: 'kn', label: 'ಕನ್ನಡ (Kannada)' },
  { code: 'ml', label: 'മലയാളം (Malayalam)' },
  { code: 'bn', label: 'বাংলা (Bengali)' },
  { code: 'mr', label: 'मराठी (Marathi)' },
  { code: 'es', label: 'Español (Spanish)' },
  { code: 'fr', label: 'Français (French)' },
  { code: 'ar', label: 'العربية (Arabic)' },
];

const VOICE_OPTIONS = [
  { value: '', label: 'Mirror Speaker Voice (Default)' },
  { value: 'Kore', label: 'Kore (Clear Warm)' },
  { value: 'Zephyr', label: 'Zephyr (Steady Natural)' },
  { value: 'Puck', label: 'Puck (Conversational)' },
  { value: 'Charon', label: 'Charon (Deep Calm)' },
];

function float32ToPcm16Base64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function pcm16Base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const samples = Math.floor(len / 2);
  const float32 = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

export const LiveTranslatePage: React.FC<LiveTranslatePageProps> = ({
  language,
  onOpenAuth,
}) => {
  const isTe = language === 'te';
  const { firebaseUser, saveRecordToCloud } = useFirebase();

  const [targetLang, setTargetLang] = useState<string>(language === 'te' ? 'en' : 'te');
  const [voiceName, setVoiceName] = useState<string>('');
  const [sessionState, setSessionState] = useState<'idle' | 'connecting' | 'live'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inputTranscripts, setInputTranscripts] = useState<string[]>([]);
  const [outputTranscripts, setOutputTranscripts] = useState<string[]>([]);
  const [savingCloud, setSavingCloud] = useState(false);
  const [savedCloudId, setSavedCloudId] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const isStreamingRef = useRef(false);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const scheduledSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const stopPlaybackQueue = () => {
    for (const src of scheduledSourcesRef.current) {
      try {
        src.stop();
      } catch {}
    }
    scheduledSourcesRef.current.clear();
    if (outputAudioCtxRef.current) {
      nextStartTimeRef.current = outputAudioCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  };

  const cleanupAudioAndSocket = () => {
    isStreamingRef.current = false;
    stopPlaybackQueue();

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {}
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    if (inputAudioCtxRef.current) {
      inputAudioCtxRef.current.close().catch(() => {});
      inputAudioCtxRef.current = null;
    }

    if (outputAudioCtxRef.current) {
      outputAudioCtxRef.current.close().catch(() => {});
      outputAudioCtxRef.current = null;
    }

    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING) {
          wsRef.current.close();
        }
      } catch {}
      wsRef.current = null;
    }

    setSessionState('idle');
  };

  useEffect(() => {
    return () => {
      cleanupAudioAndSocket();
    };
  }, []);

  const schedulePcmChunk = (base64Audio: string) => {
    const outCtx = outputAudioCtxRef.current;
    if (!outCtx) return;
    if (outCtx.state === 'suspended') {
      outCtx.resume().catch(() => {});
    }

    const float32 = pcm16Base64ToFloat32(base64Audio);
    if (float32.length === 0) return;

    const buffer = outCtx.createBuffer(1, float32.length, 24000);
    buffer.copyToChannel(new Float32Array(float32), 0);

    const source = outCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(outCtx.destination);

    const startAt = Math.max(outCtx.currentTime, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;

    scheduledSourcesRef.current.add(source);
    source.onended = () => {
      scheduledSourcesRef.current.delete(source);
    };
  };

  const startLiveTranslation = async () => {
    if (sessionState !== 'idle') return;
    setErrorMsg(null);
    setSavedCloudId(null);
    setSessionState('connecting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      mediaStreamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputAudioCtxRef.current = inputCtx;
      outputAudioCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const params = new URLSearchParams({ targetLang });
      if (voiceName) params.set('voice', voiceName);

      const ws = new WebSocket(`${protocol}//${window.location.host}/api/live-translate?${params.toString()}`);
      wsRef.current = ws;

      const sourceNode = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      sourceNode.connect(processor);
      processor.connect(inputCtx.destination);

      processor.onaudioprocess = (event) => {
        if (!isStreamingRef.current) return;
        const socket = wsRef.current;
        if (!socket || socket.readyState !== WebSocket.OPEN) return;
        const channelData = event.inputBuffer.getChannelData(0);
        const pcmBase64 = float32ToPcm16Base64(channelData);
        socket.send(JSON.stringify({ audio: pcmBase64 }));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.ready) {
            isStreamingRef.current = true;
            setSessionState('live');
          }
          if (msg.error) {
            setErrorMsg(String(msg.error));
            cleanupAudioAndSocket();
            return;
          }
          if (typeof msg.inputTranscript === 'string' && msg.inputTranscript.trim()) {
            setInputTranscripts((prev) => [...prev, msg.inputTranscript.trim()]);
          }
          if (typeof msg.outputTranscript === 'string' && msg.outputTranscript.trim()) {
            setOutputTranscripts((prev) => [...prev, msg.outputTranscript.trim()]);
          }
          if (typeof msg.audio === 'string' && msg.audio.length > 0) {
            schedulePcmChunk(msg.audio);
          }
          if (msg.interrupted) {
            stopPlaybackQueue();
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        setErrorMsg(
          isTe
            ? 'లైవ్ ట్రాన్స్‌లేషన్ కనెక్షన్ విఫలమైంది.'
            : 'WebSocket connection to Live Translation failed.'
        );
        cleanupAudioAndSocket();
      };

      ws.onclose = () => {
        if (isStreamingRef.current) {
          cleanupAudioAndSocket();
        } else {
          setSessionState('idle');
        }
      };
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (isTe ? 'మైక్రోఫోన్ యాక్సెస్ అనుమతించబడలేదు.' : 'Microphone access is required for live translation.')
      );
      cleanupAudioAndSocket();
    }
  };

  const handleSaveTranscript = async () => {
    if (!firebaseUser) {
      onOpenAuth();
      return;
    }
    const combinedSummary = [
      `Target Language: ${targetLang}`,
      '--- Spoken Input ---',
      inputTranscripts.join(' '),
      '--- Translated Output ---',
      outputTranscripts.join(' '),
    ]
      .join('\n')
      .trim();
    if (!combinedSummary) return;

    setSavingCloud(true);
    try {
      const id = await saveRecordToCloud({
        recordType: 'live_translation',
        title: `Live Speech Translation → ${targetLang.toUpperCase()}`,
        summary: combinedSummary,
        sourceName: `Target: ${targetLang}`,
        language,
      });
      setSavedCloudId(id);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed saving transcript to Firebase.');
    } finally {
      setSavingCloud(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 md:py-8 space-y-6 animate-fade-in">
      {/* Header */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-5 sm:p-7 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center space-x-2 px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200/70 text-teal-800 text-[11px] font-bold uppercase tracking-wider">
              <Languages className="w-3.5 h-3.5" />
              <span>{isTe ? 'రియల్-టైమ్ వాయిస్ అనువాదం' : 'Real-Time Speech Translation'}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {isTe ? 'లైవ్ వాయిస్ ట్రాన్స్‌లేటర్' : 'Live Voice Interpreter'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
              {isTe
                ? 'తెలుగు, ఇంగ్లీష్ మరియు భారతీయ భాషలలో తక్షణ ప్రసంగ-నుండి-ప్రసంగ అనువాదం (16kHz మైక్ / 24kHz ఆడియో).'
                : 'Low-latency speech-to-speech interpretation for patients, caregivers, and ASHA community health outreach.'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {sessionState === 'idle' ? (
              <button
                type="button"
                onClick={startLiveTranslation}
                className="px-5 py-3 bg-teal-700 hover:bg-teal-800 text-white rounded-2xl text-sm font-bold shadow-sm flex items-center space-x-2 transition-colors"
              >
                <Mic className="w-4 h-4" />
                <span>{isTe ? 'లైవ్ అనువాదం ప్రారంభించండి' : 'Start Live Interpreting'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={cleanupAudioAndSocket}
                className="px-5 py-3 bg-rose-600 hover:bg-rose-700 text-white rounded-2xl text-sm font-bold shadow-sm flex items-center space-x-2 transition-colors"
              >
                <Square className="w-4 h-4 fill-current" />
                <span>
                  {sessionState === 'connecting'
                    ? isTe ? 'కనెక్ట్ అవుతోంది...' : 'Connecting...'
                    : isTe ? 'ఆపండి' : 'Stop Session'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Language & Voice Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              {isTe ? 'అనువదించాల్సిన లక్ష్య భాష' : 'Target Output Language'}
            </label>
            <select
              value={targetLang}
              disabled={sessionState !== 'idle'}
              onChange={(e) => setTargetLang(e.target.value)}
              className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-300 bg-white disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
            >
              {TARGET_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              {isTe ? 'వాయిస్ శైలి' : 'Interpreter Voice Output'}
            </label>
            <select
              value={voiceName}
              disabled={sessionState !== 'idle'}
              onChange={(e) => setVoiceName(e.target.value)}
              className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-300 bg-white disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.value || 'mirror'} value={v.value}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3.5 bg-red-50 border border-red-200 rounded-2xl text-xs font-semibold text-red-800 flex items-start space-x-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Live Dual Transcripts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-2xs space-y-3 min-h-[260px] flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center space-x-1.5">
              <Mic className="w-3.5 h-3.5 text-teal-700" />
              <span>{isTe ? 'మీరు మాట్లాడినది (Input)' : 'Spoken Input Transcript'}</span>
            </span>
            {sessionState === 'live' && (
              <span className="text-[11px] font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-md">
                Listening
              </span>
            )}
          </div>
          <div className="flex-1 text-sm text-slate-800 leading-relaxed space-y-2 overflow-y-auto max-h-80">
            {inputTranscripts.length === 0 ? (
              <p className="text-xs text-slate-400">
                {isTe
                  ? 'మైక్రోఫోన్‌లో మాట్లాడటానికి పై బటన్‌ను క్లిక్ చేయండి.'
                  : 'Press "Start Live Interpreting" and speak naturally into your microphone.'}
              </p>
            ) : (
              inputTranscripts.map((line, i) => <p key={i}>{line}</p>)
            )}
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-teal-200/80 p-5 shadow-2xs space-y-3 min-h-[260px] flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-teal-800 flex items-center space-x-1.5">
              <Volume2 className="w-3.5 h-3.5 text-teal-700" />
              <span>{isTe ? 'అనువదించిన ఆడియో & టెక్స్ట్' : 'Translated Voice Transcript'}</span>
            </span>
            <span className="text-[11px] font-bold text-slate-500 uppercase">{targetLang}</span>
          </div>
          <div className="flex-1 text-sm text-slate-900 font-medium leading-relaxed space-y-2 overflow-y-auto max-h-80">
            {outputTranscripts.length === 0 ? (
              <p className="text-xs text-slate-400 font-normal">
                {isTe
                  ? 'అనువాద ఆడియో 24kHz లో ప్లే అవుతుంది మరియు టెక్స్ట్ ఇక్కడ కనిపిస్తుంది.'
                  : 'Translated 24kHz audio plays automatically and captions stream here.'}
              </p>
            ) : (
              outputTranscripts.map((line, i) => <p key={i}>{line}</p>)
            )}
          </div>
        </div>
      </div>

      {/* Transcript Save / Clear Controls */}
      {(inputTranscripts.length > 0 || outputTranscripts.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 p-4">
          <button
            type="button"
            onClick={() => {
              setInputTranscripts([]);
              setOutputTranscripts([]);
              setSavedCloudId(null);
            }}
            className="px-3.5 py-2 text-xs font-bold text-slate-600 hover:text-rose-700 hover:bg-rose-50 border border-slate-200 rounded-xl flex items-center space-x-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{isTe ? 'టెక్స్ట్ క్లియర్ చేయండి' : 'Clear Transcript'}</span>
          </button>

          {savedCloudId ? (
            <span className="text-xs font-bold text-emerald-700 flex items-center space-x-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>{isTe ? 'క్లౌడ్‌లో భద్రపరచబడింది!' : 'Saved to Firebase Cloud History'}</span>
            </span>
          ) : (
            <button
              type="button"
              disabled={savingCloud}
              onClick={handleSaveTranscript}
              className="px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5"
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>
                {savingCloud
                  ? 'Saving...'
                  : firebaseUser
                  ? isTe ? 'క్లౌడ్‌లో సేవ్ చేయండి' : 'Save Transcript to Cloud'
                  : isTe ? 'సేవ్ చేయడానికి సైన్ ఇన్ చేయండి' : 'Sign In to Save to Cloud'}
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
