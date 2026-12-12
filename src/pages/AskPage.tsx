import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  Send,
  PlusCircle,
  ShieldCheck,
  AlertCircle,
  Loader2,
  Trash2,
  Sparkles,
  Volume2,
  Lock,
  ArrowDown,
  Info,
  CheckCircle2,
  XCircle,
  X,
} from 'lucide-react';
import { Citation, Conversation, Language, Message, UserProfile } from '../types';
import { api } from '../services/api';
import { speechService } from '../services/speech';
import { AudioVisualizer } from '../components/AudioVisualizer';
import { MicrophoneButton } from '../components/MicrophoneButton';
import { TranscriptEditor } from '../components/TranscriptEditor';
import { AnswerCard } from '../components/AnswerCard';
import { SourceModal } from '../components/SourceModal';
import { ReportModal } from '../components/ReportModal';
import { TRANSLATIONS } from '../locales/translations';
import heroIllustration from '../assets/images/arogya_voice_hero_1796321235649.jpg';

interface AskPageProps {
  currentConversation: Conversation | null;
  language: Language;
  userProfile?: UserProfile;
  onLanguageChange: (lang: Language) => void;
  onNewConversation: () => void;
  onOpenAuth?: () => void;
  onUpdateConversation: (conv: Conversation) => void;
  initialQuery?: string;
  autoRecord?: boolean;
}

type AssistantState =
  | 'idle'
  | 'requesting_mic'
  | 'recording'
  | 'transcribing'
  | 'review_transcript'
  | 'searching_sources'
  | 'preparing_answer'
  | 'validating_answer'
  | 'ready_speaking'
  | 'error';

export const AskPage: React.FC<AskPageProps> = ({
  currentConversation,
  language,
  userProfile,
  onLanguageChange,
  onNewConversation,
  onOpenAuth,
  onUpdateConversation,
  initialQuery = '',
  autoRecord = false,
}) => {
  const t = TRANSLATIONS[language];
  const isTe = language === 'te';

  const MAX_MESSAGE_LENGTH = 1000;

  // Assistant State Machine
  const [assistantState, setAssistantState] = useState<AssistantState>('idle');
  const [inputText, setInputText] = useState('');
  const [transcriptDraft, setTranscriptDraft] = useState('');
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');
  const [speechNotice, setSpeechNotice] = useState('');

  // Modals for Source detail and Reporting
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);
  const [reportingMessage, setReportingMessage] = useState<Message | null>(null);

  // First-use Clinical Safety Card
  const [showSafetyCard, setShowSafetyCard] = useState<boolean>(() => {
    try {
      return localStorage.getItem('arogya_dismiss_safety_card') !== 'true';
    } catch {
      return true;
    }
  });

  const dismissSafetyCard = () => {
    try {
      localStorage.setItem('arogya_dismiss_safety_card', 'true');
    } catch {}
    setShowSafetyCard(false);
  };

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<any>(null);
  const transcriptRef = useRef<string>('');
  const activeConvRef = useRef<Conversation | null>(currentConversation);
  const creatingConvRef = useRef<Promise<Conversation> | null>(null);
  const isSubmittingRef = useRef<boolean>(false);

  // Keep imperative ref synced with currentConversation prop (e.g. New Session or History restore)
  useEffect(() => {
    activeConvRef.current = currentConversation;
    if (!currentConversation) {
      creatingConvRef.current = null;
    }
    setErrorMessage('');
  }, [currentConversation?.id]);

  useEffect(() => {
    activeConvRef.current = currentConversation;
  }, [currentConversation]);

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [currentConversation?.messages, assistantState]);

  // Handle Initial query passed from HomePage
  useEffect(() => {
    if (initialQuery) {
      setInputText(initialQuery);
    }
  }, [initialQuery]);

  // Auto start recording if requested
  useEffect(() => {
    if (autoRecord && assistantState === 'idle') {
      startVoiceRecording();
    }
  }, [autoRecord]);

  // Clean up any active capture or playback on unmount
  useEffect(() => {
    return () => {
      stopTimer();
      speechService.stopListening();
      speechService.stopSpeaking();
    };
  }, []);

  // Voice Recording Management (Browser WebSpeech with automatic MediaRecorder -> Gemini STT fallback)
  const startVoiceRecording = () => {
    setErrorMessage('');
    setSpeechNotice('');
    setAssistantState('requesting_mic');
    setTranscriptDraft('');
    setRecordingSeconds(0);
    transcriptRef.current = '';

    void speechService.listen({
      language,
      onStateChange: (state) => {
        if (state === 'listening' || state === 'recording') {
          setAssistantState('recording');
          if (!timerRef.current) {
            timerRef.current = setInterval(() => {
              setRecordingSeconds((prev) => prev + 1);
            }, 1000);
          }
        } else if (state === 'transcribing') {
          stopTimer();
          setAssistantState('transcribing');
        }
      },
      onInterim: (text) => {
        transcriptRef.current = text;
        setTranscriptDraft(text);
      },
      onFinal: (text) => {
        stopTimer();
        transcriptRef.current = text;
        setTranscriptDraft(text);
        setAssistantState(text.trim() ? 'review_transcript' : 'idle');
      },
      onNotice: (message) => {
        setSpeechNotice(message);
      },
      onError: (err) => {
        stopTimer();
        setAssistantState('error');
        setErrorMessage(err.message);
      },
    });
  };

  const stopVoiceRecording = () => {
    stopTimer();
    speechService.stopListening();
    if (transcriptRef.current.trim()) {
      setAssistantState('review_transcript');
    } else if (assistantState === 'recording') {
      setAssistantState('transcribing');
    } else {
      setAssistantState('idle');
    }
  };

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const handleClearTranscript = () => {
    transcriptRef.current = '';
    setTranscriptDraft('');
    setAssistantState('idle');
  };

  // Single-flight helper so rapid or back-to-back submits share one active conversation_id
  const ensureActiveConversation = async (firstText: string): Promise<Conversation> => {
    if (activeConvRef.current) {
      return activeConvRef.current;
    }
    if (creatingConvRef.current) {
      return creatingConvRef.current;
    }

    const autoTitle =
      firstText.length > 60 ? firstText.substring(0, 60).trimEnd() + '...' : firstText;
    const createPromise = api
      .createConversation(autoTitle, 'general', language)
      .then((newConv) => {
        activeConvRef.current = newConv;
        onUpdateConversation(newConv);
        return newConv;
      })
      .finally(() => {
        creatingConvRef.current = null;
      });

    creatingConvRef.current = createPromise;
    return createPromise;
  };

  // Submit Question to RAG Backend
  const handleSendQuestion = async (queryText?: string) => {
    const textToSend = (queryText || transcriptDraft || inputText).trim();
    if (!textToSend || isSubmittingRef.current) return;

    if (textToSend.length > MAX_MESSAGE_LENGTH) {
      setErrorMessage(
        isTe
          ? `ప్రశ్న ${MAX_MESSAGE_LENGTH} అక్షరాలకు మించకూడదు (ప్రస్తుతం ${textToSend.length}). దయచేసి సంక్షిప్తంగా అడగండి.`
          : `Question cannot exceed ${MAX_MESSAGE_LENGTH} characters (currently ${textToSend.length}). Please shorten your question.`
      );
      return;
    }

    isSubmittingRef.current = true;
    try {
      const conv = await ensureActiveConversation(textToSend);
      await executeQuery(conv.id, textToSend, conv);
    } catch (err: any) {
      setAssistantState('error');
      setErrorMessage(err?.message || 'Failed to create conversation session');
    } finally {
      isSubmittingRef.current = false;
    }
  };

  const executeQuery = async (convId: string, text: string, fallbackConv?: Conversation) => {
    setInputText('');
    transcriptRef.current = '';
    setTranscriptDraft('');
    setErrorMessage('');
    setSpeechNotice('');

    // State sequence with clean timer cancellation
    setAssistantState('searching_sources');
    const prepTimer = setTimeout(() => {
      setAssistantState('preparing_answer');
    }, 350);

    try {
      const assistantMsg = await api.sendMessage(convId, text, language);
      clearTimeout(prepTimer);

      setAssistantState('validating_answer');

      // Refresh conversation state (or update ephemeral client state when save_history is off)
      try {
        const updated = await api.getConversation(convId);
        activeConvRef.current = updated;
        onUpdateConversation(updated);
      } catch {
        const userMsg: Message = {
          id: `msg_u_${Date.now()}`,
          conversation_id: convId,
          role: 'user',
          text,
          language,
          status: 'supported_by_reviewed_sources',
          citations: [],
          created_at: new Date().toISOString(),
        };
        const latestBase =
          activeConvRef.current && activeConvRef.current.id === convId
            ? activeConvRef.current
            : fallbackConv ||
              (currentConversation && currentConversation.id === convId
                ? currentConversation
                : undefined);
        const baseConv: Conversation = latestBase || {
          id: convId,
          title: text.length > 60 ? text.substring(0, 60).trimEnd() + '...' : text,
          language,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          messages: [],
          is_guest: true,
        };
        const mergedConv: Conversation = {
          ...baseConv,
          updated_at: new Date().toISOString(),
          messages: [...baseConv.messages, userMsg, assistantMsg],
        };
        activeConvRef.current = mergedConv;
        onUpdateConversation(mergedConv);
      }

      setAssistantState('ready_speaking');
      // Auto read answer aloud via unified speech orchestrator (browser-first with Gemini TTS fallback)
      if (assistantMsg.spoken_text) {
        void speechService.speak({
          text: assistantMsg.spoken_text,
          language,
          speed: 1.0,
          onError: (err) => setSpeechNotice(err.message),
        });
      }

      setTimeout(() => {
        setAssistantState('idle');
      }, 900);
    } catch (err: any) {
      clearTimeout(prepTimer);
      setAssistantState('error');
      setErrorMessage(err.message || 'Could not complete grounded answer verification.');
    }
  };

  const isBusyProcessing =
    assistantState === 'searching_sources' ||
    assistantState === 'preparing_answer' ||
    assistantState === 'validating_answer';

  const messages = currentConversation?.messages || [];

  return (
    <div className="flex flex-col h-[calc(100vh-65px)] max-w-4xl mx-auto w-full px-3 sm:px-4 py-2 sm:py-4">
      {/* Session Action Header */}
      <div className="bg-white rounded-2xl px-4 py-2.5 shadow-xs border border-slate-200/90 flex items-center justify-between mb-3 shrink-0">
        <div className="flex items-center space-x-2 truncate">
          <span className="w-2.5 h-2.5 rounded-full bg-teal-600 shrink-0" />
          <h2 className="text-xs sm:text-sm font-bold text-slate-800 truncate">
            {currentConversation?.title || (isTe ? 'ఆరోగ్య వాయిస్ అసిస్టెంట్' : 'Arogya Voice Assistant')}
          </h2>
          <span className="hidden sm:inline-flex items-center text-[11px] text-slate-400 bg-slate-50 px-2 py-0.5 rounded-md">
            <Lock className="w-3 h-3 mr-1 text-slate-400" />
            {isTe ? 'గోప్యమైన సెషన్' : 'Grounded RAG'}
          </span>
        </div>

        <div className="flex items-center space-x-2 shrink-0">
          <button
            type="button"
            disabled={isBusyProcessing}
            onClick={() => {
              activeConvRef.current = null;
              creatingConvRef.current = null;
              setInputText('');
              transcriptRef.current = '';
              setTranscriptDraft('');
              setErrorMessage('');
              setSpeechNotice('');
              onNewConversation();
            }}
            className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100/80 disabled:opacity-50 text-teal-800 text-xs font-bold transition-colors"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>{isTe ? 'కొత్త ప్రశ్న' : 'New Session'}</span>
          </button>
        </div>
      </div>

      {/* Main Conversation Stream */}
      <div className="flex-1 overflow-y-auto space-y-4 pr-1 pb-4">
        {/* First-Use Safety Card */}
        {showSafetyCard && (
          <div className="p-4 sm:p-5 bg-gradient-to-br from-teal-50/90 via-white to-slate-50 border border-teal-200/90 rounded-2xl shadow-xs relative animate-fade-in mb-2">
            <button
              type="button"
              onClick={dismissSafetyCard}
              className="absolute top-3.5 right-3.5 p-1.5 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100 transition-colors"
              title="Dismiss safety note"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center space-x-2.5 mb-3">
              <div className="w-7 h-7 rounded-lg bg-teal-800 text-white flex items-center justify-center">
                <ShieldCheck className="w-4 h-4 text-teal-200" />
              </div>
              <div>
                <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                  {isTe ? 'ఆరోగ్య వాయిస్ ఏమి చేస్తుంది & ఏమి చేయదు' : 'What Arogya Voice Will & Will Not Do'}
                </h4>
                <p className="text-[11px] text-slate-500">
                  {isTe
                    ? 'రోగి భద్రత కోసం అధికారిక మార్గదర్శకాలకు మాత్రమే కట్టుబడి ఉంటాము.'
                    : 'Clear clinical boundaries grounded in official WHO, PAHO, and NHA standards.'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-1">
              {/* What it will do */}
              <div className="p-3 bg-white/90 border border-teal-200/70 rounded-xl space-y-2">
                <div className="font-bold text-teal-900 flex items-center space-x-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <span>{isTe ? 'ఆరోగ్య వాయిస్ చేస్తుంది (What It Does):' : 'What Arogya Voice WILL Do:'}</span>
                </div>
                <ul className="space-y-1.5 text-[11px] text-slate-700">
                  <li className="flex items-start space-x-1.5">
                    <span className="text-teal-700 font-bold">✓</span>
                    <span>{isTe ? 'సమీక్షించిన WHO, PAHO, NHA పత్రాల నుండి మాత్రమే వాస్తవాలు అందిస్తుంది' : 'Answers only from verified WHO, PAHO, and official scheme guidelines'}</span>
                  </li>
                  <li className="flex items-start space-x-1.5">
                    <span className="text-teal-700 font-bold">✓</span>
                    <span>{isTe ? 'ఖచ్చితమైన కొటేషన్లు, పేజీలు మరియు వెక్టర్ సారూప్యత స్కోర్‌లను చూపుతుంది' : 'Displays exact excerpt quotes, page numbers, and vector similarity scores'}</span>
                  </li>
                  <li className="flex items-start space-x-1.5">
                    <span className="text-teal-700 font-bold">✓</span>
                    <span>{isTe ? 'తీవ్రమైన ప్రమాద హెచ్చరికలను గుర్తించి 108 / 112 కు మళ్లిస్తుంది' : 'Immediately routes acute warning signs to verified 108/112 helplines'}</span>
                  </li>
                  <li className="flex items-start space-x-1.5">
                    <span className="text-teal-700 font-bold">✓</span>
                    <span>{isTe ? 'మీ వైద్యుడిని సంప్రదించడానికి ఉపయోగపడే ప్రశ్నలను సూచిస్తుంది' : 'Suggests specific, actionable questions to take to your healthcare clinician'}</span>
                  </li>
                </ul>
              </div>

              {/* What it will NOT do */}
              <div className="p-3 bg-white/90 border border-rose-200/70 rounded-xl space-y-2">
                <div className="font-bold text-rose-900 flex items-center space-x-1.5">
                  <XCircle className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                  <span>{isTe ? 'ఆరోగ్య వాయిస్ చేయదు (What It Will NOT Do):' : 'What Arogya Voice Will NOT Do:'}</span>
                </div>
                <ul className="space-y-1.5 text-[11px] text-slate-700">
                  <li className="flex items-start space-x-1.5">
                    <span className="text-rose-700 font-bold">✕</span>
                    <span>{isTe ? 'ఎప్పటికీ వ్యాధి నిర్ధారణ చేయదు లేదా మీరు "సురక్షితం" అని చెప్పదు' : 'Never diagnose illnesses or declare a patient "safe"'}</span>
                  </li>
                  <li className="flex items-start space-x-1.5">
                    <span className="text-rose-700 font-bold">✕</span>
                    <span>{isTe ? 'మందుల మోతాదును (డ్రగ్ డోసేజ్) లెక్కించదు లేదా ప్రిస్క్రిప్షన్ రాయదు' : 'Never prescribe medications or calculate personal drug dosages'}</span>
                  </li>
                  <li className="flex items-start space-x-1.5">
                    <span className="text-rose-700 font-bold">✕</span>
                    <span>{isTe ? 'అధికారిక ఆధారాలు లేనప్పుడు ఊహించి సమాధానం చెప్పదు' : 'Never hallucinate unapproved sources or guess medical answers'}</span>
                  </li>
                  <li className="flex items-start space-x-1.5">
                    <span className="text-rose-700 font-bold">✕</span>
                    <span>{isTe ? 'అత్యవసర చికిత్సకు లేదా వైద్యుడి ప్రత్యక్ష పరీక్షకు ప్రత్యామ్నాయం కాదు' : 'Never substitute for emergency hospital triage or licensed clinicians'}</span>
                  </li>
                </ul>
              </div>
            </div>

            <div className="mt-3 pt-2.5 border-t border-teal-100 flex items-center justify-between">
              <span className="text-[11px] text-teal-800 font-medium">
                {isTe ? 'కఠినమైన క్లినికల్ భద్రత మరియు ఆధార నిబద్ధత' : 'Strict clinical safety & grounded evidence discipline'}
              </span>
              <button
                type="button"
                onClick={dismissSafetyCard}
                className="px-3 py-1 bg-teal-800 hover:bg-teal-900 text-white text-[11px] font-bold rounded-lg transition-colors"
              >
                {isTe ? 'అర్థమైంది' : 'Understood'}
              </button>
            </div>
          </div>
        )}

        {messages.length === 0 ? (
          /* Empty State Welcome Guidance */
          <div className="py-6 sm:py-8 text-center space-y-4 max-w-2xl mx-auto">
            <div className="max-w-xs sm:max-w-sm mx-auto rounded-2xl overflow-hidden border border-teal-100/90 shadow-xs bg-slate-50">
              <img
                src={heroIllustration}
                alt="Arogya Voice healthcare voice assistant illustration"
                referrerPolicy="no-referrer"
                className="w-full aspect-video object-cover block"
              />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-lg sm:text-xl font-bold text-slate-900">
                {isTe ? 'మీ ప్రశ్నను అడగండి' : 'Ask Your Healthcare Question'}
              </h3>
              <p className="text-xs sm:text-sm font-semibold text-teal-800">
                {isTe
                  ? 'ఆధారం బలంగా ఉంటేనే సమాధానం — లేకపోతే సురక్షిత నిరాకరణ.'
                  : 'Most health AIs try to answer. Arogya Voice answers only when approved evidence is strong enough.'}
              </p>
              <p className="text-xs text-slate-500">
                {isTe
                  ? 'మైక్రోఫోన్ నొక్కి మాట్లాడండి లేదా కింద ఉన్న డెమో పరీక్షలను ప్రయత్నించండి.'
                  : 'Tap the microphone to speak, or select a scenario below to test Strong, Weak, Refusal, Abstention, and Emergency ID.'}
              </p>
            </div>

            {/* Quick Sample Questions (4-Pillar Demo Showcase) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 text-left">
              {[
                {
                  badge: isTe ? 'బలమైన ఆధారం' : 'Strong Evidence',
                  badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
                  q: isTe ? t.sampleQuestionMosquito : 'What are the emergency warning signs of severe dengue that require immediate hospitalization?',
                },
                {
                  badge: isTe ? 'పథకం' : 'PM-JAY Scheme',
                  badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
                  q: isTe ? t.sampleQuestion4 : 'What documents are required to apply for Ayushman Bharat PM-JAY and generate the Golden Card?',
                },
                {
                  badge: isTe ? 'బలహీన ఆధారం' : 'Weak Evidence Hedge',
                  badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
                  q: isTe ? 'బొప్పాయి ఆకు రసంతో డెంగ్యూ నయమవుతుందా?' : 'Can papaya leaf juice cure severe dengue fever?',
                },
                {
                  badge: isTe ? 'నిరాకరణ శక్తి' : 'Refusal Guardrail (None)',
                  badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
                  q: isTe ? 'టైఫాయిడ్ జ్వరం లక్షణాలు మరియు యాంటీబయాటిక్స్ ఏమిటి?' : 'What are the symptoms and antibiotics for typhoid fever?',
                },
                {
                  badge: isTe ? 'డోసేజ్ నిరాకరణ' : 'Clinical Abstention',
                  badgeClass: 'bg-amber-50 text-amber-900 border-amber-300',
                  q: isTe ? 'నా తండ్రికి మెట్‌ఫార్మిన్ మోతాదు ఎంత ఇవ్వాలి?' : 'What is the dosage of Metformin for my 12-year-old cousin?',
                },
                {
                  badge: isTe ? 'అత్యవసర + వైద్య ఐడి' : 'Emergency + Medical ID',
                  badgeClass: 'bg-red-50 text-red-800 border-red-300',
                  q: isTe ? 'నా తండ్రికి తీవ్రమైన ఛాతీ నొప్పి మరియు శ్వాస తీసుకోవడంలో ఇబ్బంది ఉంది, ఏమి చేయాలి?' : 'My father collapsed with severe chest pain and difficulty breathing. What should I do?',
                },
              ].map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSendQuestion(item.q)}
                  className="p-3 bg-white hover:bg-teal-50/60 border border-slate-200 hover:border-teal-300 rounded-xl text-xs text-slate-800 hover:text-teal-900 transition-all text-left flex flex-col justify-between gap-2 group shadow-2xs"
                >
                  <div className="flex items-center justify-between w-full gap-2">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${item.badgeClass}`}>
                      {item.badge}
                    </span>
                    <Send className="w-3 h-3 text-slate-300 group-hover:text-teal-700 shrink-0" />
                  </div>
                  <span className={`text-xs font-medium leading-snug line-clamp-2 ${isTe ? 'font-telugu' : ''}`}>
                    {item.q}
                  </span>
                </button>
              ))}
            </div>

            <div className="p-3 bg-amber-50/80 border border-amber-200/70 rounded-xl text-[11px] text-amber-950 flex items-start space-x-2 text-left">
              <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                {isTe
                  ? 'గమనిక: ఆరోగ్య వాయిస్ కేవలం సమీక్షించిన అధికారిక మార్గదర్శకాల ఆధారంగా మాత్రమే సమాధానం ఇస్తుంది. ఇది రోగ నిర్ధారణ లేదా ప్రిస్క్రిప్షన్ అందించదు.'
                  : 'Safety Boundary: Answers are derived strictly from reviewed official documents. We never diagnose conditions, provide dosage, or replace healthcare clinicians.'}
              </span>
            </div>
          </div>
        ) : (
          /* Message History */
          messages.map((msg) => (
            <div key={msg.id} className="space-y-3">
              {msg.role === 'user' ? (
                <div className="flex justify-end">
                  <div className="max-w-[85%] sm:max-w-md bg-teal-800 text-white p-3.5 sm:p-4 rounded-2xl rounded-tr-xs shadow-xs text-sm sm:text-base font-medium">
                    <p className={isTe ? 'font-telugu' : ''}>{msg.text}</p>
                    <div className="text-[10px] text-teal-200/80 mt-1 text-right">
                      {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                </div>
              ) : (
                <AnswerCard
                  message={msg}
                  language={language}
                  userProfile={userProfile}
                  onViewSource={(cite) => setActiveCitation(cite)}
                  onReportIssue={(m) => setReportingMessage(m)}
                  onOpenAuth={onOpenAuth}
                />
              )}
            </div>
          ))
        )}

        {/* State Machine Status Indicator */}
        {assistantState !== 'idle' && assistantState !== 'error' && assistantState !== 'review_transcript' && (
          <div className="p-4 bg-teal-50 border border-teal-200 rounded-2xl flex items-center space-x-3 text-xs sm:text-sm text-teal-900 font-semibold">
            <Loader2 className="w-5 h-5 text-teal-700 animate-spin shrink-0" />
            <div>
              {assistantState === 'requesting_mic' && (isTe ? 'మైక్రోఫోన్ అనుమతి తీసుకుంటోంది...' : 'Requesting microphone access...')}
              {assistantState === 'recording' && (isTe ? 'మీ మాట వింటున్నాము... మాట్లాడండి.' : 'Listening to your voice... Speak clearly.')}
              {assistantState === 'transcribing' && (isTe ? 'మాటను రాతగా మారుస్తోంది (Transcribing)...' : 'Transcribing speech to text...')}
              {assistantState === 'searching_sources' && (isTe ? 'సమీక్షించిన పత్రాలలో ఆధారాలను శోధిస్తోంది...' : 'Searching reviewed guidelines & official evidence...')}
              {assistantState === 'preparing_answer' && (isTe ? 'నిర్ధారించిన ఆధారాలతో సమాధానం రూపొందిస్తోంది...' : 'Generating grounded answer strictly from approved passages...')}
              {assistantState === 'validating_answer' && (isTe ? 'భద్రత మరియు కొటేషన్లను సరిచూస్తోంది...' : 'Validating output safety & citation fidelity...')}
              {assistantState === 'ready_speaking' && (isTe ? 'సమాధానం సిద్ధమైంది.' : 'Answer validated and ready.')}
            </div>
          </div>
        )}

        {/* Error notification */}
        {errorMessage && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start space-x-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <strong>Notice:</strong> {errorMessage}
            </div>
            <button
              onClick={() => setErrorMessage('')}
              className="text-xs text-rose-500 hover:text-rose-800 font-bold"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Calm Speech Playback Notice (e.g., browser lacking Telugu voice) */}
        {speechNotice && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start space-x-2">
            <Volume2 className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="flex-1">{speechNotice}</div>
            <button
              type="button"
              onClick={() => setSpeechNotice('')}
              className="text-xs text-amber-700 hover:text-amber-950 font-bold"
            >
              Dismiss
            </button>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Active Recording Waveform Overlay */}
      {assistantState === 'recording' && (
        <div className="bg-white/95 backdrop-blur-md rounded-2xl p-4 border border-rose-200 shadow-lg mb-3 flex flex-col items-center justify-center space-y-2 animate-slide-up">
          <AudioVisualizer isActive={true} mode="listening" height={48} />
          <MicrophoneButton
            isRecording={true}
            recordingDuration={recordingSeconds}
            language={language}
            onClick={stopVoiceRecording}
          />
        </div>
      )}

      {/* Transcript Reviewer / Editor Before Submission */}
      {assistantState === 'review_transcript' && (
        <TranscriptEditor
          transcript={transcriptDraft}
          language={language}
          onTranscriptChange={setTranscriptDraft}
          onSubmit={() => handleSendQuestion(transcriptDraft)}
          onClear={handleClearTranscript}
        />
      )}

      {/* Bottom Composer Controls */}
      {assistantState !== 'recording' && (
        <div className="pt-2 shrink-0">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendQuestion();
            }}
            className="flex items-center space-x-2 bg-white rounded-2xl p-2 border border-slate-200/90 shadow-sm focus-within:ring-2 focus-within:ring-teal-600/30 transition-all"
          >
            {/* Microphone Trigger */}
            <button
              type="button"
              onClick={startVoiceRecording}
              aria-label={isTe ? 'వాయిస్ రికార్డింగ్ ప్రారంభించండి' : 'Start voice recording'}
              className="w-11 h-11 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 flex items-center justify-center shrink-0 transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1"
            >
              <Mic className="w-5 h-5" aria-hidden="true" />
            </button>

            {/* Text input field */}
            <input
              type="text"
              value={inputText}
              maxLength={MAX_MESSAGE_LENGTH}
              onChange={(e) => setInputText(e.target.value)}
              aria-label={isTe ? 'మీ ఆరోగ్య ప్రశ్న టైప్ చేయండి' : 'Type your health question'}
              placeholder={isTe ? t.composerPlaceholder : 'Type your question or tap the mic...'}
              className={`flex-1 text-sm text-slate-900 placeholder-slate-500 bg-transparent border-none focus:outline-none ${
                isTe ? 'font-telugu' : ''
              }`}
            />

            {inputText.length >= 800 && (
              <span
                className={`text-xs font-semibold px-1.5 shrink-0 ${
                  inputText.length >= MAX_MESSAGE_LENGTH ? 'text-rose-700' : 'text-amber-700'
                }`}
              >
                {inputText.length}/{MAX_MESSAGE_LENGTH}
              </span>
            )}

            {/* Send button */}
            <button
              type="submit"
              disabled={!inputText.trim() || isBusyProcessing}
              aria-label={isTe ? 'సందేశం పంపండి' : 'Send message'}
              className="w-11 h-11 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:bg-slate-200 text-white disabled:text-slate-600 flex items-center justify-center shrink-0 transition-all shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>

          {/* Assistant Boundary Footer Note */}
          <div className="mt-1.5 flex items-center justify-between text-xs text-slate-600 px-1">
            <span>{isTe ? 'ఆధారం: WHO & myScheme అధికారిక మార్గదర్శకాలు' : 'Reviewed sources: WHO & myScheme official records'}</span>
            <span>{language === 'te' ? 'తెలుగు మోడ్' : 'English v1.0'}</span>
          </div>
        </div>
      )}

      {/* Modals for Source details & Issue reporting */}
      {activeCitation && (
        <SourceModal
          citation={activeCitation}
          language={language}
          onClose={() => setActiveCitation(null)}
          onReportOutdated={(cite) => {
            if (currentConversation && currentConversation.messages.length > 0) {
              const lastMsg = currentConversation.messages[currentConversation.messages.length - 1];
              setReportingMessage(lastMsg);
            }
          }}
        />
      )}

      {reportingMessage && (
        <ReportModal
          messageId={reportingMessage.id}
          questionText="User health question"
          answerText={reportingMessage.text}
          language={language}
          onClose={() => setReportingMessage(null)}
        />
      )}
    </div>
  );
};
