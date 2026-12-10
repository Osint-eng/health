import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ClipboardCheck,
  PhoneCall,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  X,
} from 'lucide-react';
import { Language, UserProfile } from '../types';
import { AgeGroupId, TRIAGE_DOMAINS, TriageDomainId } from '../data/symptomTriageGuide';
import { LanguageSelector } from './LanguageSelector';
import { NavTab } from './Navigation';

interface QuickEmergencyFlag {
  id: string;
  helpline: '108_112' | '14416';
  en: string;
  te: string;
}

const QUICK_EMERGENCY_FLAGS: QuickEmergencyFlag[] = [
  {
    id: 'breathing_chest',
    helpline: '108_112',
    en: 'Chest pain or severe breathing trouble',
    te: 'ఛాతీ నొప్పి లేదా తీవ్రమైన శ్వాస సమస్య',
  },
  {
    id: 'unconscious_seizure',
    helpline: '108_112',
    en: 'Unconscious, fits/seizures, or fainting',
    te: 'స్పృహ తప్పడం లేదా మూర్ఛ రావడం',
  },
  {
    id: 'bleeding_pregnancy',
    helpline: '108_112',
    en: 'Heavy bleeding or pregnancy danger signs',
    te: 'తీవ్ర రక్తస్రావం లేదా గర్భిణి ప్రమాద సంకేతాలు',
  },
  {
    id: 'mental_crisis',
    helpline: '14416',
    en: 'Self-harm thoughts or acute mental crisis',
    te: 'ఆత్మహత్య ఆలోచనలు లేదా తీవ్ర మానసిక సంక్షోభం',
  },
];

interface AppHeaderProps {
  language: Language;
  activeTab?: NavTab;
  onLanguageChange: (lang: Language) => void;
  onOpenUrgent: () => void;
  onOpenTriage: (options?: { domain?: TriageDomainId; ageGroup?: AgeGroupId }) => void;
  onOpenAuth: () => void;
  currentUser: UserProfile;
  onResetDemoData?: () => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  language,
  activeTab,
  onLanguageChange,
  onOpenUrgent,
  onOpenTriage,
  onOpenAuth,
  currentUser,
  onResetDemoData,
}) => {
  const isTe = language === 'te';
  const [quickTriageOpen, setQuickTriageOpen] = useState(false);
  const [selectedFlags, setSelectedFlags] = useState<string[]>([]);
  const popoverContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!quickTriageOpen) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (
        popoverContainerRef.current &&
        !popoverContainerRef.current.contains(event.target as Node)
      ) {
        setQuickTriageOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setQuickTriageOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [quickTriageOpen]);

  const toggleQuickFlag = (id: string) => {
    setSelectedFlags((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const hasEmergencyFlag = selectedFlags.length > 0;
  const hasMentalCrisisFlag = selectedFlags.includes('mental_crisis');
  const domainShortcuts = TRIAGE_DOMAINS.filter((d) => d.id !== 'out_of_domain_check');

  return (
    <header className="bg-white/85 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-30 px-2.5 sm:px-4 py-2.5">
      <div className="max-w-6xl mx-auto flex items-center justify-between gap-2 sm:gap-3">
        {/* Brand */}
        <div className="flex items-center space-x-2 sm:space-x-2.5 min-w-0 overflow-hidden">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-teal-800 to-teal-600 flex items-center justify-center text-white shadow-xs shrink-0">
            <Sparkles className="w-4 h-4 text-teal-200" />
          </div>
          <div className="flex items-center space-x-2 min-w-0">
            <span className="font-extrabold text-slate-900 tracking-tight text-sm sm:text-base lg:text-lg whitespace-nowrap truncate">
              Arogya Voice
            </span>
            <span className="hidden 2xl:inline-block text-[10px] font-bold text-teal-800 bg-teal-50 border border-teal-200/70 px-2 py-0.5 rounded-xl whitespace-nowrap shrink-0">
              {isTe ? 'అధికారిక ఆధారాలు' : 'Verified Guidelines'}
            </span>
          </div>
        </div>

        {/* Header Right: Language, Floating Quick-Triage, Emergency, Reset & Persona */}
        <div className="flex items-center space-x-1.5 sm:space-x-2 shrink-0">
          <LanguageSelector
            currentLanguage={language}
            onLanguageChange={onLanguageChange}
          />

          {/* Floating Quick-Triage Access Button + Popover */}
          <div className="relative" ref={popoverContainerRef}>
            <button
              type="button"
              onClick={() => setQuickTriageOpen((prev) => !prev)}
              aria-expanded={quickTriageOpen}
              aria-haspopup="dialog"
              aria-label={
                isTe
                  ? 'త్వరిత అత్యవసర మరియు లక్షణాల పరిశీలన'
                  : 'Quick emergency and symptom triage check'
              }
              className={`inline-flex items-center space-x-1.5 px-2 sm:px-3 py-1.5 rounded-2xl text-xs font-extrabold transition-all shadow-md hover:-translate-y-0.5 active:translate-y-0 border whitespace-nowrap ${
                activeTab === 'triage' || quickTriageOpen
                  ? 'bg-teal-900 text-white border-teal-700 shadow-teal-950/25 ring-2 ring-teal-500/30'
                  : 'bg-gradient-to-r from-teal-700 to-teal-800 hover:from-teal-800 hover:to-teal-900 text-white border-teal-600/40 shadow-teal-900/20'
              }`}
            >
              <span className="w-5 h-5 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                <Stethoscope className="w-3.5 h-3.5 text-amber-200" />
              </span>
              <span className="hidden lg:inline">
                {isTe ? 'త్వరిత ట్రయాజ్' : 'Quick Triage'}
              </span>
              <span className="lg:hidden">
                {isTe ? 'ట్రయాజ్' : 'Triage'}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-teal-200 transition-transform shrink-0 ${
                  quickTriageOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {quickTriageOpen && (
              <div
                role="dialog"
                aria-label={isTe ? 'త్వరిత ట్రయాజ్ మెను' : 'Quick Triage Panel'}
                className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-14 sm:top-full sm:mt-2.5 sm:w-[400px] bg-white rounded-2xl border border-slate-200 shadow-2xl shadow-slate-900/15 z-50 overflow-hidden"
              >
                {/* Popover Header */}
                <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-teal-900 to-teal-800 text-white">
                  <div className="flex items-center space-x-2">
                    <ClipboardCheck className="w-4 h-4 text-teal-200 shrink-0" />
                    <div>
                      <div className="text-xs font-extrabold tracking-tight">
                        {isTe
                          ? 'త్వరిత అత్యవసర & లక్షణాల పరిశీలన'
                          : 'Fast Emergency & Symptom Check'}
                      </div>
                      <div className="text-[10px] text-teal-200 font-medium">
                        {isTe
                          ? 'నిర్ధారణ కాదు • అధికారిక రెడ్-ఫ్లాగ్ మార్గదర్శకం'
                          : 'No diagnosis • Official red-flag screening'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setQuickTriageOpen(false)}
                    aria-label={isTe ? 'మూసివేయండి' : 'Close quick triage'}
                    className="p-1 rounded-lg text-teal-200 hover:text-white hover:bg-white/10 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-3.5 space-y-3.5 max-h-[78vh] overflow-y-auto">
                  {/* Immediate Emergency Helplines */}
                  <div className="rounded-xl bg-red-50/90 border border-red-200 p-2.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center space-x-1.5 text-[11px] font-extrabold text-red-900">
                        <ShieldAlert className="w-3.5 h-3.5 text-red-600 shrink-0" />
                        <span>
                          {isTe ? 'తక్షణ అత్యవసర సహాయం' : 'Immediate Emergency Dispatch'}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setQuickTriageOpen(false);
                          onOpenUrgent();
                        }}
                        className="text-[11px] font-bold text-red-700 hover:text-red-900 underline underline-offset-2"
                      >
                        {isTe ? 'పూర్తి పేజీ →' : 'Full Dispatch →'}
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <a
                        href="tel:108"
                        className="flex items-center justify-center space-x-1 py-1.5 px-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-extrabold shadow-xs transition-colors"
                      >
                        <PhoneCall className="w-3 h-3 shrink-0" />
                        <span>108</span>
                      </a>
                      <a
                        href="tel:112"
                        className="flex items-center justify-center space-x-1 py-1.5 px-2 rounded-lg bg-white hover:bg-red-100 text-red-800 border border-red-300 text-[11px] font-extrabold transition-colors"
                      >
                        <PhoneCall className="w-3 h-3 shrink-0" />
                        <span>112</span>
                      </a>
                      <a
                        href="tel:14416"
                        className="flex items-center justify-center space-x-1 py-1.5 px-2 rounded-lg bg-white hover:bg-red-100 text-red-800 border border-red-300 text-[11px] font-extrabold transition-colors"
                      >
                        <PhoneCall className="w-3 h-3 shrink-0" />
                        <span>14416</span>
                      </a>
                    </div>
                  </div>

                  {/* 10-Second Red-Flag Self-Check */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                        {isTe ? 'ప్రమాద సంకేతాలను తనిఖీ చేయండి' : 'Quick Red-Flag Check'}
                      </span>
                      {hasEmergencyFlag && (
                        <button
                          type="button"
                          onClick={() => setSelectedFlags([])}
                          className="text-[10px] font-bold text-slate-500 hover:text-slate-800"
                        >
                          {isTe ? 'క్లియర్' : 'Clear'}
                        </button>
                      )}
                    </div>
                    <div className="space-y-1">
                      {QUICK_EMERGENCY_FLAGS.map((flag) => {
                        const checked = selectedFlags.includes(flag.id);
                        return (
                          <button
                            key={flag.id}
                            type="button"
                            onClick={() => toggleQuickFlag(flag.id)}
                            className={`w-full flex items-center space-x-2.5 text-left px-2.5 py-2 rounded-xl border text-xs transition-colors ${
                              checked
                                ? 'bg-red-50 border-red-300 text-red-900 font-bold'
                                : 'bg-slate-50/70 hover:bg-slate-100 border-slate-200/80 text-slate-700 font-medium'
                            }`}
                          >
                            <span
                              className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 text-[10px] font-black ${
                                checked
                                  ? 'bg-red-600 border-red-600 text-white'
                                  : 'bg-white border-slate-300 text-transparent'
                              }`}
                            >
                              ✓
                            </span>
                            <span className="leading-snug">{isTe ? flag.te : flag.en}</span>
                          </button>
                        );
                      })}
                    </div>

                    {hasEmergencyFlag && (
                      <div className="rounded-xl bg-red-600 text-white p-3 space-y-2 shadow-sm">
                        <div className="flex items-start space-x-2">
                          <AlertTriangle className="w-4 h-4 text-amber-200 shrink-0 mt-0.5" />
                          <div className="text-xs font-bold leading-snug">
                            {hasMentalCrisisFlag
                              ? isTe
                                ? 'తక్షణ మానసిక ఆరోగ్య సంక్షోభ సహాయం అవసరం — ఇప్పుడే 14416 (Tele-MANAS) లేదా 112 కు కాల్ చేయండి.'
                                : 'Urgent mental health crisis detected — call Tele-MANAS 14416 or 112 immediately.'
                              : isTe
                              ? 'ప్రమాద సంకేతం గుర్తించబడింది — వెంటనే 108 లేదా 112 కు కాల్ చేయండి లేదా సమీప ఆసుపత్రికి వెళ్ళండి.'
                              : 'Emergency red flag selected — call 108 / 112 immediately or go to the nearest emergency hospital.'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setQuickTriageOpen(false);
                            onOpenUrgent();
                          }}
                          className="w-full py-1.5 px-3 rounded-lg bg-white text-red-700 hover:bg-red-50 font-extrabold text-xs flex items-center justify-center space-x-1.5 transition-colors"
                        >
                          <span>
                            {isTe ? 'అత్యవసర సహాయ స్క్రీన్ తెరవండి' : 'Open Urgent Help Dispatch'}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Fast Symptom Domain Shortcuts */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 block">
                      {isTe ? 'లక్షణాల వారీగా తక్షణ ట్రయాజ్' : 'Jump to Symptom Check'}
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {domainShortcuts.map((domain) => (
                        <button
                          key={domain.id}
                          type="button"
                          onClick={() => {
                            setQuickTriageOpen(false);
                            onOpenTriage({ domain: domain.id });
                          }}
                          className="text-left px-2.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-teal-50/70 hover:border-teal-300 transition-colors group"
                        >
                          <div className="text-[11px] font-bold text-slate-800 group-hover:text-teal-900 leading-tight line-clamp-1">
                            {isTe ? domain.title.te : domain.title.en}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate mt-0.5">
                            {domain.sourceLabel}
                          </div>
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          setQuickTriageOpen(false);
                          onOpenTriage({ domain: 'fever_general', ageGroup: 'infant_under_3m' });
                        }}
                        className="text-left px-2.5 py-2 rounded-xl border border-amber-200 bg-amber-50/70 hover:bg-amber-100/70 transition-colors"
                      >
                        <div className="text-[11px] font-bold text-amber-950 leading-tight line-clamp-1">
                          {isTe ? 'శిశువు (< 3 నెలలు)' : 'Infant (< 3 Months)'}
                        </div>
                        <div className="text-[10px] text-amber-800 truncate mt-0.5">
                          {isTe ? 'తక్షణ వైద్య నియమం' : 'Immediate eval rule'}
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Full Symptom Triage CTA */}
                  <button
                    type="button"
                    onClick={() => {
                      setQuickTriageOpen(false);
                      onOpenTriage();
                    }}
                    className="w-full py-2.5 px-3.5 rounded-xl bg-teal-800 hover:bg-teal-900 text-white text-xs font-extrabold flex items-center justify-center space-x-2 shadow-sm transition-colors"
                  >
                    <Activity className="w-3.5 h-3.5 text-teal-200" />
                    <span>
                      {isTe
                        ? 'పూర్తి సింప్టమ్ ట్రయాజ్ గైడ్ తెరవండి'
                        : 'Open Full Symptom Triage Guide'}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-teal-200" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenUrgent}
            title="Immediate emergency helpline dispatch"
            className="hidden xl:inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold transition-colors shadow-2xs whitespace-nowrap shrink-0"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-red-600 shrink-0" />
            <span>108 / 112</span>
          </button>

          {/* Quick Demo Reset Button */}
          {onResetDemoData && (
            <button
              type="button"
              onClick={onResetDemoData}
              title="Reset all data to clean verified demo baseline"
              className="hidden 2xl:inline-flex items-center space-x-1 px-2 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3 text-slate-500 shrink-0" />
              <span>Reset Demo</span>
            </button>
          )}

          {/* Active User Persona */}
          <button
            type="button"
            onClick={onOpenAuth}
            title="Click to switch persona (Auditor / ASHA / Patient / Guest)"
            className="inline-flex items-center space-x-2 px-2 py-1.5 rounded-xl border border-slate-200 hover:border-teal-300 hover:bg-teal-50/50 bg-white text-xs font-semibold transition-all shadow-2xs group shrink-0"
          >
            <div className={`w-5 h-5 rounded-md ${currentUser.avatar_color} text-white flex items-center justify-center text-[10px] font-extrabold shrink-0`}>
              {currentUser.name.charAt(0)}
            </div>
            <div className="text-left hidden xl:block truncate max-w-[120px]">
              <div className="text-[11px] font-bold text-slate-900 group-hover:text-teal-900 truncate leading-tight">
                {currentUser.name}
              </div>
              <div className="text-[9px] font-semibold text-slate-400 truncate">
                {currentUser.badge}
              </div>
            </div>
          </button>
        </div>
      </div>
    </header>
  );
};
