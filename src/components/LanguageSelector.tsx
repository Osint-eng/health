import React from 'react';
import { Language } from '../types';
import { Globe } from 'lucide-react';

interface LanguageSelectorProps {
  currentLanguage: Language;
  onLanguageChange: (lang: Language) => void;
  className?: string;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  currentLanguage,
  onLanguageChange,
  className = '',
}) => {
  return (
    <div
      className={`inline-flex items-center rounded-xl bg-teal-900/10 p-0.5 sm:p-1 border border-teal-800/15 shrink-0 ${className}`}
    >
      <Globe className="hidden xl:inline-block w-3.5 h-3.5 ml-1.5 mr-1 text-teal-800 shrink-0" />
      <button
        type="button"
        onClick={() => onLanguageChange('en')}
        className={`px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
          currentLanguage === 'en'
            ? 'bg-teal-700 text-white shadow-sm'
            : 'text-teal-950 hover:bg-teal-800/10'
        }`}
      >
        <span className="sm:hidden">EN</span>
        <span className="hidden sm:inline">English</span>
      </button>
      <button
        type="button"
        onClick={() => onLanguageChange('te')}
        className={`px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-lg transition-all whitespace-nowrap font-telugu ${
          currentLanguage === 'te'
            ? 'bg-teal-700 text-white shadow-sm'
            : 'text-teal-950 hover:bg-teal-800/10'
        }`}
      >
        తెలుగు
      </button>
    </div>
  );
};
