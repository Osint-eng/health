import React, { useEffect, useRef, useState } from 'react';
import {
  Globe2,
  Search,
  Loader2,
  AlertCircle,
  Cloud,
  CheckCircle2,
  Compass,
  Send,
} from 'lucide-react';
import { Language } from '../types';
import { api } from '../services/api';
import { useFirebase } from '../contexts/FirebaseContext';

interface DeepResearchPageProps {
  language: Language;
  onOpenAuth: () => void;
}

const SAMPLE_PROMPTS = [
  {
    en: 'Compare WHO dengue warning signs and vector-control guidance updates (2023–2025).',
    te: 'WHO డెంగ్యూ హెచ్చరిక సంకేతాలు మరియు దోమల నియంత్రణ మార్గదర్శకాల నివేదికను పరిశోధించండి.',
  },
  {
    en: 'Summarize Ayushman Bharat PM-JAY eligibility verification & ABHA interoperability guidelines from NHA.',
    te: 'ఆయుష్మాన్ భారత్ PM-JAY అర్హత మరియు ఆభా డిజిటల్ హెల్త్ ఖాతా NHA మార్గదర్శకాలను పరిశోధించండి.',
  },
  {
    en: 'Compile India Universal Immunization Programme (UIP) schedule updates and cold-chain access guidance.',
    te: 'భారత సార్వత్రిక టీకా కార్యక్రమం (UIP) షెడ్యూల్ మరియు ఉచిత టీకా కేంద్రాల సమాచారాన్ని పరిశోధించండి.',
  },
];

export const DeepResearchPage: React.FC<DeepResearchPageProps> = ({
  language,
  onOpenAuth,
}) => {
  const isTe = language === 'te';
  const { firebaseUser, saveRecordToCloud } = useFirebase();

  const [query, setQuery] = useState('');
  const [collaborativePlanning, setCollaborativePlanning] = useState(false);
  const [interactionId, setInteractionId] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'in_progress' | 'completed' | 'failed'>('idle');
  const [timeline, setTimeline] = useState<Array<{ type: string; text: string }>>([]);
  const [reportText, setReportText] = useState('');
  const [followUpInput, setFollowUpInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savingCloud, setSavingCloud] = useState(false);
  const [savedCloudId, setSavedCloudId] = useState<string | null>(null);

  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopPolling();
  }, []);

  const beginPolling = (targetId: string) => {
    stopPolling();
    const pollOnce = async () => {
      try {
        const res = await api.getDeepResearchStatus(targetId);
        setTimeline(res.timeline || []);
        if (res.reportText) {
          setReportText(res.reportText);
        }
        if (res.status === 'completed') {
          setStatus('completed');
          stopPolling();
        } else if (res.status === 'failed') {
          setStatus('failed');
          setErrorMsg(res.error || 'Research task failed.');
          stopPolling();
        }
      } catch (err: any) {
        setStatus('failed');
        setErrorMsg(err?.message || 'Error checking research status.');
        stopPolling();
      }
    };

    void pollOnce();
    pollTimerRef.current = window.setInterval(pollOnce, 4000);
  };

  const handleStart = async (e: React.FormEvent, customPrompt?: string, prevId?: string) => {
    e.preventDefault();
    const promptToRun = (customPrompt ?? query).trim();
    if (!promptToRun) return;

    setErrorMsg(null);
    setSavedCloudId(null);
    setTimeline([]);
    if (!prevId) setReportText('');
    setStatus('in_progress');

    try {
      const started = await api.startDeepResearch({
        query: promptToRun,
        language,
        previousInteractionId: prevId,
        collaborativePlanning: !prevId && collaborativePlanning,
      });
      setInteractionId(started.interactionId);
      beginPolling(started.interactionId);
    } catch (err: any) {
      setStatus('failed');
      setErrorMsg(err?.message || 'Unable to start Deep Research.');
    }
  };

  const handleSaveToCloud = async () => {
    if (!reportText) return;
    if (!firebaseUser) {
      onOpenAuth();
      return;
    }
    setSavingCloud(true);
    try {
      const id = await saveRecordToCloud({
        recordType: 'deep_research',
        title: query.trim().slice(0, 180) || 'Public Health Deep Research Report',
        summary: reportText.slice(0, 3950),
        sourceName: 'deep-research-preview-04-2026',
        language,
      });
      setSavedCloudId(id);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to save report to Firebase.');
    } finally {
      setSavingCloud(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 md:py-8 space-y-6 animate-fade-in">
      {/* Header & Research Query Card */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-5 sm:p-7 space-y-4">
        <div className="space-y-1">
          <div className="inline-flex items-center space-x-2 px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200/70 text-teal-800 text-[11px] font-bold uppercase tracking-wider">
            <Globe2 className="w-3.5 h-3.5" />
            <span>{isTe ? 'స్వతంత్ర ప్రజా ఆరోగ్య పరిశోధన' : 'Public Health Deep Research'}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            {isTe ? 'డీప్ రీసెర్చ్ & ఆధారాల సంకలనం' : 'Deep Research Synthesis'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
            {isTe
              ? 'WHO, PAHO, NHA మరియు MoHFW మార్గదర్శకాలపై ఆధారపడి బహుళ-అంచెల ప్రజా ఆరోగ్య నివేదికలను రూపొందిస్తుంది.'
              : 'Synthesizes cited public-health briefings from WHO, PAHO, ICMR, MoHFW, and NHA sources with live reasoning trace.'}
          </p>
        </div>

        <form onSubmit={(e) => handleStart(e)} className="space-y-3">
          <textarea
            rows={3}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isTe
                ? 'మీ ప్రజా ఆరోగ్య పరిశోధన ప్రశ్నను ఇక్కడ నమోదు చేయండి...'
                : 'Enter a public-health policy, guideline comparison, or immunization program research question...'
            }
            className="w-full px-4 py-3 text-xs sm:text-sm rounded-2xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="inline-flex items-center space-x-2 text-xs font-semibold text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={collaborativePlanning}
                onChange={(e) => setCollaborativePlanning(e.target.checked)}
                className="rounded text-teal-700 focus:ring-teal-600"
              />
              <span>
                {isTe ? 'ముందుగా పరిశోధన ప్రణాళికను సమీక్షించు' : 'Review research plan before full run'}
              </span>
            </label>

            <button
              type="submit"
              disabled={!query.trim() || status === 'in_progress'}
              className="px-6 py-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center space-x-2 shadow-xs transition-colors"
            >
              {status === 'in_progress' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{isTe ? 'పరిశోధిస్తోంది...' : 'Researching...'}</span>
                </>
              ) : (
                <>
                  <Search className="w-4 h-4" />
                  <span>{isTe ? 'పరిశోధన ప్రారంభించండి' : 'Run Deep Research'}</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Quick Topic Prompts */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
          {SAMPLE_PROMPTS.map((item, idx) => {
            const label = isTe ? item.te : item.en;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setQuery(label)}
                className="text-left text-[11px] font-semibold text-slate-700 hover:text-teal-900 bg-slate-50 hover:bg-teal-50 border border-slate-200 hover:border-teal-300 px-3 py-1.5 rounded-xl transition-colors"
              >
                {label}
              </button>
            );
          })}
        </div>

        {errorMsg && (
          <div className="p-3.5 bg-red-50 border border-red-200 rounded-2xl text-xs font-semibold text-red-800 flex items-start space-x-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Live Progress Trace ("Proof of Work") */}
      {timeline.length > 0 && (
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 flex items-center space-x-1.5">
              <Compass className="w-4 h-4 text-teal-700" />
              <span>{isTe ? 'లైవ్ పరిశోధన దశలు' : 'Live Research Progress'}</span>
            </h2>
            <span className="text-[11px] font-bold text-teal-800 uppercase">{status}</span>
          </div>

          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {timeline.map((step, idx) => (
              <div
                key={idx}
                className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-xs text-slate-700 flex items-start space-x-2"
              >
                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-teal-100 text-teal-900 shrink-0">
                  {step.type}
                </span>
                <span className="leading-relaxed">{step.text}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Compiled Multi-Section Report */}
      {reportText && (
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-5 sm:p-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <h2 className="text-base font-extrabold text-slate-900">
              {isTe ? 'పరిశోధన నివేదిక' : 'Synthesized Findings'}
            </h2>
            {savedCloudId ? (
              <span className="text-xs font-bold text-emerald-700 flex items-center space-x-1">
                <CheckCircle2 className="w-4 h-4" />
                <span>{isTe ? 'క్లౌడ్‌లో సేవ్ అయింది' : 'Saved to Cloud'}</span>
              </span>
            ) : (
              <button
                type="button"
                disabled={savingCloud}
                onClick={handleSaveToCloud}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5"
              >
                <Cloud className="w-3.5 h-3.5" />
                <span>
                  {savingCloud
                    ? 'Saving...'
                    : firebaseUser
                    ? isTe ? 'క్లౌడ్‌లో సేవ్ చేయండి' : 'Save Report to Cloud'
                    : isTe ? 'సేవ్ చేయడానికి సైన్ ఇన్' : 'Sign In to Save'}
                </span>
              </button>
            )}
          </div>

          <div className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
            {reportText}
          </div>

          {status === 'completed' && interactionId && (
            <form
              onSubmit={(e) => {
                const next = followUpInput.trim();
                if (!next) {
                  e.preventDefault();
                  return;
                }
                setFollowUpInput('');
                handleStart(e, next, interactionId);
              }}
              className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={followUpInput}
                onChange={(e) => setFollowUpInput(e.target.value)}
                placeholder={
                  collaborativePlanning
                    ? isTe ? 'ప్రణాళికను ఆమోదించండి లేదా మార్పులు కోరండి...' : 'Approve plan ("Looks good!") or request plan refinements...'
                    : isTe ? 'ఈ నివేదికపై తదుపరి ప్రశ్న అడగండి...' : 'Continue research with a follow-up question...'
                }
                className="flex-1 px-3.5 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              />
              <button
                type="submit"
                disabled={!followUpInput.trim()}
                className="px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isTe ? 'కొనసాగించండి' : 'Continue'}</span>
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
