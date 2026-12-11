import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, PhoneCall, X, ShieldAlert, HeartPulse } from 'lucide-react';
import { EMERGENCY_CONTACTS } from '../data/reviewedKnowledge';
import { Language } from '../types';

interface EmergencyHelpBannerProps {
  language: Language;
  onNavigateUrgentPage?: () => void;
}

export const EmergencyHelpBanner: React.FC<EmergencyHelpBannerProps> = ({
  language,
  onNavigateUrgentPage,
}) => {
  const [showModal, setShowModal] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const isTe = language === 'te';

  const closeModal = () => {
    setShowModal(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  useEffect(() => {
    if (!showModal) return;
    closeBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeModal();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showModal]);

  return (
    <>
      {/* Persistent Top Emergency Bar */}
      <div
        role="region"
        aria-label={isTe ? 'అత్యవసర సహాయ సమాచారం' : 'Emergency helpline banner'}
        className="bg-gradient-to-r from-red-700 via-rose-700 to-red-800 text-white px-3 sm:px-4 py-2 text-xs md:text-sm font-medium flex flex-wrap items-center justify-between gap-2 shadow-sm border-b border-red-900/20"
      >
        <div className="flex items-center gap-2 min-w-0">
          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
          <span className={isTe ? 'font-telugu' : ''}>
            {isTe ? (
              <>
                <strong>వైద్య అత్యవసరమా?</strong>{' '}
                <a
                  href="tel:108"
                  className="underline font-extrabold whitespace-nowrap hover:text-amber-200 focus-visible:outline-2 focus-visible:outline-white rounded"
                >
                  108
                </a>{' '}
                లేదా{' '}
                <a
                  href="tel:112"
                  className="underline font-extrabold whitespace-nowrap hover:text-amber-200 focus-visible:outline-2 focus-visible:outline-white rounded"
                >
                  112
                </a>{' '}
                కు కాల్ చేయండి.
              </>
            ) : (
              <>
                <strong>Medical Emergency?</strong> Dial{' '}
                <a
                  href="tel:108"
                  className="underline font-extrabold whitespace-nowrap hover:text-amber-200 focus-visible:outline-2 focus-visible:outline-white rounded"
                >
                  108
                </a>{' '}
                or{' '}
                <a
                  href="tel:112"
                  className="underline font-extrabold whitespace-nowrap hover:text-amber-200 focus-visible:outline-2 focus-visible:outline-white rounded"
                >
                  112
                </a>{' '}
                immediately.
              </>
            )}
          </span>
        </div>
        <div className="flex items-center shrink-0">
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setShowModal(true)}
            className="min-h-[40px] sm:min-h-[36px] px-3 py-1.5 bg-white text-red-800 hover:bg-red-50 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-white shadow-xs"
          >
            <PhoneCall className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{isTe ? 'అత్యవసర నంబర్లు' : 'Emergency Helplines'}</span>
          </button>
        </div>
      </div>

      {/* Emergency Helplines Modal */}
      {showModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="emergency-modal-title"
          aria-describedby="emergency-modal-desc"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-red-200 max-h-[90vh] overflow-y-auto relative">
            <button
              ref={closeBtnRef}
              type="button"
              onClick={closeModal}
              className="absolute top-3 right-3 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-600 hover:text-slate-900 rounded-full hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
              aria-label={isTe ? 'అత్యవసర నంబర్ల డైలాగ్ మూసివేయి' : 'Close emergency helplines dialog'}
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>

            <div className="flex items-center space-x-3 mb-4 pr-10">
              <div className="w-12 h-12 rounded-xl bg-red-100 flex items-center justify-center text-red-700 shrink-0">
                <ShieldAlert className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <h3 id="emergency-modal-title" className="text-lg font-bold text-slate-900">
                  {isTe ? 'తక్షణ అత్యవసర సహాయం (Emergency)' : 'Immediate Emergency Contacts'}
                </h3>
                <p id="emergency-modal-desc" className="text-xs text-red-800 font-medium">
                  {isTe
                    ? 'ఆరోగ్య వాయిస్ అత్యవసర పరిస్థితులను అంచనా వేయదు. దయచేసి అధికారిక నంబర్లకు సంప్రదించండి.'
                    : 'Arogya Voice cannot assess or handle acute medical emergencies.'}
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl mb-4 text-xs text-red-950">
              <p className="font-semibold mb-1.5 flex items-center">
                <HeartPulse className="w-4 h-4 text-red-700 mr-1.5 shrink-0" aria-hidden="true" />
                {isTe ? 'కింది లక్షణాలు ఉంటే ఆలస్యం చేయవద్దు:' : 'Seek immediate emergency hospital care for:'}
              </p>
              <ul className={`list-disc list-inside space-y-1 text-slate-800 ml-1 ${isTe ? 'font-telugu' : ''}`}>
                <li>{isTe ? 'తీవ్రమైన ఛాతీ నొప్పి, భుజం లేదా దవడ నొప్పి' : 'Severe crushing chest, jaw, or left-arm pain'}</li>
                <li>{isTe ? 'శ్వాస ఆడకపోవడం లేదా గొంతు బిగుసుకుపోవడం' : 'Acute shortness of breath or choking'}</li>
                <li>{isTe ? 'హఠాత్తుగా ముఖం లేదా కాళ్లు, చేతులు పడిపోవడం (పక్షవాతం)' : 'Sudden facial droop, arm weakness, or slurred speech'}</li>
                <li>{isTe ? 'నిరంతర రక్తస్రావం లేదా స్పృహ తప్పడం' : 'Uncontrolled bleeding or loss of consciousness'}</li>
              </ul>
            </div>

            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {EMERGENCY_CONTACTS.map((contact) => (
                <div
                  key={contact.number}
                  className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50/90 hover:bg-slate-100 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 text-sm">{contact.name}</div>
                    <div className="text-xs text-slate-700">{contact.description}</div>
                  </div>
                  <a
                    href={contact.action}
                    aria-label={`${isTe ? 'కాల్ చేయండి' : 'Call'} ${contact.name} (${contact.number})`}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-extrabold shrink-0 transition-transform active:scale-95 shadow-sm focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-500/40"
                  >
                    <PhoneCall className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{contact.number}</span>
                  </a>
                </div>
              ))}
            </div>

            <div className="mt-5 pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              {onNavigateUrgentPage && (
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    onNavigateUrgentPage();
                  }}
                  className="min-h-[44px] px-2 text-xs font-bold text-red-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 rounded"
                >
                  {isTe ? 'పూర్తి అత్యవసర గైడ్ చూడండి →' : 'View Full Urgent Help Protocol →'}
                </button>
              )}
              <button
                type="button"
                onClick={closeModal}
                className="ml-auto min-h-[44px] px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-900 text-xs font-bold rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-600"
              >
                {isTe ? 'మూసివేయి' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
