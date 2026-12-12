import React, { useState } from 'react';
import {
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  FileText,
  AlertTriangle,
  Stethoscope,
  Info,
  Bookmark,
  Flag,
  HelpCircle,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  AlertOctagon,
  PhoneCall,
} from 'lucide-react';
import { Citation, EvidenceStatus, Language, Message, UserProfile } from '../types';
import { AudioPlayer } from './AudioPlayer';

interface AnswerCardProps {
  message: Message;
  language: Language;
  userProfile?: UserProfile;
  onViewSource: (citation: Citation) => void;
  onReportIssue: (message: Message) => void;
  onSaveToHistory?: (message: Message) => void;
  onOpenAuth?: () => void;
}

export const AnswerCard: React.FC<AnswerCardProps> = ({
  message,
  language,
  userProfile,
  onViewSource,
  onReportIssue,
  onSaveToHistory,
  onOpenAuth,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [saved, setSaved] = useState(false);
  const isTe = language === 'te';

  // Honest Status Config
  const getStatusBadge = (status: EvidenceStatus) => {
    switch (status) {
      case 'supported_by_reviewed_sources':
        return {
          icon: ShieldCheck,
          textEn: 'Supported by reviewed sources',
          textTe: 'సమీక్షించిన అధికారిక ఆధారం ఉంది',
          classes: 'bg-teal-50 text-teal-800 border-teal-200',
        };
      case 'needs_professional':
        return {
          icon: Stethoscope,
          textEn: 'This question needs a healthcare professional',
          textTe: 'ఈ ప్రశ్నకు వైద్యుడి సంప్రదింపు అవసరం',
          classes: 'bg-amber-50 text-amber-900 border-amber-200',
        };
      case 'urgent_help':
        return {
          icon: AlertTriangle,
          textEn: 'Possible urgent situation — seek immediate help',
          textTe: 'అత్యవసర పరిస్థితి — వెంటనే సహాయం పొందండి',
          classes: 'bg-red-50 text-red-800 border-red-300 font-bold',
        };
      case 'no_approved_source_found':
        return {
          icon: Info,
          textEn: 'No approved source found',
          textTe: 'లైబ్రరీలో ఆమోదిత ఆధారం లభించలేదు',
          classes: 'bg-slate-100 text-slate-700 border-slate-200',
        };
      case 'conversational_help':
        return {
          icon: Sparkles,
          textEn: 'About Arogya Voice (Assistant Guide)',
          textTe: 'ఆరోగ్య వాయిస్ సమాచార సహాయం',
          classes: 'bg-teal-50 text-teal-800 border-teal-200',
        };
      case 'needs_clarification':
      default:
        return {
          icon: HelpCircle,
          textEn: 'More information needed',
          textTe: 'మరింత స్పష్టమైన సమాచారం అవసరం',
          classes: 'bg-blue-50 text-blue-800 border-blue-200',
        };
    }
  };

  const statusInfo = getStatusBadge(message.status);
  const StatusIcon = statusInfo.icon;
  const isMentalHealthCrisis =
    Boolean(message.is_urgent) &&
    Boolean(message.citations?.some((c) => c.source_id === 'mental_health_crisis_protocol'));

  const handleSave = () => {
    setSaved(true);
    if (onSaveToHistory) onSaveToHistory(message);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div
      role={message.is_urgent ? 'alert' : undefined}
      aria-live={message.is_urgent ? 'assertive' : undefined}
      className={`rounded-2xl p-5 md:p-6 shadow-sm border transition-all ${
        message.is_urgent
          ? 'bg-red-50/80 border-red-300 shadow-red-100'
          : 'bg-white border-slate-200/90 shadow-slate-100'
      }`}
    >
      {/* Top Evidence Status & Evidence Strength Badges */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${statusInfo.classes}`}
          >
            <StatusIcon className="w-3.5 h-3.5 shrink-0" />
            <span>{isTe ? statusInfo.textTe : statusInfo.textEn}</span>
          </span>

          {/* Evidence Strength Badge (only shown for retrieved/refusal answers, never mislabeled Strong on rule-based urgent triage) */}
          {message.evidence_strength ? (
            <span
              className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-xs font-bold border shadow-2xs ${
                message.evidence_strength === 'Strong'
                  ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                  : message.evidence_strength === 'Moderate'
                  ? 'bg-sky-50 text-sky-900 border-sky-300'
                  : message.evidence_strength === 'Weak'
                  ? 'bg-amber-50 text-amber-950 border-amber-300'
                  : 'bg-rose-50 text-rose-900 border-rose-300'
              }`}
            >
              <span
                aria-hidden="true"
                className={`w-2 h-2 rounded-full ${
                  message.evidence_strength === 'Strong'
                    ? 'bg-emerald-600'
                    : message.evidence_strength === 'Moderate'
                    ? 'bg-sky-600'
                    : message.evidence_strength === 'Weak'
                    ? 'bg-amber-600'
                    : 'bg-rose-600'
                }`}
              />
              <span>
                {isTe
                  ? `ఆధారాల బలం: ${
                      message.evidence_strength === 'Strong'
                        ? 'బలంగా ఉంది (Strong)'
                        : message.evidence_strength === 'Moderate'
                        ? 'మధ్యస్థం (Moderate)'
                        : message.evidence_strength === 'Weak'
                        ? 'బలహీనం (Weak)'
                        : 'లేదు (None)'
                    }`
                  : `Evidence Strength: ${message.evidence_strength}`}
              </span>
            </span>
          ) : message.is_urgent ? (
            <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-xs font-bold border bg-rose-100/80 text-rose-950 border-rose-300">
              <span>{isTe ? 'నియమ ఆధారిత భద్రతా ట్రయాజ్' : 'Safety Triage Rule (No RAG)'}</span>
            </span>
          ) : null}
        </div>

        {/* Audio Player for this answer */}
        <AudioPlayer
          textToSpeak={message.spoken_text || message.text}
          language={language}
        />
      </div>

      {/* Weak / None Evidence Discipline Banner */}
      {(message.evidence_strength === 'Weak' || message.evidence_strength === 'None') && !message.is_urgent && (
        <div
          className={`mb-4 p-3.5 rounded-xl border text-xs flex items-start space-x-2.5 ${
            message.evidence_strength === 'None'
              ? 'bg-rose-50/90 border-rose-200 text-rose-950'
              : 'bg-amber-50/90 border-amber-300 text-amber-950'
          }`}
        >
          <AlertOctagon className={`w-4 h-4 shrink-0 mt-0.5 ${message.evidence_strength === 'None' ? 'text-rose-700' : 'text-amber-700'}`} />
          <div>
            <span className="font-bold block">
              {message.evidence_strength === 'None'
                ? isTe
                  ? 'రక్షణ నిరాకరణ సక్రియం — ఆధారం లేకుండా ఊహించి సమాధానం ఇవ్వదు'
                  : 'Safety Refusal Active — Refusing to Guess Without Approved Evidence'
                : isTe
                ? 'తక్కువ ఆధారాల హెచ్చరిక — జాగ్రత్తగా పరిమిత సమాచారం మాత్రమే'
                : 'Caution Gate Active — Limited Approved Evidence (No Extrapolation)'}
            </span>
            <span className="text-[11px] opacity-90 block mt-0.5">
              {message.evidence_strength === 'None'
                ? isTe
                  ? 'ఆమోదిత WHO / PAHO / NHA పత్రాలలో తగినంత ఆధారం లేనప్పుడు ఆరోగ్య వాయిస్ సమాధానాన్ని నిలిపివేస్తుంది.'
                  : 'Arogya Voice answers only when approved evidence is strong enough, protecting against unverified medical claims.'
                : isTe
                ? 'ప్రశ్నలోని అన్ని అంశాలకు బలమైన ఆధారం లేదు; అందుబాటులో ఉన్న సురక్షిత పరిమితి మాత్రమే చూపబడింది.'
                : 'Approved sources do not support the full inquiry; only cautious, bounded guidance is shown.'}
            </span>
            {message.missing_topics && message.missing_topics.length > 0 && (
              <span className="text-[11px] opacity-90 block mt-1">
                {isTe ? 'ఆమోదిత పత్రాలలో లేని అంశాలు: ' : 'Not covered in approved sources: '}
                <strong>{message.missing_topics.slice(0, 6).join(', ')}</strong>
              </span>
            )}
          </div>
        </div>
      )}

      {/* Urgent Crisis (14416) & Emergency (108 / 112) Dialers */}
      {message.is_urgent && (
        <div className="mb-4 flex flex-wrap items-center gap-2.5">
          {isMentalHealthCrisis && (
            <a
              href="tel:14416"
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 bg-red-700 hover:bg-red-800 text-white rounded-xl text-xs sm:text-sm font-extrabold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-500/40"
            >
              <PhoneCall className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isTe ? '14416 టెలీ-మానస్‌కు కాల్ చేయండి' : 'Call 14416 (Tele-MANAS 24/7)'}</span>
            </a>
          )}
          <a
            href="tel:108"
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs sm:text-sm font-extrabold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-500/40"
          >
            <PhoneCall className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{isTe ? '108 అంబులెన్స్‌కు కాల్ చేయండి' : 'Call 108 (Ambulance)'}</span>
          </a>
          <a
            href="tel:112"
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 bg-rose-900 hover:bg-rose-950 text-white rounded-xl text-xs sm:text-sm font-extrabold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rose-500/40"
          >
            <PhoneCall className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{isTe ? '112 అత్యవసర సహాయం' : 'Call 112 (Emergency)'}</span>
          </a>
        </div>
      )}

      {/* Emergency Medical ID Card (or Optional Quick-Add for Guests) for Urgent Responses */}
      {message.is_urgent && userProfile?.medical_id && (
        <div className="mb-4 p-3.5 rounded-xl bg-white border-2 border-red-300 text-xs shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <span className="font-extrabold text-red-800 uppercase tracking-wider text-xs">
              {isTe ? 'రోగి అత్యవసర వైద్య గుర్తింపు (Emergency Medical ID)' : `Emergency Medical ID — ${userProfile.name}`}
            </span>
            <div className="flex items-center gap-2">
              {userProfile.medical_id.abha_id && (
                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-900 border border-slate-300 font-mono font-bold text-xs">
                  ABHA: {userProfile.medical_id.abha_id}
                </span>
              )}
              {userProfile.medical_id.blood_group && (
                <span className="px-2.5 py-0.5 rounded-md bg-red-700 text-white font-extrabold text-xs">
                  Blood: {userProfile.medical_id.blood_group}
                </span>
              )}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-slate-800">
            <div>
              <span className="font-bold text-slate-600 block">Allergies:</span>
              <span className="font-semibold text-red-900">{userProfile.medical_id.allergies || 'None listed'}</span>
            </div>
            <div>
              <span className="font-bold text-slate-600 block">Conditions:</span>
              <span className="font-semibold text-slate-900">{userProfile.medical_id.chronic_conditions || 'None listed'}</span>
            </div>
            <div>
              <span className="font-bold text-slate-600 block">Emergency Contact:</span>
              <span className="font-semibold text-slate-900">
                {userProfile.medical_id.emergency_contact_name} ({userProfile.medical_id.emergency_contact_phone})
              </span>
            </div>
          </div>
        </div>
      )}

      {message.is_urgent && !userProfile?.medical_id && onOpenAuth && (
        <div className="mb-4 p-3 rounded-xl bg-white/90 border border-red-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="text-slate-700">
            {isTe
              ? 'అత్యవసర వైద్య ఐడి ఇంకా సేవ్ చేయబడలేదు — రక్త గ్రూపు, అలెర్జీలు & సంప్రదింపు నంబర్‌ను జోడించవచ్చు (ఐచ్ఛికం).'
              : 'No personal Emergency Medical ID saved — Add blood group, allergies & contact (Optional).'}
          </span>
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[11px] font-bold shrink-0 transition-colors"
          >
            {isTe ? 'వైద్య ఐడి జోడించండి' : 'Add Medical ID'}
          </button>
        </div>
      )}

      {/* Short Answer (Plain Language) */}
      <div className="mb-4">
        <h4 className="text-xs uppercase tracking-wider font-bold text-slate-600 mb-1">
          {message.is_urgent
            ? isTe
              ? 'తక్షణ భద్రతా సూచన (Immediate Safety Guidance)'
              : 'Immediate Safety Guidance'
            : message.status === 'conversational_help'
            ? isTe
              ? 'సహాయక మార్గదర్శి (Assistant Guide)'
              : 'Assistant Guide'
            : message.evidence_strength === 'None'
            ? isTe
              ? 'ఆధారాల తిరస్కరణ (Refusal)'
              : 'Evidence Refusal'
            : isTe
            ? 'సంక్షిప్త సమాధానం (Short Direct Answer)'
            : 'Short Direct Answer'}
        </h4>
        <p
          className={`text-slate-900 text-base md:text-lg leading-relaxed font-medium ${
            isTe ? 'font-telugu' : ''
          }`}
        >
          {message.text}
        </p>
      </div>

      {/* Unified Calm Evidence & Safety Assessment Panel */}
      {(message.evidence_support_summary ||
        message.limitations ||
        message.consultation_recommendation ||
        message.status === 'needs_professional' ||
        message.status === 'urgent_help') && (
        <div className="mb-4 rounded-xl border border-slate-200/90 bg-slate-50/60 divide-y divide-slate-200/70 text-xs">
          {message.evidence_support_summary && (
            <div className="p-3.5 text-slate-800 flex items-start space-x-2.5">
              <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-slate-900 block mb-0.5">
                  {isTe ? 'ఆమోదిత ఆధారాలు అందించే సమాచారం:' : 'What Approved Sources Support:'}
                </span>
                <span className="leading-relaxed">{message.evidence_support_summary}</span>
              </div>
            </div>
          )}

          {message.limitations && (
            <div className="p-3.5 text-slate-800 flex items-start space-x-2.5">
              <AlertCircle
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  message.evidence_strength === 'Moderate' ? 'text-sky-700' : 'text-amber-700'
                }`}
              />
              <div>
                <span className="font-bold text-slate-900 block mb-0.5">
                  {message.evidence_strength === 'Moderate'
                    ? isTe
                      ? 'పరిమితులు (Moderate Evidence — సాధారణ మార్గదర్శకం మాత్రమే):'
                      : 'Limitations (Moderate Evidence — General Guidance Only):'
                    : isTe
                    ? 'పరిధి & పరిమితులు (ఈ పత్రాలు కవర్ చేయని అంశాలు):'
                    : 'Evidence Limitations (What Sources Do Not Cover):'}
                </span>
                <span className="leading-relaxed text-slate-700">{message.limitations}</span>
              </div>
            </div>
          )}

          {(message.consultation_recommendation ||
            message.status === 'needs_professional' ||
            message.status === 'urgent_help') && (
            <div className="p-3.5 text-slate-800 flex items-start space-x-2.5">
              <Stethoscope className="w-4 h-4 text-teal-800 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-slate-900 block mb-0.5">
                  {isTe ? 'వైద్య సంప్రదింపు సూచన:' : 'Clinical Consultation Advice:'}
                </span>
                <span className="leading-relaxed text-slate-700">
                  {message.consultation_recommendation ||
                    (isTe
                      ? 'వ్యక్తిగత ఆరోగ్య సమస్యల కోసం దయచేసి అర్హత కలిగిన వైద్యుడిని లేదా సమీప ఆరోగ్య కేంద్రాన్ని సంప్రదించండి.'
                      : 'For personal health symptoms or clinical treatment, always consult a qualified healthcare professional.')}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Questions to Ask Doctor (Always visible when abstaining for needs_professional) */}
      {message.status === 'needs_professional' &&
        message.questions_to_ask_doctor &&
        message.questions_to_ask_doctor.length > 0 && (
          <div className="mb-4 p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs">
            <h5 className="font-bold text-amber-950 mb-1.5 flex items-center">
              <Sparkles className="w-3.5 h-3.5 text-amber-700 mr-1.5" />
              {isTe ? 'మీ వైద్యుడిని అడగవలసిన ప్రశ్నలు:' : 'Questions to Ask a Licensed Doctor:'}
            </h5>
            <ul className="list-disc list-inside space-y-1 text-slate-800 ml-1">
              {message.questions_to_ask_doctor.map((q, idx) => (
                <li key={idx}>{q}</li>
              ))}
            </ul>
          </div>
        )}

      {/* Expandable "More Detail" Section */}
      {message.detailed_explanation && (
        <div className="mb-4 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className="flex items-center justify-between w-full text-xs font-bold text-teal-800 hover:text-teal-900 py-1"
          >
            <span>{isTe ? 'మరిన్ని వివరాలు & వివరణ (More Detail)' : 'Detailed Supporting Explanation'}</span>
            {expanded ? <ChevronUp className="w-4 h-4 ml-1" /> : <ChevronDown className="w-4 h-4 ml-1" />}
          </button>

          {expanded && (
            <div
              className={`mt-2 p-3.5 bg-slate-50 border border-slate-200/70 rounded-xl text-sm md:text-base text-slate-800 leading-relaxed animate-fade-in ${
                isTe ? 'font-telugu' : ''
              }`}
            >
              <p>{message.detailed_explanation}</p>

              {/* Questions to ask doctor if provided */}
              {message.status !== 'needs_professional' &&
                message.questions_to_ask_doctor &&
                message.questions_to_ask_doctor.length > 0 && (
                <div className="mt-3 pt-3 border-t border-slate-200/60">
                  <h5 className="text-xs font-bold text-slate-700 mb-1.5 flex items-center">
                    <Sparkles className="w-3.5 h-3.5 text-teal-700 mr-1.5" />
                    {isTe ? 'మీ వైద్యుడిని అడగవలసిన ప్రశ్నలు:' : 'Recommended Questions to Ask Your Doctor:'}
                  </h5>
                  <ul className="list-disc list-inside space-y-1 text-xs text-slate-700 ml-1">
                    {message.questions_to_ask_doctor.map((q, idx) => (
                      <li key={idx}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Cited Sources */}
      {message.citations && message.citations.length > 0 && (
        <div className="mb-4 pt-3 border-t border-slate-100">
          <div className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center">
              <FileText className="w-3.5 h-3.5 mr-1.5 text-teal-800" aria-hidden="true" />
              <span>{isTe ? 'సమీక్షించిన అధికారిక ఆధారాలు (Verified Sources):' : 'Reviewed Official Sources:'}</span>
            </div>
            {message.similarity_score !== undefined && message.similarity_score > 0 && (
              <span
                title="Calculated via hybrid subword, synonym, and lexical cosine similarity over approved chunks"
                className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-100 text-teal-900 border border-teal-300"
              >
                <Sparkles className="w-3 h-3 mr-1 text-teal-800" aria-hidden="true" />
                {Math.round(message.similarity_score * 100)}% Cosine Match · Hybrid Subword + Lexical Retrieval
              </span>
            )}
          </div>

          <div className="space-y-2.5">
            {message.citations.map((cite, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl bg-teal-50/50 border border-teal-200/80 transition-all hover:border-teal-300 group"
              >
                <div className="flex items-start justify-between gap-2 mb-1.5">
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-teal-900 truncate">
                      {cite.document_title}
                    </div>
                    <div className="text-xs text-slate-700 flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span>{cite.publisher}</span>
                      <span>·</span>
                      <span className="font-medium text-slate-800">{cite.page_or_section}</span>
                      <span>·</span>
                      <span>Rev: {cite.review_date}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {cite.similarity_score !== undefined && (
                      <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-white text-teal-900 border border-teal-300 shadow-2xs">
                        {Math.round(cite.similarity_score * 100)}% Match
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onViewSource(cite)}
                      className="min-h-[36px] px-2 text-xs font-bold text-teal-800 hover:text-teal-950 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded"
                    >
                      {isTe ? 'ఆధారం →' : 'Details →'}
                    </button>
                  </div>
                </div>

                {/* Inline Supporting Excerpt Preview */}
                {cite.supporting_excerpt && (
                  <div className="mt-2 pl-3 border-l-2 border-teal-500/60 bg-white/70 p-2 rounded-r-lg text-xs leading-relaxed text-slate-700 font-serif italic">
                    "{cite.supporting_excerpt.length > 220
                      ? cite.supporting_excerpt.substring(0, 220) + '...'
                      : cite.supporting_excerpt}"
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Actions and Mandatory Boundary Note */}
      <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={handleSave}
            className={`inline-flex items-center space-x-1.5 min-h-[40px] px-3 py-1.5 rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
              saved
                ? 'bg-teal-50 text-teal-900 border-teal-300 font-semibold'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{saved ? (isTe ? 'భద్రపరచబడింది' : 'Saved!') : (isTe ? 'భద్రపరచండి' : 'Save')}</span>
          </button>

          <button
            type="button"
            onClick={() => onReportIssue(message)}
            className="inline-flex items-center space-x-1.5 min-h-[40px] px-3 py-1.5 rounded-lg bg-white text-slate-700 border border-slate-200 hover:text-rose-800 hover:bg-rose-50/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"
          >
            <Flag className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isTe ? 'రిపోర్ట్ చేయండి' : 'Report an issue'}</span>
          </button>
        </div>

        {/* Boundary Note */}
        <div className="text-xs text-slate-600 italic flex items-center">
          <span className="w-1.5 h-1.5 rounded-full bg-teal-700 mr-1.5 shrink-0" aria-hidden="true" />
          <span>
            {isTe
              ? 'సాధారణ సమాచారం మాత్రమే — ఇది వ్యక్తిగత రోగ నిర్ధారణ లేదా ప్రిస్క్రిప్షన్ కాదు.'
              : 'General information — not a medical diagnosis or prescription.'}
          </span>
        </div>
      </div>
    </div>
  );
};
