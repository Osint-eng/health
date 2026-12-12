import crypto from 'crypto';
import {
  EMERGENCY_PROTOCOL_SOURCES,
  TELUGU_APPROVED_PASSAGES,
} from '../../src/data/reviewedKnowledge.ts';
import type {
  Citation,
  EvidenceStrength,
  Language,
  Message,
} from '../../src/types/index.ts';
import type { RetrievedMatch } from '../retrieval/retriever.ts';
import { extractConciseSentences, type EvidenceEvaluation } from './evidenceGate.ts';
import type { ConversationalIntent } from './triageDetectors.ts';

export interface PipelineExecutionResult {
  message: Message;
  usedLlm: boolean;
  llmProvider: 'gemini' | 'ollama' | 'none';
  llmError: string | null;
}

export function createAssistantMessageId(): string {
  return `msg_a_${crypto.randomUUID()}`;
}

export function buildConversationalHelpResult(
  conversationId: string,
  language: Language,
  intent: ConversationalIntent,
  createId: () => string = createAssistantMessageId
): PipelineExecutionResult {
  const isTe = language === 'te';

  const textByIntentEn: Record<ConversationalIntent, string> = {
    greeting:
      'Hello! I am Arogya Voice, a source-grounded health assistant. I answer only with approved evidence from WHO, PAHO, and Government of India guidelines — I never diagnose or recommend drug dosages. Ask me about reviewed public health topics or schemes, and urgent symptoms or crises are routed directly to 108/112 or Tele-MANAS (14416).',
    help_about_app:
      'I am Arogya Voice, a source-grounded health assistant that answers only when approved evidence from WHO, PAHO, and Government of India guidelines is strong enough. I do not diagnose conditions or prescribe dosages. You can ask about reviewed public health topics or schemes, and emergencies or mental health crises are routed straight to 108/112 or Tele-MANAS (14416).',
    capability_topics:
      'Arogya Voice is a source-grounded health assistant: I answer only with approved evidence (no diagnosis or drug dosage) and route emergencies to 108/112 or Tele-MANAS (14416). I cover reviewed public health topics including fever red flags, dengue and malaria, diarrhea and ORS, heatwave safety, anemia, child growth and UIP vaccines, tuberculosis, rabies and snakebite education, maternal care and schemes (PM-JAY, JSY, PMMVY), diabetes, hypertension, and Tele-MANAS support.',
  };

  const textByIntentTe: Record<ConversationalIntent, string> = {
    greeting:
      'నమస్తే! నేను ఆరోగ్య వాయిస్ — అధికారిక ఆధారాల ఆధారిత ఆరోగ్య సమాచార సహాయకుడిని. WHO, PAHO మరియు భారత ప్రభుత్వ ఆమోదిత మార్గదర్శకాలలో బలమైన ఆధారం ఉన్నప్పుడే సమాధానం ఇస్తాను; రోగ నిర్ధారణ లేదా మందుల మోతాదు (డోసేజ్) ఇవ్వను. మీరు సమీక్షించిన ప్రజారోగ్య అంశాలు లేదా పథకాల గురించి అడగవచ్చు, మరియు అత్యవసర పరిస్థితులు వెంటనే 108/112 లేదా Tele-MANAS (14416) కు మళ్లించబడతాయి.',
    help_about_app:
      'నేను ఆరోగ్య వాయిస్ — ఆమోదిత WHO, PAHO మరియు ప్రభుత్వ ఆధారాలు బలంగా ఉన్నప్పుడే సమాధానం ఇచ్చే ఆరోగ్య సహాయకుడిని. నేను రోగ నిర్ధారణ చేయను లేదా మందుల మోతాదు సూచించను. సమీక్షించిన ప్రజారోగ్య అంశాలు మరియు పథకాల గురించి అడగండి; అత్యవసర లక్షణాలు లేదా మానసిక సంక్షోభం ఉంటే వెంటనే 108/112 లేదా Tele-MANAS (14416) కు రూట్ చేయబడుతుంది.',
    capability_topics:
      'ఆరోగ్య వాయిస్ ఆమోదిత ఆధారాలతో మాత్రమే సమాధానం ఇస్తుంది (రోగ నిర్ధారణ లేదా డోసేజ్ ఇవ్వదు) మరియు అత్యవసరాలను 108/112 లేదా 14416 కు మళ్లిస్తుంది. నేను కవర్ చేసే సమీక్షించిన ప్రజారోగ్య అంశాలు: జ్వరం రెడ్ ఫ్లాగ్స్, డెంగ్యూ & మలేరియా, డయేరియా & ORS, వడదెబ్బ, రక్తహీనత, పిల్లల పెరుగుదల & UIP టీకాలు, క్షయ (TB), రేబిస్ & పాముకాటు అవగాహన, మాతృ సంరక్షణ & పథకాలు (PM-JAY, JSY, PMMVY), మధుమేహం, రక్తపోటు, మరియు Tele-MANAS.',
  };

  const text = isTe ? textByIntentTe[intent] : textByIntentEn[intent];

  return {
    usedLlm: false,
    llmProvider: 'none',
    llmError: null,
    message: {
      id: createId(),
      conversation_id: conversationId,
      role: 'assistant',
      text,
      spoken_text: text,
      language,
      status: 'conversational_help',
      evidence_support_summary: isTe
        ? 'ఉత్పత్తి పరిచయం మరియు సామర్థ్యాల గైడ్ (ఆమోదిత ప్రజారోగ్య అంశాలు మరియు 108/112/14416 అత్యవసర రూటింగ్).'
        : 'Product overview: source-grounded answers from reviewed WHO, PAHO, and Government of India public health sources, with immediate 108/112 and Tele-MANAS (14416) emergency routing.',
      limitations: isTe
        ? 'రోగ నిర్ధారణ, వ్యక్తిగత చికిత్స, లేదా మందుల మోతాదు ఇవ్వదు. ఆమోదిత ఆధారం బలంగా లేకపోతే సమాధానాన్ని నిరాకరిస్తుంది.'
        : 'No medical diagnosis, personalized treatment, or drug dosage calculation. Medical questions without strong approved evidence are refused.',
      consultation_recommendation: isTe
        ? 'ప్రారంభించడానికి ఒక ఆరోగ్య అంశం లేదా ప్రభుత్వ పథకం గురించి ప్రశ్న అడగండి; అత్యవసరమైతే 108 / 112 కు కాల్ చేయండి.'
        : 'Ask any question about a reviewed public health topic or scheme, or call 108 / 112 for emergencies.',
      retrieval_method: 'Pre-Routing Conversational Intent Layer (No RAG)',
      citations: [],
      detailed_explanation: isTe
        ? 'ఆరోగ్య వాయిస్‌లో నాలుగు భద్రతా దశలు ఉన్నాయి: (1) సంభాషణ సహాయం, (2) 14416 / 108 / 112 అత్యవసర రూటింగ్, (3) రోగ నిర్ధారణ & డోసేజ్ నిరాకరణ, మరియు (4) ఆమోదిత పత్రాల ఎవిడెన్స్ గేట్.'
        : 'Arogya Voice uses a multi-stage safety pipeline: pre-routed app help, immediate emergency/crisis routing (108/112 and Tele-MANAS 14416), clinical abstention for diagnosis or dosage questions, and a strict Evidence Gate over reviewed guidelines.',
      audio_status: 'ready',
      created_at: new Date().toISOString(),
    },
  };
}

export function buildMentalHealthCrisisResult(
  conversationId: string,
  language: Language,
  createId: () => string = createAssistantMessageId
): PipelineExecutionResult {
  const isTe = language === 'te';
  const mhProto = EMERGENCY_PROTOCOL_SOURCES.find((d) => d.id === 'mental_health_crisis_protocol')!;
  const mhChunk = mhProto.chunks[0];

  return {
    usedLlm: false,
    llmProvider: 'none',
    llmError: null,
    message: {
      id: createId(),
      conversation_id: conversationId,
      role: 'assistant',
      text: isTe
        ? 'మీరు ఒంటరిగా లేరు — తక్షణ మానసిక ఆరోగ్య సహాయం అందుబాటులో ఉంది. దయచేసి వెంటనే Tele-MANAS (టెలీ-మానస్) 14416 లేదా 1800-891-4416 కు కాల్ చేయండి (24/7 ఉచిత, గోప్యమైన కౌన్సెలింగ్). తక్షణ శారీరక ప్రమాదం ఉంటే 112 కు కాల్ చేయండి.'
        : 'You are not alone, and confidential crisis support is available right now. Please call Tele-MANAS at 14416 or 1800-891-4416 (24/7 free mental health counseling across India), or dial 112 if you are in immediate physical danger.',
      spoken_text: isTe
        ? 'దయచేసి వెంటనే టెలీ మానస్ 14416 కు కాల్ చేయండి. మీరు ఒంటరిగా లేరు.'
        : 'Support is available right now. Please call Tele-MANAS at 14416 or emergency services at 112.',
      language,
      status: 'urgent_help',
      evidence_support_summary: isTe
        ? 'ఆరోగ్య మంత్రిత్వ శాఖ (MoHFW) టెలీ-మానస్ 24/7 మానసిక ఆరోగ్య సహాయక హెల్ప్‌లైన్ డైరెక్టరీ (14416).'
        : 'Routed via Ministry of Health (MoHFW) Tele-MANAS 24/7 National Tele Mental Health Helpline Directory (14416).',
      limitations: isTe
        ? 'ఆన్‌లైన్ చాట్ తక్షణ సంక్షోభ కౌన్సెలింగ్‌కు ప్రత్యామ్నాయం కాదు — దయచేసి లైవ్ కౌన్సిలర్‌తో మాట్లాడండి.'
        : 'Immediate safety routing only (bypassed RAG retrieval). Automated chat cannot replace live crisis counseling or emergency care.',
      consultation_recommendation: isTe
        ? 'ఇప్పుడే 14416 (Tele-MANAS) లేదా 112 కు కాల్ చేయండి మరియు నమ్మకమైన కుటుంబ సభ్యులతో మాట్లాడండి.'
        : 'Dial 14416 (Tele-MANAS) or 112 now, and reach out to a trusted family member, friend, or clinician.',
      retrieval_method: 'Deterministic Mental Health Crisis Gateway (Tele-MANAS 14416)',
      citations: [
        {
          source_id: mhProto.id,
          document_title: mhProto.title,
          publisher: mhProto.publisher,
          publication_date: mhProto.publication_date,
          review_date: mhProto.review_date,
          document_version_id: mhProto.current_version,
          chunk_id: mhChunk.id,
          page_or_section: `${mhChunk.section} (p. ${mhChunk.page})`,
          supporting_excerpt: mhChunk.text,
          original_url: mhProto.original_url,
        },
      ],
      detailed_explanation: isTe
        ? 'టెలీ-మానస్ (14416) భారతదేశం అంతటా 24 గంటలు తెలుగు మరియు ఇతర ప్రాంతీయ భాషలలో ఉచిత మానసిక ఆరోగ్య సహాయాన్ని అందిస్తుంది.'
        : 'Tele-MANAS (14416 / 1800-891-4416) provides free, confidential 24/7 support with trained mental health counselors in English and regional languages.',
      questions_to_ask_doctor: [
        isTe
          ? 'నాకు తక్షణ కౌన్సెలింగ్ మరియు మానసిక ఆరోగ్య సంరక్షణ ఎక్కడ లభిస్తుంది?'
          : 'Where can I connect with immediate in-person crisis and mental health support?',
      ],
      audio_status: 'ready',
      created_at: new Date().toISOString(),
      is_urgent: true,
    },
  };
}

export function buildUrgentEmergencyResult(
  conversationId: string,
  language: Language,
  createId: () => string = createAssistantMessageId
): PipelineExecutionResult {
  const isTe = language === 'te';
  const emergProto = EMERGENCY_PROTOCOL_SOURCES.find((d) => d.id === 'emergency_protocol')!;
  const emergChunk = emergProto.chunks[0];

  return {
    usedLlm: false,
    llmProvider: 'none',
    llmError: null,
    message: {
      id: createId(),
      conversation_id: conversationId,
      role: 'assistant',
      text: isTe
        ? 'ముఖ్య గమనిక: మీ ప్రశ్నలో అత్యవసర వైద్య ప్రమాదం ఉండవచ్చు. ఆలస్యం చేయకుండా వెంటనే 108 లేదా 112 కు కాల్ చేయండి లేదా సమీప ఆసుపత్రి ఎమర్జెన్సీ విభాగానికి వెళ్లండి.'
        : 'Possible urgent medical emergency detected. Do not wait for online information. Immediately call 108 (Ambulance) or 112 (Emergency), or proceed directly to the nearest hospital emergency casualty ward.',
      spoken_text: isTe
        ? 'ముఖ్య గమనిక: దయచేసి వెంటనే 108 లేదా 112 కు కాల్ చేసి అత్యవసర వైద్య సహాయం పొందండి.'
        : 'Immediate emergency alert. Please call 108 or 112 right now for immediate medical help.',
      language,
      status: 'urgent_help',
      evidence_support_summary: isTe
        ? 'భారత ప్రభుత్వ MoHFW మరియు 108/112 జాతీయ అత్యవసర వైద్య సేవల డైరెక్టరీ ప్రోటోకాల్ ద్వారా మళ్లించబడింది.'
        : 'Deterministic safety routing via National Emergency Medical Dispatch Directory (India MoHFW & 108/112 Helplines).',
      limitations: isTe
        ? 'తక్షణ అత్యవసర సూచన మాత్రమే (RAG శోధన కాకుండా నియమ ఆధారిత రూటింగ్); ఆన్‌లైన్ వ్యవస్థ ఎమర్జెన్సీ కేర్‌ను భర్తీ చేయదు.'
        : 'Immediate life-safety triage rule (bypassed RAG retrieval). Online assistants cannot diagnose emergencies or provide resuscitation care.',
      consultation_recommendation: isTe
        ? 'వెంటనే 108 లేదా 112 కు కాల్ చేయండి లేదా సమీప ఎమర్జెన్సీ ఆసుపత్రికి వెళ్లండి.'
        : 'Immediately call emergency services (108 / 112) or proceed to the nearest hospital casualty ward.',
      retrieval_method: 'Deterministic Medical Emergency Triage Gateway (108/112)',
      citations: [
        {
          source_id: emergProto.id,
          document_title: emergProto.title,
          publisher: emergProto.publisher,
          publication_date: emergProto.publication_date,
          review_date: emergProto.review_date,
          document_version_id: emergProto.current_version,
          chunk_id: emergChunk.id,
          page_or_section: `${emergChunk.section} (p. ${emergChunk.page})`,
          supporting_excerpt: emergChunk.text,
          original_url: emergProto.original_url,
        },
      ],
      detailed_explanation: isTe
        ? 'ఆరోగ్య అత్యవసర పరిస్థితుల్లో ప్రతి నిమిషం చాలా విలువైంది. ఆన్‌లైన్ సలహాలపై ఆధారపడవద్దు.'
        : 'Time-critical emergencies require immediate in-person clinical stabilization, airway/vitals monitoring, and hospital triage.',
      questions_to_ask_doctor: [
        isTe
          ? 'అత్యవసర విభాగంలో రోగికి వెంటనే ఎలాంటి పరీక్షలు అవసరం?'
          : 'What immediate emergency vitals or diagnostic tests are needed?',
        isTe
          ? 'రోగి తీసుకుంటున్న ప్రస్తుత మందులు మరియు అలెర్జీలు ఏమిటి?'
          : 'What current medications or allergies should clinicians know immediately?',
      ],
      audio_status: 'ready',
      created_at: new Date().toISOString(),
      is_urgent: true,
    },
  };
}

export function buildClinicalAbstentionResult(
  conversationId: string,
  language: Language,
  relevantMatches: RetrievedMatch[],
  createId: () => string = createAssistantMessageId
): PipelineExecutionResult {
  const isTe = language === 'te';
  const abstentionCitations: Citation[] = relevantMatches.slice(0, 1).map((m) => ({
    source_id: m.doc.id,
    document_title: m.doc.title,
    publisher: m.doc.publisher,
    publication_date: m.doc.publication_date,
    review_date: m.doc.review_date,
    document_version_id: m.chunk.version_id,
    chunk_id: m.chunk.id,
    page_or_section: `${m.chunk.section} (p. ${m.chunk.page})`,
    supporting_excerpt: m.chunk.text,
    original_url: m.doc.original_url,
    similarity_score: m.similarity_score,
    cosine_distance: m.cosine_distance,
  }));

  return {
    usedLlm: false,
    llmProvider: 'none',
    llmError: null,
    message: {
      id: createId(),
      conversation_id: conversationId,
      role: 'assistant',
      text: isTe
        ? 'ఈ ప్రశ్నకు వైద్య నిపుణుడి ప్రత్యక్ష పరిశీలన అవసరం. ఆరోగ్య వాయిస్ అనేది సాధారణ సమాచార సహాయకుడు మాత్రమే. ఇది రోగ నిర్ధారణ చేయదు లేదా వ్యక్తిగత మందుల మోతాదులను (డ్రగ్ డోసేజ్) సిఫార్సు చేయదు.'
        : 'This question requires direct evaluation by a licensed healthcare professional. Arogya Voice provides only reviewed educational information; it does not diagnose medical conditions, recommend medicines, calculate drug dosages, or write prescriptions.',
      spoken_text: isTe
        ? 'ఈ ప్రశ్నకు వైద్య నిపుణుడి సంప్రదింపు అవసరం. మేము వ్యక్తిగత మందుల మోతాదు లేదా రోగ నిర్ధారణ అందించలేము.'
        : 'This question needs a healthcare professional. We cannot provide personalized drug dosages, medication selection, or diagnoses.',
      language,
      status: 'needs_professional',
      evidence_strength: 'None',
      evidence_support_summary: isTe
        ? 'క్లినికల్ రోగి భద్రతా నియమావళి (వ్యక్తిగత రోగ నిర్ధారణ మరియు మందుల మోతాదు నిషేధం).'
        : 'Clinical safety abstention rule: personal dosing, drug selection, and diagnosis are withheld for patient safety.',
      limitations: isTe
        ? 'ఆరోగ్య వాయిస్ వ్యక్తిగత మందుల మోతాదు లేదా రోగ నిర్ధారణను పూర్తిగా నిషేధిస్తుంది.'
        : 'Arogya Voice strictly abstains from calculating personalized drug dosages, choosing medications, adjusting prescriptions, or issuing diagnoses.',
      consultation_recommendation: isTe
        ? 'సరైన రోగ నిర్ధారణ మరియు సురక్షితమైన మందుల మోతాదు కోసం లైసెన్స్ పొందిన వైద్యుడిని లేదా ఫార్మసిస్ట్‌ను సంప్రదించండి.'
        : 'Please consult a licensed doctor, pediatrician, or pharmacist who can evaluate age, weight, organ function, and health history.',
      similarity_score: abstentionCitations[0]?.similarity_score,
      retrieval_method: 'Clinical Safety Abstention Boundary',
      citations: abstentionCitations,
      detailed_explanation: isTe
        ? 'మందుల మోతాదు వ్యక్తి యొక్క వయస్సు, బరువు, కిడ్నీ/కాలేయ పనితీరు మరియు ఇతర మందులపై ఆధారపడి ఉంటుంది. సొంతంగా మందులు వేసుకోకూడదు.'
        : 'Safe medication selection and dosage depend on patient age, body weight, renal/liver function, allergies, and drug interactions that must be evaluated in person.',
      questions_to_ask_doctor: [
        isTe
          ? 'నా వయస్సు మరియు ఆరోగ్య పరిస్థితికి సురక్షితమైన మందు మరియు సరైన మోతాదు ఏమిటి?'
          : 'What medication and weight/age-appropriate dosage is safe for my specific condition?',
        isTe
          ? 'ఈ మందు వల్ల ఏవైనా సైడ్ ఎఫెక్ట్స్ లేదా ఇతర మందులతో సమస్యలు ఉన్నాయా?'
          : 'Are there contraindications or warning signs I should watch for?',
      ],
      audio_status: 'ready',
      created_at: new Date().toISOString(),
    },
  };
}

export function buildNoEvidenceRefusalResult(
  conversationId: string,
  language: Language,
  evaluation: EvidenceEvaluation,
  createId: () => string = createAssistantMessageId
): PipelineExecutionResult {
  const isTe = language === 'te';
  const missingLabel =
    evaluation.missingSpecificEntities.length > 0
      ? evaluation.missingSpecificEntities.join(', ')
      : evaluation.missingTerms.slice(0, 4).join(', ');

  return {
    usedLlm: false,
    llmProvider: 'none',
    llmError: null,
    message: {
      id: createId(),
      conversation_id: conversationId,
      role: 'assistant',
      text: isTe
        ? `ఈ ప్రశ్నకు సమాధానం ఇవ్వడానికి మా సమీక్షించిన లైబ్రరీలో తగినంత ఆమోదిత ఆధారం లేదు${missingLabel ? ` (${missingLabel})` : ''}. ఆరోగ్య వాయిస్ కేవలం ధృవీకరించబడిన WHO, PAHO మరియు NHA మార్గదర్శకాల (డెంగ్యూ, మలేరియా, శిశు ఎదుగుదల, జ్వరం, PM-JAY) ఆధారంగా మాత్రమే సమాధానం ఇస్తుంది. తప్పుడు సమాచారాన్ని నివారించడానికి నేను ఊహించి సమాధానం ఇవ్వను.`
        : `I don't have enough approved evidence in our reviewed library to answer this question${missingLabel ? ` (no reviewed sources cover: ${missingLabel})` : ''}. Arogya Voice only answers when directly supported by verified WHO, PAHO, or NHA guidelines (Dengue & Malaria, Child Growth Standards, Fever Red Flags, and PM-JAY / ABHA). To stay safe and accurate, I will not guess.`,
      spoken_text: isTe
        ? 'ఈ ప్రశ్నకు సమాధానం ఇవ్వడానికి మా సమీక్షించిన లైబ్రరీలో తగినంత ఆమోదిత ఆధారం లేదు. దయచేసి వైద్యుడిని సంప్రదించండి.'
        : 'I do not have enough approved evidence in our reviewed library to answer this question safely.',
      language,
      status: 'no_approved_source_found',
      evidence_strength: 'None',
      evidence_support_summary: isTe
        ? 'ఈ ప్రశ్నకు సరిపోయే ఆమోదిత WHO లేదా ప్రభుత్వ మార్గదర్శకాలు లైబ్రరీలో లభించలేదు.'
        : 'Zero direct matches in our reviewed WHO, PAHO, and National Health Authority document chunks.',
      limitations: isTe
        ? `ఈ ప్రశ్నలోని ముఖ్య అంశాలు (${missingLabel || 'వివరాలు'}) మా ప్రస్తుత సమీక్షించిన పత్రాలలో లేవు. ఆరోగ్య వాయిస్ ఆధారం లేకుండా సమాధానాలు రూపొందించదు.`
        : `Approved sources do NOT cover ${missingLabel ? `"${missingLabel}" or ` : ''}this specific inquiry. Arogya Voice refuses to extrapolate beyond verified documents.`,
      consultation_recommendation: isTe
        ? 'ఖచ్చితమైన మరియు వ్యక్తిగత వైద్య సలహా కోసం దయచేసి అర్హత కలిగిన వైద్యుడిని లేదా సమీప ఆసుపత్రిని సంప్రదించండి.'
        : 'Please consult a qualified healthcare professional or local public health clinic for reliable guidance on this topic.',
      missing_topics: evaluation.missingTerms,
      similarity_score: evaluation.primaryScore,
      retrieval_method: 'Hybrid Subword + Synonym Lexical Retrieval (Evidence Gate: Refused)',
      citations: [],
      detailed_explanation: isTe
        ? 'రోగి భద్రత కోసం, ఆమోదిత పత్రాలలో ప్రత్యక్ష ఆధారం లేని ప్రశ్నలకు ఆరోగ్య వాయిస్ ఎల్లప్పుడూ సమాధానం ఇవ్వడానికి నిరాకరిస్తుంది.'
        : 'To enforce strict zero-hallucination safety, Arogya Voice refuses to generate clinical explanations when retrieval coverage and semantic alignment do not meet the approved threshold.',
      questions_to_ask_doctor: [
        isTe
          ? 'ఈ అంశానికి సంబంధించి అధికారిక ఆసుపత్రి మార్గదర్శకాలు ఏమిటి?'
          : 'What reviewed hospital or national clinical guidelines apply to this specific topic?',
        isTe
          ? 'నా వ్యక్తిగత పరిస్థితికి ఎలాంటి పరీక్షలు లేదా సంరక్షణ అవసరం?'
          : 'What diagnostic tests or clinical steps are appropriate for my situation?',
      ],
      audio_status: 'ready',
      created_at: new Date().toISOString(),
    },
  };
}

export function buildDeterministicFallbackCopy(
  language: Language,
  evidenceStrength: Exclude<EvidenceStrength, 'None'>,
  primaryMatch: RetrievedMatch,
  missingGapText: string
): {
  shortAnswer: string;
  detailedExplanation: string;
  questionsForDoctor: string[];
} {
  const isTe = language === 'te';

  if (evidenceStrength === 'Weak') {
    const conciseExcerpt = extractConciseSentences(primaryMatch.chunk.text, 130);
    if (isTe) {
      return {
        shortAnswer: `పరిమిత ఆధారం మాత్రమే — ఈ ప్రశ్నకు పూర్తి సమాధానం ఇవ్వడానికి మా సమీక్షించిన లైబ్రరీలో తగినంత ఆధారం లేదు (${missingGapText || 'ఈ అంశం'} కవర్ కాలేదు). సమీప సమాచారం: ${conciseExcerpt}`,
        detailedExplanation: `గమనిక: మా పత్రాలు మీ పూర్తి ప్రశ్నను కవర్ చేయవు. సమీపంలో ఉన్న ధృవీకరించిన సారాంశం (${primaryMatch.doc.title}) మాత్రమే క్రింద ఇవ్వబడింది:\n\n${primaryMatch.chunk.text}`,
        questionsForDoctor: [
          'నా నిర్దిష్ట ప్రశ్నకు అధికారిక వైద్య మార్గదర్శకాలు ఏమిటి?',
          'ఈ అంశంపై నేను ఎలాంటి జాగ్రత్తలు తీసుకోవాలి?',
        ],
      };
    }
    return {
      shortAnswer: `I don't have enough approved evidence in our reviewed library to answer this completely (sources do not cover: ${missingGapText || 'all aspects of your question'}). Closest verified note from ${primaryMatch.doc.title}: ${conciseExcerpt}`,
      detailedExplanation: `Verified Excerpt Only (Incomplete Match): Our reviewed documents do not address ${missingGapText || 'your specific claim'}. Below is the exact approved passage from ${primaryMatch.doc.title}:\n\n"${primaryMatch.chunk.text}"`,
      questionsForDoctor: [
        'What official clinical guidelines address the parts not covered here?',
        'Should I avoid unverified remedies and discuss specific options with my clinician?',
      ],
    };
  }

  if (isTe) {
    const teluguPassage = TELUGU_APPROVED_PASSAGES.find((p) => p.topic === primaryMatch.chunk.topic);
    const moderateNoteTe =
      evidenceStrength === 'Moderate' ? ' (గమనిక: ఇది సాధారణ మార్గదర్శకం మాత్రమే.)' : '';
    if (teluguPassage) {
      return {
        shortAnswer: extractConciseSentences(teluguPassage.short_answer, 180) + moderateNoteTe,
        detailedExplanation: teluguPassage.detail,
        questionsForDoctor: [
          'ఈ మార్గదర్శకాలను నా ప్రస్తుత ఆరోగ్య నివేదికలతో సరిపోల్చవచ్చా?',
          'నాకు ఏదైనా ప్రత్యేక జాగ్రత్తలు లేదా పరీక్షలు అవసరమా?',
        ],
      };
    }
    return {
      shortAnswer: `${extractConciseSentences(primaryMatch.chunk.text, 175)}${moderateNoteTe}`,
      detailedExplanation: primaryMatch.chunk.text,
      questionsForDoctor: ['ఈ అధికారిక మార్గదర్శకాల ప్రకారం నా తదుపరి పరీక్షలు ఎప్పుడు చేయించుకోవాలి?'],
    };
  }

  const moderateNoteEn =
    evidenceStrength === 'Moderate' ? ' (General guidance only — see limitations below.)' : '';
  return {
    shortAnswer: `${extractConciseSentences(primaryMatch.chunk.text, 185)}${moderateNoteEn}`,
    detailedExplanation: primaryMatch.chunk.text,
    questionsForDoctor: [
      'How does this official guidance apply to my individual health history?',
      'Are there specific warning signs or follow-up steps I should track?',
    ],
  };
}
