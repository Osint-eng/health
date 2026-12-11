import React, { useState } from 'react';
import { Mic, Heart, ShieldCheck, FileText } from 'lucide-react';
import { Language } from '../types';
import { TRANSLATIONS } from '../locales/translations';

interface WelcomePageProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  onOpenSignUp: () => void;
  onOpenLogIn: () => void;
  onContinueAsGuest: () => void;
}

const WELCOME_BG_URL =
  'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=1920&q=80';

export const WelcomePage: React.FC<WelcomePageProps> = ({
  language,
  onLanguageChange,
  onOpenSignUp,
  onOpenLogIn,
  onContinueAsGuest,
}) => {
  const [imageFailed, setImageFailed] = useState(false);
  const t = TRANSLATIONS[language];
  const isTe = language === 'te';

  const features = [
    {
      icon: Mic,
      title: t.welcomeFeature1Title,
      description: t.welcomeFeature1Desc,
    },
    {
      icon: ShieldCheck,
      title: t.welcomeFeature2Title,
      description: t.welcomeFeature2Desc,
    },
    {
      icon: FileText,
      title: t.welcomeFeature3Title,
      description: t.welcomeFeature3Desc,
    },
  ];

  return (
    <div
      lang={language}
      className="relative min-h-screen w-full overflow-x-hidden flex flex-col justify-between bg-[#072625] text-white animate-fade-in motion-reduce:animate-none"
    >
      {/* Full-bleed background photo with dark teal gradient fallback & scrim */}
      <div className="absolute inset-0 bg-gradient-to-br from-[#0c3a37] via-[#082827] to-[#041615]" aria-hidden="true">
        {!imageFailed && (
          <img
            src={WELCOME_BG_URL}
            alt={t.welcomeBgAlt}
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="w-full h-full object-cover object-center"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#06201f]/60 via-[#082b29]/65 to-[#041514]/88" />
      </div>

      {/* Top Bar: Brand Logo (left) & Frosted Language Switcher (right) */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="relative w-10 h-10 rounded-full bg-teal-700 border border-white/25 flex items-center justify-center text-white shadow-md shrink-0"
            aria-hidden="true"
          >
            <Mic className="w-4 h-4 text-white -translate-x-0.5" />
            <Heart className="w-2.5 h-2.5 text-teal-100 fill-teal-100 absolute bottom-2 right-2" />
          </div>
          <span className="text-lg sm:text-xl font-extrabold tracking-tight text-white whitespace-nowrap truncate">
            {t.welcomeBrandName}
          </span>
        </div>

        {/* Frosted-glass pill language switcher */}
        <div
          role="group"
          aria-label={t.welcomeLangSwitcherAria}
          className="inline-flex items-center p-1 rounded-full bg-white/15 backdrop-blur-md border border-white/25 shrink-0"
        >
          <button
            type="button"
            onClick={() => onLanguageChange('en')}
            aria-label={t.welcomeLangEnAria}
            aria-pressed={language === 'en'}
            className={`min-h-[44px] sm:min-h-[36px] px-3.5 rounded-full text-xs sm:text-sm transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-teal-900 ${
              language === 'en'
                ? 'bg-white text-[#132a29] font-bold shadow-xs'
                : 'text-white/95 hover:text-white font-semibold'
            }`}
          >
            {t.welcomeLangEnLabel}
          </button>
          <button
            type="button"
            onClick={() => onLanguageChange('te')}
            aria-label={t.welcomeLangTeAria}
            aria-pressed={language === 'te'}
            className={`font-telugu min-h-[44px] sm:min-h-[36px] px-3.5 rounded-full text-xs sm:text-sm transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-teal-900 ${
              language === 'te'
                ? 'bg-white text-[#132a29] font-bold shadow-xs'
                : 'text-white/95 hover:text-white font-semibold'
            }`}
          >
            {t.welcomeLangTeLabel}
          </button>
        </div>
      </header>

      {/* Main Content Split: Left Hero Actions + Right Frosted Features Card */}
      <main className="relative z-10 flex-1 flex items-center w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Side: Vertically centered in lower-middle area */}
          <section className="lg:col-span-7 flex flex-col justify-center lg:pt-8">
            <h1
              className={`font-extrabold text-white tracking-tight text-balance max-w-xl ${
                isTe
                  ? 'font-telugu text-3xl sm:text-4xl lg:text-5xl leading-[1.3]'
                  : 'text-3xl sm:text-5xl lg:text-[3.25rem] leading-[1.15]'
              }`}
            >
              {t.welcomeHeadline}
            </h1>

            <p
              className={`mt-4 text-white/90 max-w-xl leading-relaxed ${
                isTe ? 'font-telugu text-base sm:text-lg' : 'text-base sm:text-lg'
              }`}
            >
              {t.welcomeSubtitle}
            </p>

            {/* Primary Action Buttons */}
            <div className="mt-7 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
              <button
                type="button"
                onClick={onOpenSignUp}
                aria-label={t.welcomeSignUpAria}
                className={`w-full sm:w-auto min-h-[48px] px-7 py-3 rounded-xl bg-white hover:bg-teal-50 text-[#132a29] font-bold text-base shadow-lg transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-teal-900 ${
                  isTe ? 'font-telugu' : ''
                }`}
              >
                {t.welcomeSignUp}
              </button>

              <button
                type="button"
                onClick={onOpenLogIn}
                aria-label={t.welcomeLogInAria}
                className={`w-full sm:w-auto min-h-[48px] px-7 py-3 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/80 backdrop-blur-sm font-bold text-base transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-teal-900 ${
                  isTe ? 'font-telugu' : ''
                }`}
              >
                {t.welcomeLogIn}
              </button>
            </div>

            {/* Guest Entry Link */}
            <div className="mt-3">
              <button
                type="button"
                onClick={onContinueAsGuest}
                aria-label={t.welcomeGuestAria}
                className={`inline-flex items-center min-h-[44px] px-2 -ml-2 text-sm font-semibold text-white/95 hover:text-white underline underline-offset-4 decoration-white/70 hover:decoration-white transition-colors rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                  isTe ? 'font-telugu' : ''
                }`}
              >
                {t.welcomeContinueAsGuest}
              </button>
            </div>
          </section>

          {/* Right Side: Single Frosted-Glass Feature Card */}
          <section
            aria-label={t.welcomeFeaturesAria}
            className="lg:col-span-5"
          >
            <div className="rounded-3xl bg-white/[0.12] backdrop-blur-md border border-white/25 p-5 sm:p-6 shadow-2xl space-y-5">
              {features.map((feature) => {
                const Icon = feature.icon;
                return (
                  <div key={feature.title} className="flex items-start gap-4">
                    <div
                      className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0 text-white"
                      aria-hidden="true"
                    >
                      <Icon className="w-5 h-5 text-white" />
                    </div>
                    <div className="min-w-0">
                      <h2
                        className={`text-base font-bold text-white leading-snug ${
                          isTe ? 'font-telugu' : ''
                        }`}
                      >
                        {feature.title}
                      </h2>
                      <p
                        className={`text-sm text-white/85 mt-0.5 leading-relaxed ${
                          isTe ? 'font-telugu' : ''
                        }`}
                      >
                        {feature.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </main>

      {/* Bottom Center Footer */}
      <footer className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 pb-5 pt-2 text-center">
        <p className={`text-xs sm:text-sm text-white/90 leading-relaxed ${isTe ? 'font-telugu' : ''}`}>
          {t.welcomeFooterPrefix}
          <a
            href="tel:108"
            aria-label={t.welcomeCall108Aria}
            className="inline-flex items-center min-h-[44px] sm:min-h-0 px-1 font-bold text-white underline underline-offset-2 decoration-white/80 hover:decoration-white rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            108
          </a>
          {t.welcomeFooterOr}
          <a
            href="tel:112"
            aria-label={t.welcomeCall112Aria}
            className="inline-flex items-center min-h-[44px] sm:min-h-0 px-1 font-bold text-white underline underline-offset-2 decoration-white/80 hover:decoration-white rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            112
          </a>
          {t.welcomeFooterSuffix}
        </p>
      </footer>
    </div>
  );
};
