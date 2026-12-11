import React from 'react';
import { Sparkles, ShieldAlert, UserCheck, RotateCcw } from 'lucide-react';
import { Language, UserProfile } from '../types';
import { LanguageSelector } from './LanguageSelector';

interface AppHeaderProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  onOpenUrgent: () => void;
  onOpenAuth: () => void;
  currentUser: UserProfile;
  onResetDemoData?: () => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  language,
  onLanguageChange,
  onOpenUrgent,
  onOpenAuth,
  currentUser,
  onResetDemoData,
}) => {
  const isTe = language === 'te';

  return (
    <header className="bg-white/80 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-20 px-4 py-2.5">
      <div className="max-w-6xl mx-auto flex items-center justify-between">
        {/* Brand */}
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-teal-800 to-teal-600 flex items-center justify-center text-white shadow-xs">
            <Sparkles className="w-4 h-4 text-teal-200" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="font-extrabold text-slate-900 tracking-tight text-base sm:text-lg">
                Arogya Voice
              </span>
              <span className="hidden md:inline-block text-[10px] font-bold text-teal-800 bg-teal-50 border border-teal-200/70 px-2 py-0.5 rounded-full">
                {isTe ? 'అధికారిక ఆధారాలు' : 'Verified Guidelines'}
              </span>
            </div>
          </div>
        </div>

        {/* Header Right: Language, Emergency, Persona & Reset */}
        <div className="flex items-center space-x-1.5 sm:space-x-2 md:space-x-3">
          <LanguageSelector
            currentLanguage={language}
            onLanguageChange={onLanguageChange}
          />

          <button
            type="button"
            onClick={onOpenUrgent}
            title={isTe ? 'తక్షణ అత్యవసర హెల్ప్‌లైన్లు (108 / 112)' : 'Immediate emergency helpline dispatch (108 / 112)'}
            aria-label={isTe ? 'అత్యవసర హెల్ప్‌లైన్లు 108 మరియు 112 తెరవండి' : 'Open urgent emergency helplines 108 and 112'}
            className="inline-flex items-center space-x-1 px-2.5 min-h-[40px] sm:min-h-[36px] rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold transition-colors shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-1 shrink-0"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-red-600 shrink-0" aria-hidden="true" />
            <span>108<span className="hidden sm:inline"> / 112</span></span>
          </button>

          {/* Quick Demo Reset Button for Judges */}
          {onResetDemoData && (
            <button
              type="button"
              onClick={onResetDemoData}
              title="Reset all data to clean verified demo baseline"
              className="hidden lg:inline-flex items-center space-x-1 px-2.5 min-h-[36px] rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1"
            >
              <RotateCcw className="w-3 h-3 text-slate-600" aria-hidden="true" />
              <span>Reset Demo</span>
            </button>
          )}

          {/* Active User Persona Pill */}
          <button
            type="button"
            onClick={onOpenAuth}
            title="Click to switch persona (Auditor / ASHA / Patient / Guest)"
            aria-label={
              isTe
                ? `వినియోగదారు ప్రొఫైల్ మార్చండి: ${currentUser.name}`
                : `Switch user persona: ${currentUser.name}`
            }
            className="inline-flex items-center space-x-2 px-2.5 min-h-[40px] sm:min-h-[36px] rounded-xl border border-slate-200 hover:border-teal-300 hover:bg-teal-50/50 bg-white text-xs font-semibold transition-all shadow-2xs group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1 shrink-0"
          >
            <div className={`w-6 h-6 sm:w-5 sm:h-5 rounded-md ${currentUser.avatar_color} text-white flex items-center justify-center text-[11px] font-extrabold shrink-0`}>
              {currentUser.name.charAt(0)}
            </div>
            <div className="text-left hidden sm:block truncate max-w-[130px]">
              <div className="text-xs font-bold text-slate-900 group-hover:text-teal-900 truncate leading-tight">
                {currentUser.name}
              </div>
              <div className="text-[11px] font-semibold text-slate-600 truncate leading-tight">
                {currentUser.badge}
              </div>
            </div>
          </button>
        </div>
      </div>
    </header>
  );
};
