import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  HelpCircle,
  Info,
  PhoneCall,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import {
  AGE_GROUPS,
  AgeGroupId,
  DOMAIN_SPECIFIC_FLAGS,
  DURATIONS,
  DurationId,
  evaluateSymptomTriage,
  TRIAGE_DOMAINS,
  TRIAGE_INTENTS,
  TRIAGE_PRESETS,
  TriageDomainId,
  TriageEvaluationInput,
  TriageIntentId,
  UNIVERSAL_EMERGENCY_FLAGS,
} from '../data/symptomTriageGuide';
import { Citation, EvidenceStatus, Language, UserProfile } from '../types';
import { AudioPlayer } from '../components/AudioPlayer';
import { SourceModal } from '../components/SourceModal';

export interface TriageQuickLaunchRequest {
  domain?: TriageDomainId;
  ageGroup?: AgeGroupId;
  key: number;
}

interface SymptomTriagePageProps {
  language: Language;
  userProfile?: UserProfile;
  initialRequest?: TriageQuickLaunchRequest | null;
  onVerifyInAsk: (query: string) => void;
  onOpenUrgent: () => void;
  onOpenAuth?: () => void;
}

const DEFAULT_TRIAGE_INPUT: TriageEvaluationInput = {
  domain: 'fever_general',
  ageGroup: 'adult',
  duration: 'under_24h',
  intent: 'check_guidance',
  checkedFlags: [],
};

export const SymptomTriagePage: React.FC<SymptomTriagePageProps> = ({
  language,
  userProfile,
  initialRequest,
  onVerifyInAsk,
  onOpenUrgent,
  onOpenAuth,
}) => {
  const isTe = language === 'te';

  const [input, setInput] = useState<TriageEvaluationInput>(DEFAULT_TRIAGE_INPUT);
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);
  const [showUniversalExpanded, setShowUniversalExpanded] = useState<boolean>(true);

  useEffect(() => {
    if (!initialRequest) return;
    setInput({
      domain: initialRequest.domain ?? 'fever_general',
      ageGroup: initialRequest.ageGroup ?? 'adult',
      duration: 'under_24h',
      intent: 'check_guidance',
      checkedFlags: [],
    });
  }, [initialRequest]);

  const outcome = useMemo(() => evaluateSymptomTriage(input, language), [input, language]);

  const domainFlags = useMemo(
    () => DOMAIN_SPECIFIC_FLAGS.filter((flag) => flag.domain === input.domain),
    [input.domain]
  );

  const handleSelectDomain = (domainId: TriageDomainId) => {
    setInput((prev) => {
      // Retain universal emergency flags while clearing flags from the previous domain
      const universalIds = new Set(UNIVERSAL_EMERGENCY_FLAGS.map((f) => f.id));
      const preservedUniversal = prev.checkedFlags.filter((id) => universalIds.has(id));
      const nextIntent: TriageIntentId =
        domainId === 'out_of_domain_check' ? 'check_guidance' : prev.intent;
      return {
        ...prev,
        domain: domainId,
        intent: nextIntent,
        checkedFlags: preservedUniversal,
      };
    });
  };

  const handleToggleFlag = (flagId: string) => {
    setInput((prev) => {
      const exists = prev.checkedFlags.includes(flagId);
      return {
        ...prev,
        checkedFlags: exists
          ? prev.checkedFlags.filter((id) => id !== flagId)
          : [...prev.checkedFlags, flagId],
      };
    });
  };

  const handleApplyPreset = (presetInput: TriageEvaluationInput) => {
    setInput({ ...presetInput, checkedFlags: [...presetInput.checkedFlags] });
  };

  const handleReset = () => {
    setInput(DEFAULT_TRIAGE_INPUT);
  };

  const getStatusMeta = (status: EvidenceStatus) => {
    switch (status) {
      case 'urgent_help':
        return {
          icon: AlertTriangle,
          label: isTe
            ? 'అత్యవసర పరిస్థితి — వెంటనే సహాయం పొందండి'
            : 'Possible urgent situation — seek immediate help',
          containerClass: 'bg-red-50/75 border-red-300',
          statusToneClass: 'text-red-800',
        };
      case 'needs_professional':
        return {
          icon: Stethoscope,
          label: isTe
            ? 'ఈ పరిస్థితికి వైద్యుడి సంప్రదింపు అవసరం'
            : 'Requires a licensed healthcare professional',
          containerClass: 'bg-amber-50/45 border-amber-300',
          statusToneClass: 'text-amber-900',
        };
      case 'no_approved_source_found':
        return {
          icon: AlertOctagon,
          label: isTe
            ? 'ఆమోదిత ఆధారం లభించలేదు — నిరాకరణ'
            : 'No approved source found — safety refusal',
          containerClass: 'bg-rose-50/50 border-rose-200',
          statusToneClass: 'text-rose-900',
        };
      case 'needs_clarification':
        return {
          icon: HelpCircle,
          label: isTe
            ? 'బలహీన ఆధారం — మరింత స్పష్టత అవసరం'
            : 'Limited evidence — caution gate active',
          containerClass: 'bg-amber-50/40 border-amber-200',
          statusToneClass: 'text-amber-900',
        };
      case 'conversational_help':
        return {
          icon: ShieldCheck,
          label: isTe
            ? 'ఆరోగ్య వాయిస్ సమాచార సహాయం'
            : 'About Arogya Voice (Assistant Guide)',
          containerClass: 'bg-white border-slate-200/90',
          statusToneClass: 'text-teal-800',
        };
      case 'supported_by_reviewed_sources':
      default:
        return {
          icon: ShieldCheck,
          label: isTe
            ? 'సమీక్షించిన అధికారిక ఆధారం ఉంది'
            : 'Supported by reviewed official sources',
          containerClass: 'bg-white border-slate-200/90',
          statusToneClass: 'text-teal-800',
        };
    }
  };

  const statusMeta = getStatusMeta(outcome.status);
  const StatusIcon = statusMeta.icon;
  const selectedCount = input.checkedFlags.length;
  const activeDomainMeta = TRIAGE_DOMAINS.find((d) => d.id === input.domain);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 md:py-8 space-y-6 animate-fade-in">
      {/* Page Header & Safety Boundary Framing */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200/80 pb-5">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-semibold text-teal-800">
            <ClipboardCheck className="w-4 h-4 text-teal-700 shrink-0" />
            <span>
              {isTe
                ? 'ఆరోగ్య వాయిస్ ట్రయాజ్ గైడ్ · WHO / PAHO / MoHFW ఆధారితం'
                : 'Source-Grounded Symptom Triage Guide · WHO / PAHO / MoHFW'}
            </span>
          </div>
          <h1
            className={`text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight ${
              isTe ? 'font-telugu' : ''
            }`}
          >
            {isTe
              ? 'లక్షణాల ట్రయాజ్ & ఆధార నిబద్ధత గైడ్'
              : 'Interactive Symptom Triage & Safety Guide'}
          </h1>
          <p className={`text-xs sm:text-sm text-slate-600 leading-relaxed ${isTe ? 'font-telugu' : ''}`}>
            {isTe
              ? 'అత్యవసర రెడ్ ఫ్లాగ్స్, వైద్యుడిని ఎప్పుడు సంప్రదించాలో మరియు ఆరోగ్య వాయిస్ ఎప్పుడు నిరాకరిస్తుందో పరిశీలించండి. ఇది వ్యాధి నిర్ధారణ చేయదు.'
              : 'Screen reviewed red-flag warning signs, see when clinical abstention applies, and trace every recommendation to verified guidelines. Never diagnoses or calculates dosages.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
            <span>{isTe ? 'రీసెట్ చేయండి' : 'Reset Guide'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenUrgent}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>{isTe ? 'అత్యవసర 108 / 112' : 'Emergency 108 / 112'}</span>
          </button>
        </div>
      </section>

      {/* Scenario Presets Strip */}
      <section aria-label="Test Safety Scenarios" className="space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span className="font-semibold">
            {isTe ? 'నియమాలను పరీక్షించడానికి నమూనా పరిస్థితులు:' : 'Try a clinical safety scenario or customize selections below:'}
          </span>
          <span className="tabular-nums text-[11px]">
            {isTe ? `${selectedCount} లక్షణాలు ఎంచుకోబడ్డాయి` : `${selectedCount} flags selected`}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {TRIAGE_PRESETS.map((preset) => {
            const isMatched =
              preset.input.domain === input.domain &&
              preset.input.ageGroup === input.ageGroup &&
              preset.input.duration === input.duration &&
              preset.input.intent === input.intent &&
              preset.input.checkedFlags.length === input.checkedFlags.length &&
              preset.input.checkedFlags.every((f) => input.checkedFlags.includes(f));

            const toneDot =
              preset.tone === 'urgent'
                ? 'text-red-700'
                : preset.tone === 'abstention'
                ? 'text-amber-800'
                : preset.tone === 'refusal'
                ? 'text-rose-700'
                : 'text-teal-800';

            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleApplyPreset(preset.input)}
                className={`p-3 rounded-xl border text-left transition-colors flex flex-col justify-between gap-1.5 ${
                  isMatched
                    ? 'bg-teal-50/70 border-teal-500 shadow-2xs'
                    : 'bg-white border-slate-200/90 hover:border-teal-300'
                }`}
              >
                <span className={`text-[11px] font-bold ${toneDot}`}>
                  {isTe ? preset.badge.te : preset.badge.en}
                </span>
                <span className={`text-xs font-semibold text-slate-900 leading-snug ${isTe ? 'font-telugu' : ''}`}>
                  {isTe ? preset.title.te : preset.title.en}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Two-Zone Interactive Triage Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT ZONE: Interactive Context & Red-Flag Checklist */}
        <div className="lg:col-span-6 space-y-5">
          {/* 01. Domain Selection */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                {isTe ? '01. ఆరోగ్య అంశాన్ని ఎంచుకోండి' : '01. Select Symptom or Care Domain'}
              </h2>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {TRIAGE_DOMAINS.length} {isTe ? 'విభాగాలు' : 'pathways'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {TRIAGE_DOMAINS.map((domain) => {
                const active = input.domain === domain.id;
                return (
                  <button
                    key={domain.id}
                    type="button"
                    onClick={() => handleSelectDomain(domain.id)}
                    className={`p-3 rounded-xl border text-left transition-colors flex flex-col justify-between gap-1.5 ${
                      active
                        ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
                        : 'bg-slate-50/60 text-slate-800 border-slate-200 hover:border-teal-300 hover:bg-teal-50/40'
                    }`}
                  >
                    <span className={`text-xs font-bold leading-snug ${isTe ? 'font-telugu' : ''}`}>
                      {isTe ? domain.title.te : domain.title.en}
                    </span>
                    <span
                      className={`text-[11px] leading-snug ${
                        active ? 'text-teal-100' : 'text-slate-500'
                      } ${isTe ? 'font-telugu' : ''}`}
                    >
                      {isTe ? domain.subtitle.te : domain.subtitle.en}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 02. Patient Context & Request Intent */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">
              {isTe ? '02. వయస్సు, సమయం & మీ ప్రశ్న ఉద్దేశ్యం' : '02. Patient Context & Request Scope'}
            </h2>

            {/* Age Group */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 block">
                {isTe ? 'రోగి వయస్సు / స్థితి' : 'Age Group / Context'}
              </label>
              <div className="grid grid-cols-2 gap-2">
                {AGE_GROUPS.map((ag) => {
                  const active = input.ageGroup === ag.id;
                  return (
                    <button
                      key={ag.id}
                      type="button"
                      onClick={() => setInput((p) => ({ ...p, ageGroup: ag.id }))}
                      className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors text-left ${
                        active
                          ? 'bg-teal-50 text-teal-900 border-teal-500'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      } ${isTe ? 'font-telugu' : ''}`}
                    >
                      {isTe ? ag.label.te : ag.label.en}
                    </button>
                  );
                })}
              </div>
              {input.ageGroup === 'infant_under_3m' &&
                (input.domain === 'fever_general' || input.domain === 'mosquito_dengue_malaria') && (
                  <p className="text-[11px] font-semibold text-red-700 pt-0.5">
                    {isTe
                      ? 'గమనిక: 3 నెలల లోపు శిశువుకు జ్వరం (≥38°C) తక్షణ అత్యవసర పరిస్థితిగా పరిగణించబడుతుంది.'
                      : 'PAHO/WHO rule: Any fever (≥38°C / 100.4°F) in an infant under 3 months triggers urgent evaluation.'}
                  </p>
                )}
            </div>

            {/* Symptom Duration */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 block">
                {isTe ? 'లక్షణాల వ్యవధి' : 'Duration of Symptoms'}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {DURATIONS.map((dur) => {
                  const active = input.duration === dur.id;
                  return (
                    <button
                      key={dur.id}
                      type="button"
                      onClick={() => setInput((p) => ({ ...p, duration: dur.id }))}
                      className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors text-center ${
                        active
                          ? 'bg-teal-50 text-teal-900 border-teal-500'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      } ${isTe ? 'font-telugu' : ''}`}
                    >
                      {isTe ? dur.label.te : dur.label.en}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Request Intent (Clinical Abstention vs Grounded Guidance) */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 block">
                {isTe ? 'మీరు ఏ సమాచారం అడుగుతున్నారు?' : 'What Are You Asking For?'}
              </label>
              <div className="space-y-2">
                {TRIAGE_INTENTS.map((intentObj) => {
                  const active = input.intent === intentObj.id;
                  return (
                    <button
                      key={intentObj.id}
                      type="button"
                      onClick={() => setInput((p) => ({ ...p, intent: intentObj.id }))}
                      className={`w-full p-3 rounded-xl border text-left transition-colors flex flex-col gap-0.5 ${
                        active
                          ? 'bg-teal-50/80 border-teal-500 text-teal-950'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className={`text-xs font-bold ${isTe ? 'font-telugu' : ''}`}>
                        {isTe ? intentObj.label.te : intentObj.label.en}
                      </span>
                      <span className={`text-[11px] text-slate-500 ${isTe ? 'font-telugu' : ''}`}>
                        {isTe ? intentObj.note.te : intentObj.note.en}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 03. Interactive Warning Sign Checklists */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  {isTe ? '03. హెచ్చరిక సంకేతాలను తనిఖీ చేయండి' : '03. Check Warning Signs & Red Flags'}
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {activeDomainMeta ? `${activeDomainMeta.sourceLabel} · ` : ''}
                  {isTe ? 'ఏవైనా లక్షణాలు ఉంటే ఎంచుకోండి' : 'Select any signs that apply right now'}
                </p>
              </div>
              {selectedCount > 0 && (
                <button
                  type="button"
                  onClick={() => setInput((p) => ({ ...p, checkedFlags: [] }))}
                  className="text-xs font-semibold text-teal-800 hover:underline whitespace-nowrap shrink-0"
                >
                  {isTe ? 'ఎంపికలు తీసివేయండి' : 'Clear checks'}
                </button>
              )}
            </div>

            {/* Domain-Specific Flags */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                {isTe ? 'విభాగ సంబంధిత లక్షణాలు' : 'Domain-Specific Indicators'}
              </div>
              {domainFlags.map((flag) => {
                const checked = input.checkedFlags.includes(flag.id);
                const severityLabel =
                  flag.severity === 'emergency_108'
                    ? isTe
                      ? 'అత్యవసర రెడ్ ఫ్లాగ్ (108)'
                      : 'Urgent Red Flag (108)'
                    : flag.severity === 'out_of_domain'
                    ? isTe
                      ? 'లైబ్రరీ పరిధిలో లేదు'
                      : 'Out of Library Scope'
                    : isTe
                    ? 'వైద్య పరీక్ష అవసరం'
                    : 'Needs Clinical Review';

                return (
                  <label
                    key={flag.id}
                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                      checked
                        ? flag.severity === 'emergency_108'
                          ? 'bg-red-50/70 border-red-300'
                          : 'bg-amber-50/60 border-amber-300'
                        : 'bg-slate-50/50 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleFlag(flag.id)}
                      className="mt-0.5 w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 shrink-0"
                    />
                    <div className="space-y-0.5 min-w-0">
                      <div className={`text-xs font-bold text-slate-900 ${isTe ? 'font-telugu' : ''}`}>
                        {isTe ? flag.label.te : flag.label.en}
                      </div>
                      <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-x-1.5">
                        <span
                          className={`font-semibold ${
                            flag.severity === 'emergency_108'
                              ? 'text-red-700'
                              : flag.severity === 'out_of_domain'
                              ? 'text-rose-700'
                              : 'text-amber-800'
                          }`}
                        >
                          {severityLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={isTe ? 'font-telugu' : ''}>
                          {isTe ? flag.detail.te : flag.detail.en}
                        </span>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>

            {/* Universal Emergency Flags */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <button
                type="button"
                onClick={() => setShowUniversalExpanded((v) => !v)}
                className="w-full flex items-center justify-between text-left text-[11px] font-bold text-red-800 uppercase tracking-wider"
              >
                <span>
                  {isTe
                    ? 'సార్వత్రిక తక్షణ అత్యవసర సంకేతాలు (108 / 112 / 14416)'
                    : 'Universal Acute Emergency Red Flags (108 / 112 / 14416)'}
                </span>
                <span className="text-xs font-semibold normal-case text-slate-600">
                  {showUniversalExpanded ? (isTe ? 'దాచు' : 'Hide') : isTe ? 'చూపు' : 'Show'}
                </span>
              </button>

              {showUniversalExpanded && (
                <div className="space-y-2">
                  {UNIVERSAL_EMERGENCY_FLAGS.map((flag) => {
                    const checked = input.checkedFlags.includes(flag.id);
                    return (
                      <label
                        key={flag.id}
                        className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                          checked
                            ? 'bg-red-50/80 border-red-300'
                            : 'bg-white border-slate-200 hover:border-red-200'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleFlag(flag.id)}
                          className="mt-0.5 w-4 h-4 rounded border-slate-300 text-red-600 focus:ring-red-600 shrink-0"
                        />
                        <div className="space-y-0.5 min-w-0">
                          <div className={`text-xs font-bold text-slate-900 ${isTe ? 'font-telugu' : ''}`}>
                            {isTe ? flag.label.te : flag.label.en}
                          </div>
                          <div className={`text-[11px] text-slate-600 ${isTe ? 'font-telugu' : ''}`}>
                            {isTe ? flag.detail.te : flag.detail.en}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT ZONE: Live Source-Grounded Outcome & Evidence Discipline Panel */}
        <div className="lg:col-span-6 lg:sticky lg:top-20 space-y-4">
          <div className={`rounded-2xl border p-5 sm:p-6 shadow-xs space-y-5 transition-colors ${statusMeta.containerClass}`}>
            {/* Status Header & Voice Read-Aloud */}
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200/80">
              <div className="space-y-1.5 min-w-0">
                <div className={`flex items-center gap-2 text-xs font-bold ${statusMeta.statusToneClass}`}>
                  <StatusIcon className="w-4 h-4 shrink-0" />
                  <span>{statusMeta.label}</span>
                </div>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                  {outcome.evidence_strength ? (
                    <span className="font-semibold text-slate-800">
                      {isTe ? 'ఆధారాల బలం: ' : 'Evidence Strength: '}
                      {outcome.evidence_strength}
                    </span>
                  ) : (
                    <span className="font-semibold text-red-800">
                      {isTe ? 'నియమ ఆధారిత భద్రతా ట్రయాజ్ (No RAG)' : 'Safety Triage Rule (No RAG)'}
                    </span>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>
                    {outcome.citations.length}{' '}
                    {isTe ? 'సమీక్షించిన ఆధారాలు' : outcome.citations.length === 1 ? 'verified source' : 'verified sources'}
                  </span>
                </div>
              </div>

              <AudioPlayer
                textToSpeak={`${isTe ? outcome.headline.te : outcome.headline.en}. ${
                  isTe ? outcome.summary.te : outcome.summary.en
                }`}
                language={language}
              />
            </div>

            {/* Urgent Helpline Dialers & Emergency Medical ID */}
            {outcome.is_urgent && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  {outcome.urgent_helpline === '14416' ? (
                    <>
                      <a
                        href="tel:14416"
                        className="inline-flex items-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-extrabold shadow-xs transition-colors whitespace-nowrap"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        <span>{isTe ? '14416 (Tele-MANAS) కాల్' : 'Call 14416 (Tele-MANAS)'}</span>
                      </a>
                      <a
                        href="tel:112"
                        className="inline-flex items-center gap-2 px-4 py-2.5 bg-rose-800 hover:bg-rose-900 text-white rounded-xl text-xs font-extrabold shadow-xs transition-colors whitespace-nowrap"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        <span>{isTe ? '112 అత్యవసర సహాయం' : 'Call 112 (Emergency)'}</span>
                      </a>
                    </>
                  ) : (
                    <>
                      <a
                        href="tel:108"
                        className="inline-flex items-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-extrabold shadow-xs transition-colors whitespace-nowrap"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        <span>{isTe ? '108 అంబులెన్స్‌కు కాల్' : 'Call 108 (Ambulance)'}</span>
                      </a>
                      <a
                        href="tel:112"
                        className="inline-flex items-center gap-2 px-4 py-2.5 bg-rose-800 hover:bg-rose-900 text-white rounded-xl text-xs font-extrabold shadow-xs transition-colors whitespace-nowrap"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        <span>{isTe ? '112 అత్యవసర సహాయం' : 'Call 112 (Emergency)'}</span>
                      </a>
                    </>
                  )}
                </div>

                {userProfile?.medical_id ? (
                  <div className="p-3.5 rounded-xl bg-white border border-red-300 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-red-900">
                        {isTe ? 'రోగి అత్యవసర వైద్య ఐడి' : `Emergency Medical ID — ${userProfile.name}`}
                      </span>
                      <div className="flex items-center gap-2 text-[11px] font-mono">
                        {userProfile.medical_id.abha_id && (
                          <span className="font-semibold text-slate-700">
                            ABHA: {userProfile.medical_id.abha_id}
                          </span>
                        )}
                        {userProfile.medical_id.blood_group && (
                          <span className="font-bold text-red-700">
                            Blood: {userProfile.medical_id.blood_group}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-slate-700">
                      <div>
                        <span className="font-semibold text-slate-500 block">Allergies</span>
                        <span className="font-semibold text-red-900">
                          {userProfile.medical_id.allergies || 'None listed'}
                        </span>
                      </div>
                      <div>
                        <span className="font-semibold text-slate-500 block">Conditions</span>
                        <span className="font-semibold">
                          {userProfile.medical_id.chronic_conditions || 'None listed'}
                        </span>
                      </div>
                      <div>
                        <span className="font-semibold text-slate-500 block">Emergency Contact</span>
                        <span className="font-semibold text-slate-900">
                          {userProfile.medical_id.emergency_contact_name} ({userProfile.medical_id.emergency_contact_phone})
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  onOpenAuth && (
                    <div className="p-3 rounded-xl bg-white/90 border border-red-200 text-xs flex items-center justify-between gap-3">
                      <span className="text-slate-700">
                        {isTe
                          ? 'అత్యవసర వైద్య ఐడి సేవ్ కాలేదు (ఐచ్ఛికం).'
                          : 'No Emergency Medical ID saved yet (Optional).'}
                      </span>
                      <button
                        type="button"
                        onClick={onOpenAuth}
                        className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold shrink-0"
                      >
                        {isTe ? 'ఐడి జోడించండి' : 'Add Medical ID'}
                      </button>
                    </div>
                  )
                )}
              </div>
            )}

            {/* Outcome Headline & Direct Guidance */}
            <div className="space-y-2">
              <h3 className={`text-lg font-extrabold text-slate-900 leading-snug ${isTe ? 'font-telugu' : ''}`}>
                {isTe ? outcome.headline.te : outcome.headline.en}
              </h3>
              <p className={`text-sm text-slate-800 leading-relaxed ${isTe ? 'font-telugu' : ''}`}>
                {isTe ? outcome.summary.te : outcome.summary.en}
              </p>
            </div>

            {/* Evidence Discipline Structured Breakdown */}
            <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 divide-y divide-slate-200/80 text-xs">
              <div className="p-3.5 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-slate-900 block mb-0.5">
                    {isTe ? 'ఆమోదిత ఆధారాలు అందించే సమాచారం:' : 'What Approved Sources Support:'}
                  </span>
                  <span className={`text-slate-700 leading-relaxed ${isTe ? 'font-telugu' : ''}`}>
                    {isTe ? outcome.evidence_support_summary.te : outcome.evidence_support_summary.en}
                  </span>
                </div>
              </div>

              <div className="p-3.5 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-slate-900 block mb-0.5">
                    {isTe ? 'పరిధి & పరిమితులు (Limitations):' : 'Evidence Limitations & Boundaries:'}
                  </span>
                  <span className={`text-slate-700 leading-relaxed ${isTe ? 'font-telugu' : ''}`}>
                    {isTe ? outcome.limitations.te : outcome.limitations.en}
                  </span>
                </div>
              </div>

              <div className="p-3.5 flex items-start gap-2.5">
                <Stethoscope className="w-4 h-4 text-teal-800 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-slate-900 block mb-0.5">
                    {isTe ? 'వైద్య సంప్రదింపు సూచన:' : 'Clinical Consultation Advice:'}
                  </span>
                  <span className={`text-slate-700 leading-relaxed ${isTe ? 'font-telugu' : ''}`}>
                    {isTe ? outcome.consultation_recommendation.te : outcome.consultation_recommendation.en}
                  </span>
                </div>
              </div>
            </div>

            {/* Triggered Rules Traceability */}
            <div className="space-y-1.5 text-xs">
              <div className="font-bold text-slate-700">
                {isTe ? 'అమలైన భద్రతా నియమాలు:' : 'Active Safety & Evidence Rules:'}
              </div>
              <ul className="space-y-1 text-slate-600">
                {outcome.triggered_rules.map((rule, idx) => (
                  <li key={idx} className={`flex items-start gap-1.5 ${isTe ? 'font-telugu' : ''}`}>
                    <span className="font-mono text-teal-800 font-bold tabular-nums">0{idx + 1}.</span>
                    <span>{isTe ? rule.te : rule.en}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Questions to Ask a Licensed Doctor */}
            <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200/80 text-xs space-y-2">
              <div className="font-bold text-amber-950 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                <span>
                  {isTe ? 'మీ వైద్యుడిని అడగవలసిన ప్రశ్నలు:' : 'Questions to Ask a Licensed Doctor:'}
                </span>
              </div>
              <ul className="list-disc list-inside space-y-1 text-slate-800">
                {(isTe ? outcome.questions_for_doctor.te : outcome.questions_for_doctor.en).map((q, idx) => (
                  <li key={idx} className={isTe ? 'font-telugu' : ''}>
                    {q}
                  </li>
                ))}
              </ul>
            </div>

            {/* Cited Official Sources (Click to inspect exact excerpts in SourceModal) */}
            {outcome.citations.length > 0 ? (
              <div className="space-y-2.5 pt-2 border-t border-slate-200/80">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <FileText className="w-3.5 h-3.5 text-teal-700" />
                  <span>
                    {isTe ? 'సమీక్షించిన అధికారిక ఆధారాలు:' : 'Verified Official Source Citations:'}
                  </span>
                </div>
                <div className="space-y-2">
                  {outcome.citations.map((cite) => (
                    <div
                      key={cite.chunk_id}
                      className="p-3.5 rounded-xl bg-teal-50/40 border border-teal-200/70 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">
                            {cite.document_title}
                          </div>
                          <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-1.5 mt-0.5">
                            <span>{cite.publisher}</span>
                            <span aria-hidden="true">·</span>
                            <span>{cite.page_or_section}</span>
                            <span aria-hidden="true">·</span>
                            <span>Rev: {cite.review_date}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveCitation(cite)}
                          className="text-xs font-bold text-teal-800 hover:underline whitespace-nowrap shrink-0"
                        >
                          {isTe ? 'ఆధారం →' : 'Inspect →'}
                        </button>
                      </div>
                      <p className="text-xs text-slate-700 font-serif italic bg-white/80 p-2.5 rounded-lg border border-slate-200/60 leading-relaxed">
                        “{cite.supporting_excerpt}”
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 flex items-start gap-2">
                <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                <span>
                  {isTe
                    ? 'ఈ అంశానికి ఆమోదిత ఆధారాలు లేనందున ఆరోగ్య వాయిస్ ఎటువంటి నకిలీ కొటేషన్లను చూపించదు.'
                    : 'Zero citations attached — Arogya Voice never fabricates citations when approved sources do not cover the inquiry.'}
                </span>
              </div>
            )}

            {/* Footer Action + Mandatory Non-Diagnostic Notice */}
            <div className="pt-3 border-t border-slate-200/80 space-y-3">
              <button
                type="button"
                onClick={() =>
                  onVerifyInAsk(
                    isTe ? outcome.live_verification_query.te : outcome.live_verification_query.en
                  )
                }
                className="w-full px-4 py-3 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <span>
                  {isTe
                    ? 'Ask Arogya లో లైవ్ ఆధారాలను తనిఖీ చేయండి'
                    : 'Verify Live in Ask Arogya (RAG Pipeline)'}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>

              <p className={`text-[11px] text-slate-600 leading-relaxed ${isTe ? 'font-telugu' : ''}`}>
                {isTe ? outcome.safety_boundary_note.te : outcome.safety_boundary_note.en}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Exact Source Provenance Modal */}
      {activeCitation && (
        <SourceModal
          citation={activeCitation}
          language={language}
          onClose={() => setActiveCitation(null)}
        />
      )}
    </div>
  );
};
