import React, { useState, useEffect } from 'react';
import { Play, Pause, Square, Volume2, FastForward, Loader2, RotateCcw } from 'lucide-react';
import { speechService } from '../services/speech';
import { Language } from '../types';

interface AudioPlayerProps {
  textToSpeak: string;
  language: Language;
  defaultSpeed?: number;
  className?: string;
  preferredEngine?: 'browser' | 'gemini_tts';
}

export const AudioPlayer: React.FC<AudioPlayerProps> = ({
  textToSpeak,
  language,
  defaultSpeed = 1.0,
  className = '',
  preferredEngine = 'browser',
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [speed, setSpeed] = useState<number>(defaultSpeed);
  const [activeEngine, setActiveEngine] = useState<'browser' | 'gemini_tts'>(preferredEngine);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

  const speeds = [0.75, 1.0, 1.25];
  const isTe = language === 'te';

  useEffect(() => {
    return () => {
      speechService.stopSpeaking();
    };
  }, []);

  const stopAllAudio = () => {
    speechService.stopSpeaking();
    setIsLoadingAudio(false);
    setIsPlaying(false);
  };

  const startPlayback = (engine: 'browser' | 'gemini_tts', currentSpeed: number) => {
    setSpeechNotice(null);
    void speechService.speak({
      text: textToSpeak,
      language,
      speed: currentSpeed,
      preference: engine === 'gemini_tts' ? 'gemini_tts' : 'browser_native',
      onLoading: () => {
        setIsLoadingAudio(true);
      },
      onStart: (provider) => {
        setIsLoadingAudio(false);
        setIsPlaying(true);
        setActiveEngine(provider === 'gemini' ? 'gemini_tts' : 'browser');
      },
      onEnd: () => {
        setIsLoadingAudio(false);
        setIsPlaying(false);
      },
      onError: (err) => {
        setIsLoadingAudio(false);
        setIsPlaying(false);
        setSpeechNotice(err.message);
      },
    });
  };

  const handlePlayToggle = () => {
    if (isPlaying || isLoadingAudio) {
      stopAllAudio();
    } else {
      startPlayback(activeEngine, speed);
    }
  };

  const handleStop = () => {
    stopAllAudio();
  };

  const handleSpeedCycle = () => {
    const nextIdx = (speeds.indexOf(speed) + 1) % speeds.length;
    const newSpeed = speeds[nextIdx];
    setSpeed(newSpeed);

    if (isPlaying) {
      speechService.setPlaybackSpeed(newSpeed);
    }
  };

  const toggleEngine = () => {
    const nextEngine = activeEngine === 'browser' ? 'gemini_tts' : 'browser';
    setActiveEngine(nextEngine);
    setSpeechNotice(null);
    if (isPlaying || isLoadingAudio) {
      stopAllAudio();
    }
  };

  return (
    <div className={`inline-flex flex-col items-end gap-1 ${className}`}>
      <div className="inline-flex flex-wrap items-center gap-1.5 bg-slate-100/90 border border-slate-200/80 rounded-xl px-2.5 py-1.5 shadow-xs">
        <button
          type="button"
          onClick={handlePlayToggle}
          aria-label={isPlaying ? 'Stop spoken answer' : 'Listen to answer'}
          className={`flex items-center space-x-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all shadow-xs ${
            isLoadingAudio
              ? 'bg-slate-300 text-slate-700 cursor-wait'
              : isPlaying
              ? 'bg-indigo-600 hover:bg-indigo-700 text-white animate-pulse'
              : 'bg-teal-700 hover:bg-teal-800 text-white'
          }`}
        >
          {isLoadingAudio ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : isPlaying ? (
            <Pause className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current" />
          )}
          <span>
            {isLoadingAudio
              ? isTe ? 'సిద్ధమవుతోంది...' : 'Synthesizing...'
              : isPlaying
              ? isTe ? 'పాజ్' : 'Pause'
              : isTe ? 'వినండి' : 'Read Aloud'}
          </span>
        </button>

        {isPlaying && (
          <button
            type="button"
            onClick={handleStop}
            aria-label="Stop audio"
            className="p-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/60"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>
        )}

        {/* Speed Selector */}
        <button
          type="button"
          onClick={handleSpeedCycle}
          title="Playback speed"
          className="px-2 py-1 text-[11px] font-bold text-slate-600 hover:text-teal-900 bg-white border border-slate-200 rounded-md transition-colors flex items-center space-x-0.5"
        >
          <FastForward className="w-2.5 h-2.5 text-slate-400" />
          <span>{speed}x</span>
        </button>

        {/* Engine Switcher */}
        <button
          type="button"
          onClick={toggleEngine}
          title={`Switch between Browser WebSpeech and Gemini TTS. Current: ${activeEngine === 'gemini_tts' ? 'Gemini TTS' : 'WebSpeech'}`}
          className={`px-2 py-0.5 text-[10px] font-bold rounded-md border flex items-center space-x-1 transition-all ${
            activeEngine === 'gemini_tts'
              ? 'bg-teal-50 border-teal-300 text-teal-800'
              : 'bg-slate-50 border-slate-200 text-slate-600'
          }`}
        >
          <Volume2 className="w-2.5 h-2.5 text-teal-700" />
          <span>{activeEngine === 'gemini_tts' ? 'Gemini TTS' : 'WebSpeech'}</span>
        </button>
      </div>

      {speechNotice && (
        <div className="inline-flex items-center gap-2 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1 max-w-xs text-right">
          <span>{speechNotice}</span>
          <button
            type="button"
            onClick={() => startPlayback(activeEngine, speed)}
            className="inline-flex items-center gap-0.5 font-semibold text-teal-800 hover:text-teal-950 shrink-0 underline"
          >
            <RotateCcw className="w-2.5 h-2.5" />
            <span>{isTe ? 'మళ్లీ' : 'Retry'}</span>
          </button>
        </div>
      )}
    </div>
  );
};
