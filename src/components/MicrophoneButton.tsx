import React from 'react';
import { Mic, Square, Loader2 } from 'lucide-react';
import { Language } from '../types';

interface MicrophoneButtonProps {
  isRecording: boolean;
  isLoading?: boolean;
  recordingDuration?: number; // in seconds
  onClick: () => void;
  label?: string;
  size?: 'normal' | 'large';
  language?: Language;
  className?: string;
}

export const MicrophoneButton: React.FC<MicrophoneButtonProps> = ({
  isRecording,
  isLoading = false,
  recordingDuration = 0,
  onClick,
  label,
  size = 'large',
  language = 'en',
  className = '',
}) => {
  const isTe = language === 'te';

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const isLarge = size === 'large';

  const buttonAriaLabel = isLoading
    ? isTe
      ? 'వాయిస్ ప్రశ్నను ప్రాసెస్ చేస్తోంది'
      : 'Processing voice question'
    : isRecording
    ? isTe
      ? 'వాయిస్ రికార్డింగ్ ఆపండి'
      : 'Stop recording voice question'
    : isTe
    ? 'వాయిస్ ప్రశ్న రికార్డింగ్ ప్రారంభించండి'
    : 'Start speaking voice question';

  return (
    <div className={`flex flex-col items-center justify-center select-none ${className}`}>
      {/* Screen-reader announcement for state changes without timer tick chatter */}
      <span className="sr-only" aria-live="polite">
        {isLoading
          ? isTe
            ? 'వాయిస్ ప్రశ్నను ప్రాసెస్ చేస్తోంది.'
            : 'Processing voice question.'
          : isRecording
          ? isTe
            ? 'రికార్డింగ్ ప్రారంభమైంది. ఆపడానికి బటన్ నొక్కండి.'
            : 'Recording started. Press button to stop.'
          : ''}
      </span>

      <div className="relative flex items-center justify-center">
        {/* Pulsing halo when recording */}
        {isRecording && (
          <span
            aria-hidden="true"
            className="absolute inline-flex h-full w-full rounded-full bg-teal-500 opacity-35 animate-ping motion-reduce:animate-none"
          />
        )}

        <button
          type="button"
          onClick={onClick}
          disabled={isLoading}
          aria-pressed={isRecording}
          aria-label={buttonAriaLabel}
          className={`relative z-10 flex items-center justify-center rounded-full font-semibold transition-all transform active:scale-95 shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-500/40 ${
            isRecording
              ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-rose-300'
              : 'bg-teal-700 hover:bg-teal-800 text-white shadow-teal-700/20'
          } ${isLarge ? 'w-16 h-16 md:w-20 md:h-20' : 'w-12 h-12'}`}
        >
          {isLoading ? (
            <Loader2 className={`${isLarge ? 'w-8 h-8' : 'w-6 h-6'} animate-spin`} aria-hidden="true" />
          ) : isRecording ? (
            <Square className={`${isLarge ? 'w-7 h-7' : 'w-5 h-5'} fill-current`} aria-hidden="true" />
          ) : (
            <Mic className={`${isLarge ? 'w-8 h-8' : 'w-6 h-6'}`} aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Recording Timer / State Label */}
      {isRecording && (
        <div
          aria-hidden="true"
          className="mt-2.5 flex items-center space-x-2 bg-rose-50 border border-rose-200 px-3 py-1 rounded-full text-xs font-semibold text-rose-800"
        >
          <span className="w-2 h-2 rounded-full bg-rose-600 animate-ping motion-reduce:animate-none mr-1" />
          <span>{formatTimer(recordingDuration)}</span>
          <span className="text-slate-500">|</span>
          <span>{isTe ? 'ఆపడానికి నొక్కండి' : 'Tap to stop'}</span>
        </div>
      )}

      {!isRecording && label && (
        <span className="mt-2 text-xs font-semibold text-slate-700 text-center">{label}</span>
      )}
    </div>
  );
};
