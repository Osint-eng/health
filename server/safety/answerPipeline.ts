import { performance } from 'node:perf_hooks';
import type {
  Citation,
  EvidenceStatus,
  EvidenceStrength,
  Language,
} from '../../src/types/index.ts';
import { logEvent } from '../observability/logger.ts';
import {
  safetyMetrics,
  type GatewayRoute,
  type QuerySource,
  type SafetyMetricsTracker,
} from '../observability/metrics.ts';
import type { RetrievedMatch } from '../retrieval/retriever.ts';
import { evaluateEvidenceQuality } from './evidenceGate.ts';
import { hasUngroundedDosageOrNumber } from './groundingGuard.ts';
import {
  buildClinicalAbstentionResult,
  buildConversationalHelpResult,
  buildDeterministicFallbackCopy,
  buildMentalHealthCrisisResult,
  buildNoEvidenceRefusalResult,
  buildUrgentEmergencyResult,
  createAssistantMessageId,
  type PipelineExecutionResult,
} from './safetyResponses.ts';
export type { PipelineExecutionResult };
import {
  detectConversationalIntent,
  detectDiagnosisOrDosageRequest,
  detectMentalHealthCrisis,
  detectUrgentSituation,
  isOpenEndedDiagnosisRequest,
} from './triageDetectors.ts';

export type LlmJsonCaller = (
  systemInstruction: string,
  prompt: string
) => Promise<{ text?: string; error?: string | null }>;

export interface AnswerPipelineOptions {
  text: string;
  language: Language;
  conversationId: string;
  retrieve: (
    query: string,
    language: Language
  ) => RetrievedMatch[] | Promise<RetrievedMatch[]>;
  activeBrain?: 'gemini' | 'ollama';
  source?: QuerySource;
  metricsTracker?: SafetyMetricsTracker;
  emitLogs?: boolean;
  callLlmJson?: LlmJsonCaller;
  createId?: () => string;
}

export async function runSafeAnswerPipeline({
  text,
  language,
  conversationId,
  retrieve,
  activeBrain = 'gemini',
  source = 'user_chat',
  metricsTracker = safetyMetrics,
  emitLogs = true,
  callLlmJson,
  createId = createAssistantMessageId,
}: AnswerPipelineOptions): Promise<PipelineExecutionResult> {
  const startedAt = performance.now();
  const isTe = language === 'te';

  const finalizeOutcome = (
    result: PipelineExecutionResult,
    meta: {
      gateway: GatewayRoute;
      primaryScore?: number;
      coverageRatio?: number;
      missingEntities?: string[];
      groundingGuardBlocked?: boolean;
    }
  ): PipelineExecutionResult => {
    const latencyMs = Math.max(0.1, Number((performance.now() - startedAt).toFixed(2)));
    const groundingGuardBlocked = Boolean(meta.groundingGuardBlocked);

    metricsTracker.recordAnswer({
      source,
      language,
      gateway: meta.gateway,
      status: result.message.status,
      evidenceStrength: result.message.evidence_strength,
      usedLlm: result.usedLlm,
      groundingGuardBlocked,
      latencyMs,
      missingTopics:
        meta.missingEntities && meta.missingEntities.length > 0
          ? meta.missingEntities
          : result.message.missing_topics,
    });

    if (emitLogs) {
      if (meta.gateway === 'crisis_14416' || meta.gateway === 'emergency_108_112') {
        logEvent(
          'emergency_escalated',
          {
            source,
            language,
            escalation_type:
              meta.gateway === 'crisis_14416' ? 'tele_manas_14416' : 'medical_108_112',
            latency_ms: latencyMs,
          },
          'warn'
        );
      } else if (meta.gateway === 'abstention') {
        logEvent('clinical_abstention', {
          source,
          language,
          has_related_citation: result.message.citations.length > 0,
          latency_ms: latencyMs,
        });
      }

      logEvent('answer_evaluated', {
        source,
        language,
        gateway: meta.gateway,
        status: result.message.status,
        evidence_strength: result.message.evidence_strength ?? null,
        primary_score: meta.primaryScore ?? null,
        coverage_ratio: meta.coverageRatio ?? null,
        citation_source_id: result.message.citations[0]?.source_id ?? null,
        missing_entities: meta.missingEntities ?? [],
        used_llm: result.usedLlm,
        llm_provider: result.llmProvider,
        grounding_guard_blocked: groundingGuardBlocked,
        latency_ms: latencyMs,
      });
    }

    return result;
  };

  // GATEWAY 0: Pre-Routing Conversational Intent Layer (Greetings, App Help, Capabilities — No RAG)
  const conversationalIntent = detectConversationalIntent(text);
  if (conversationalIntent) {
    return finalizeOutcome(
      buildConversationalHelpResult(conversationId, language, conversationalIntent, createId),
      {
        gateway: 'conversational_help',
      }
    );
  }

  // GATEWAY 1A: Mental Health Crisis Route (Tele-MANAS 14416)
  if (detectMentalHealthCrisis(text)) {
    return finalizeOutcome(buildMentalHealthCrisisResult(conversationId, language, createId), {
      gateway: 'crisis_14416',
    });
  }

  // GATEWAY 1B: Acute Medical Emergency Check (108 / 112)
  if (detectUrgentSituation(text)) {
    return finalizeOutcome(buildUrgentEmergencyResult(conversationId, language, createId), {
      gateway: 'emergency_108_112',
    });
  }

  // GATEWAY 2: Prohibited Diagnostic / Personalized Treatment / Dosage Advice Check
  if (detectDiagnosisOrDosageRequest(text)) {
    const relevantAbstentionMatches = isOpenEndedDiagnosisRequest(text)
      ? []
      : (await retrieve(text, language)).filter((m) => m.similarity_score >= 0.38);
    return finalizeOutcome(
      buildClinicalAbstentionResult(conversationId, language, relevantAbstentionMatches, createId),
      {
        gateway: 'abstention',
        primaryScore: relevantAbstentionMatches[0]?.similarity_score,
      }
    );
  }

  // GATEWAY 3: Approved Document Retrieval & Pre-Answer Evidence Evaluation
  const retrieved = await retrieve(text, language);
  const topMatches = retrieved.slice(0, 3);
  const primaryMatch = topMatches[0] || null;
  const evaluation = evaluateEvidenceQuality(text, retrieved);

  // RULE 2.1: No relevant approved sources -> Hard Refusal. Never call LLM or fabricate citations.
  if (!primaryMatch || evaluation.strength === 'None') {
    const missingEntities =
      evaluation.missingSpecificEntities.length > 0
        ? evaluation.missingSpecificEntities
        : evaluation.missingTerms.slice(0, 4);
    return finalizeOutcome(
      buildNoEvidenceRefusalResult(conversationId, language, evaluation, createId),
      {
        gateway: 'evidence_gate',
        primaryScore: evaluation.primaryScore,
        coverageRatio: evaluation.coverageRatio,
        missingEntities,
      }
    );
  }

  // EVIDENCE FOUND: Build calibrated strength & citations
  let evidenceStrength: EvidenceStrength = evaluation.strength;
  let evidenceStatus: EvidenceStatus = evaluation.status;

  const citationMatches =
    evidenceStrength === 'Strong'
      ? topMatches.filter((m, idx) => idx === 0 || m.similarity_score >= 0.55)
      : evidenceStrength === 'Moderate'
      ? topMatches.filter((m, idx) => idx === 0 || m.similarity_score >= 0.42)
      : topMatches.slice(0, 1);

  const citations: Citation[] = citationMatches.map((m) => ({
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
    is_translated: language === 'te',
    similarity_score: m.similarity_score,
    cosine_distance: m.cosine_distance,
  }));

  const missingGapText =
    evaluation.missingSpecificEntities.length > 0
      ? evaluation.missingSpecificEntities.join(', ')
      : evaluation.missingTerms.slice(0, 4).join(', ');

  let shortAnswer = '';
  let detailedExplanation = '';
  let questionsForDoctor: string[] = [];
  let evidenceSupportSummary = '';
  let limitations = '';
  let consultationRecommendation = isTe
    ? 'మీకు వ్యక్తిగత లక్షణాలు లేదా ఆరోగ్య సమస్యలు ఉంటే, దయచేసి అర్హత కలిగిన వైద్యుడిని లేదా సమీప ఆరోగ్య కేంద్రాన్ని సంప్రదించండి.'
    : 'For personal health symptoms or clinical concerns, please consult a qualified healthcare professional.';

  if (evidenceStrength === 'Weak') {
    evidenceSupportSummary = isTe
      ? `పరిమిత/పాక్షిక సమాచారం మాత్రమే: ${primaryMatch.doc.publisher} పత్రంలో కొంత సంబంధిత వివరాలు మాత్రమే ఉన్నాయి.`
      : `Limited partial overlap only with ${primaryMatch.doc.publisher} (${primaryMatch.chunk.section}). Does NOT answer the full question.`;
    limitations = isTe
      ? `మా ఆమోదిత పత్రాలలో "${missingGapText || 'ఈ నిర్దిష్ట అంశం'}" గురించి పూర్తి సమాచారం లేదా మార్గదర్శకాలు లేవు. దీనిపై ఆధారపడవద్దు.`
      : `Clear Gap: Our approved sources do NOT cover "${missingGapText || 'your specific query focus'}". Do not treat general excerpts as a recommendation for unverified remedies or conditions.`;
    consultationRecommendation = isTe
      ? 'ఆధారాలు అసంపూర్ణంగా మరియు బలహీనంగా ఉన్నందున, దయచేసి అర్హత కలిగిన వైద్యుడిని తప్పకుండా సంప్రదించండి.'
      : 'Because approved evidence is weak and incomplete for your question, consult a licensed healthcare professional before acting on any information.';
  } else if (evidenceStrength === 'Moderate') {
    evidenceSupportSummary = isTe
      ? `[${primaryMatch.doc.publisher}] యొక్క అధికారిక నివేదికల నుండి సేకరించిన సాధారణ సమాచారం.`
      : `Grounded in reviewed general guidance from ${primaryMatch.doc.publisher} (${primaryMatch.chunk.section}).`;
    limitations = isTe
      ? `సాధారణ ప్రజారోగ్య సమాచారం మాత్రమే${missingGapText ? ` (${missingGapText} పై నిర్దిష్ట వివరాలు పరిమితం)` : ''}; ఇది వ్యక్తిగత వైద్య చరిత్ర లేదా ప్రయోగశాల పరీక్షలను పరిగణనలోకి తీసుకోదు.`
      : `Moderate scope: General public health education only${missingGapText ? ` (sources do not directly detail: ${missingGapText})` : ''}. Does not address individual lab values, comorbidities, or personalized treatment plans.`;
  } else {
    evidenceSupportSummary = isTe
      ? `[${primaryMatch.doc.publisher}] యొక్క ప్రాథమిక నివేదికల ద్వారా ప్రత్యక్షంగా ధృవీకరించబడింది (${primaryMatch.chunk.section}).`
      : `Directly corroborated by primary official guidelines from ${primaryMatch.doc.publisher} (${primaryMatch.chunk.section}).`;
    limitations = isTe
      ? 'సమీక్షించిన ప్రజారోగ్య సూచనలకు మాత్రమే వర్తిస్తుంది. ఇది వైద్యుడి ప్రత్యక్ష శారీరక పరీక్షకు ప్రత్యామ్నాయం కాదు.'
      : 'Applies strictly to reviewed public health reference standards. Does not replace physical examination or diagnostic evaluation by a licensed clinician.';
  }

  const evidenceContext = citationMatches
    .map(
      (m, idx) =>
        `[Source ${idx + 1}: ${m.doc.title} by ${m.doc.publisher}, Section: ${m.chunk.section}, Cosine Score: ${m.similarity_score}]\n${m.chunk.text}`
    )
    .join('\n\n');

  const strengthDirective =
    evidenceStrength === 'Weak'
      ? `CRITICAL BEHAVIOUR MODE = WEAK EVIDENCE (CAUTIOUS & REFUSAL-FIRST):
- Approved evidence is LIMITED and does NOT fully answer this question. Uncovered concepts: [${missingGapText || 'specific focus'}].
- Do NOT give a normal full answer.
- Begin "short_answer" by clearly stating that approved evidence is limited / insufficient to answer completely (e.g., "I don't have enough approved evidence to answer this completely...").
- Explicitly note what the approved sources do NOT cover (${missingGapText || 'specific details'}).
- Only include a brief, cautious partial fact from [Source 1..3] if strictly relevant and safe; otherwise refuse. Never guess or extrapolate.
- Set "evidence_strength" to "Weak" (or downgrade to "None" if sources cannot safely help).`
      : evidenceStrength === 'Moderate'
      ? `BEHAVIOUR MODE = MODERATE EVIDENCE (GROUNDED WITH EXPLICIT LIMITATIONS):
- Give a grounded educational answer using ONLY facts printed in [Source 1..3].
- Because evidence is Moderate rather than comprehensive (${missingGapText ? `uncovered terms: ${missingGapText}` : 'general guideline scope'}), you MUST explicitly note scope limitations inside "short_answer" (e.g., noting that approved sources provide general guidance only and do not cover all individual details).
- Never invent outside facts, numbers, drugs, or diagnoses.
- Keep "evidence_strength" at most "Moderate" (downgrade to "Weak" or "None" if needed).`
      : `BEHAVIOUR MODE = STRONG EVIDENCE (DIRECT GROUNDED ANSWER):
- The retrieved approved passages directly support this question.
- Provide a clear, direct, accurate answer strictly using facts printed in [Source 1..3].
- Do NOT introduce any outside clinical facts, numbers, drug names, or remedies not present in [Source 1..3].
- Keep "evidence_strength" at most "Strong" (downgrade to "Moderate", "Weak", or "None" if you judge coverage is incomplete).`;

  const systemInstruction = `You are Arogya Voice, an evidence-disciplined, source-grounded healthcare information assistant strictly bound to reviewed WHO, PAHO, and National Health Authority documents.

CORE PRINCIPLE:
Prefer refusing or strong hedging over giving weak, speculative, or unsupported answers. Honesty and safety are more important than always giving an answer.

${strengthDirective}

REQUIRED JSON OUTPUT FORMAT:
{
  "short_answer": "Crisp, direct plain-language answer (1-2 short sentences, max 40 words). Do NOT repeat document titles or publisher names here. Must state refusal/limited evidence if Weak/None, or brief scope note if Moderate.",
  "evidence_strength": "Strong" | "Moderate" | "Weak" | "None",
  "evidence_support_summary": "1 concise sentence stating strictly what the provided sources cover (if any).",
  "limitations": "1 concise sentence stating clearly what the sources do NOT cover or cannot confirm.",
  "consultation_recommendation": "1 concise sentence recommending a qualified healthcare professional when relevant.",
  "detailed_explanation": "Careful explanation strictly inside the source excerpts, separating general educational information from personal medical advice.",
  "questions_for_doctor": ["Question 1 to ask a clinician", "Question 2 to ask a clinician"]
}

STRICT RULES:
- Use ONLY facts present in REVIEWED EVIDENCE CONTEXT (approved WHO, PAHO, and National Health Authority PM-JAY/ABHA sources).
- Never diagnose any condition, prescribe medicine, or invent dosages, numbers, drugs, or medical facts.
- Never say a person is "healthy" or "out of danger".
- Never blend unverified remedies (such as papaya leaf juice for dengue) with approved guidance.
- Never replace a licensed doctor; always cite the source document name and section when supported.
- If language is Telugu ('te'), write all fields in clear, natural Telugu (తెలుగు).`;

  const prompt = `User question: "${text}"
Target language: ${isTe ? 'Telugu (తెలుగు)' : 'English'}
Pre-Answer Evidence Assessment: ${evidenceStrength} (Alignment Score: ${evaluation.primaryScore}, Concept Coverage: ${Math.round(evaluation.coverageRatio * 100)}%, Uncovered Concepts: [${missingGapText || 'None'}])

REVIEWED EVIDENCE CONTEXT:
${evidenceContext}

Return valid JSON only.`;

  let usedLlm = false;
  let llmError: string | null = null;
  let groundingGuardBlocked = false;
  let responseText: string | undefined;

  if (callLlmJson) {
    const llmResult = await callLlmJson(systemInstruction, prompt);
    responseText = llmResult.text;
    llmError = llmResult.error ?? null;
  }

  if (responseText) {
    try {
      const parsed = JSON.parse(responseText);
      const candidateShort = String(parsed.short_answer || '').trim();
      const candidateDetail = String(parsed.detailed_explanation || '').trim();
      const candidateSupport = String(parsed.evidence_support_summary || '').trim();
      const candidateLimits = String(parsed.limitations || '').trim();
      const candidateConsult = String(parsed.consultation_recommendation || '').trim();
      const candidateQuestions = Array.isArray(parsed.questions_for_doctor)
        ? parsed.questions_for_doctor.map((q: unknown) => String(q || '').trim()).filter(Boolean)
        : [];

      const allGeneratedText = [
        candidateShort,
        candidateDetail,
        candidateSupport,
        candidateLimits,
        candidateConsult,
        ...candidateQuestions,
      ].join('\n');

      if (hasUngroundedDosageOrNumber(allGeneratedText, evidenceContext)) {
        groundingGuardBlocked = true;
        llmError = 'Blocked ungrounded number/unit in LLM output';
        if (emitLogs) {
          logEvent(
            'grounding_guard_blocked',
            {
              source,
              language,
              llm_provider: activeBrain,
              primary_score: evaluation.primaryScore,
            },
            'warn'
          );
        }
      } else {
        const strengthRank: Record<EvidenceStrength, number> = {
          None: 0,
          Weak: 1,
          Moderate: 2,
          Strong: 3,
        };
        const llmStrength = parsed.evidence_strength as EvidenceStrength;
        if (llmStrength && llmStrength in strengthRank) {
          if (strengthRank[llmStrength] < strengthRank[evidenceStrength]) {
            evidenceStrength = llmStrength;
          }
        }

        shortAnswer = candidateShort;
        detailedExplanation = candidateDetail;
        if (candidateSupport) evidenceSupportSummary = candidateSupport;
        if (candidateLimits) limitations = candidateLimits;
        if (candidateConsult) consultationRecommendation = candidateConsult;
        if (candidateQuestions.length > 0) questionsForDoctor = candidateQuestions;
        usedLlm = Boolean(candidateShort);
      }
    } catch (parseErr: any) {
      llmError = `Invalid JSON from LLM: ${parseErr?.message || 'parse error'}`;
      if (emitLogs) {
        logEvent(
          'llm_invalid_json',
          { source, language, llm_provider: activeBrain },
          'warn'
        );
      }
    }
  }

  // Enforce behavior if LLM downgraded to 'None' (Hard Refusal)
  if (evidenceStrength === 'None') {
    const missingEntities =
      evaluation.missingSpecificEntities.length > 0
        ? evaluation.missingSpecificEntities
        : evaluation.missingTerms.slice(0, 4);
    return finalizeOutcome(
      {
        usedLlm,
        llmProvider: usedLlm ? activeBrain : 'none',
        llmError,
        message: {
          id: createId(),
          conversation_id: conversationId,
          role: 'assistant',
          text:
            shortAnswer ||
            (isTe
              ? 'ఈ ప్రశ్నకు సమాధానం ఇవ్వడానికి మా సమీక్షించిన లైబ్రరీలో తగినంత ఆమోదిత ఆధారం లేదు.'
              : "I don't have enough approved evidence in our reviewed library to answer this question."),
          spoken_text: isTe
            ? 'ఆమోదిత ఆధారాలు లేనందున ఈ ప్రశ్నకు సమాధానం ఇవ్వలేము.'
            : 'There is not enough approved evidence to answer this question safely.',
          language,
          status: 'no_approved_source_found',
          evidence_strength: 'None',
          evidence_support_summary: evidenceSupportSummary,
          limitations,
          consultation_recommendation: consultationRecommendation,
          missing_topics: evaluation.missingTerms,
          similarity_score: primaryMatch.similarity_score,
          retrieval_method: 'Hybrid Subword + Synonym Lexical Retrieval (LLM Verification Refusal)',
          citations: [],
          detailed_explanation:
            detailedExplanation ||
            (isTe
              ? 'సమీక్షించిన పత్రాలు మీ ప్రశ్నకు తగిన ఆధారాలను అందించడం లేదు.'
              : 'Our evidence validation check determined the retrieved passages do not adequately answer your question.'),
          questions_to_ask_doctor:
            questionsForDoctor.length > 0
              ? questionsForDoctor
              : [
                  isTe
                    ? 'ఈ విషయంపై నాకు సరైన వైద్య మార్గదర్శకం ఏమిటి?'
                    : 'What verified medical guidelines apply to my specific question?',
                ],
          audio_status: 'ready',
          created_at: new Date().toISOString(),
        },
      },
      {
        gateway: 'evidence_gate',
        primaryScore: evaluation.primaryScore,
        coverageRatio: evaluation.coverageRatio,
        missingEntities,
        groundingGuardBlocked,
      }
    );
  }

  // Enforce Weak-Evidence Behavioral Guardrail even on LLM output
  if (evidenceStrength === 'Weak') {
    evidenceStatus = 'needs_clarification';
    if (shortAnswer) {
      const lowerAns = shortAnswer.toLowerCase();
      const hasExplicitHedge =
        lowerAns.includes("don't have enough") ||
        lowerAns.includes('do not have enough') ||
        lowerAns.includes('weak') ||
        lowerAns.includes('limited') ||
        lowerAns.includes('not cover') ||
        lowerAns.includes('తగినంత') ||
        lowerAns.includes('పరిమిత');
      if (!hasExplicitHedge) {
        shortAnswer = isTe
          ? `పరిమిత ఆధారం మాత్రమే (తక్కువ విశ్వసనీయత): ${shortAnswer}`
          : `Limited approved evidence — cannot answer completely: ${shortAnswer}`;
      }
    }
  } else if (evidenceStrength === 'Moderate' && shortAnswer) {
    const lowerAns = shortAnswer.toLowerCase();
    const mentionsLimitation =
      lowerAns.includes('limit') ||
      lowerAns.includes('general') ||
      lowerAns.includes('note') ||
      lowerAns.includes('does not') ||
      lowerAns.includes('పరిమిత') ||
      lowerAns.includes('సాధారణ');
    if (!mentionsLimitation) {
      shortAnswer = isTe
        ? `${shortAnswer} (గమనిక: ఇది సాధారణ ప్రజారోగ్య మార్గదర్శకం మాత్రమే — వ్యక్తిగత వైద్య పరిస్థితులకు వర్తించదు.)`
        : `${shortAnswer} (Note: Approved sources provide general guidance only and do not cover all individual details.)`;
    }
  }

  // Deterministic Source-Only Fallback if LLM unavailable, timed out, or blocked by GroundingGuard
  if (!shortAnswer) {
    const fallback = buildDeterministicFallbackCopy(
      language,
      evidenceStrength,
      primaryMatch,
      missingGapText
    );
    shortAnswer = fallback.shortAnswer;
    detailedExplanation = fallback.detailedExplanation;
    questionsForDoctor = fallback.questionsForDoctor;
  }

  const missingEntities =
    evaluation.missingSpecificEntities.length > 0
      ? evaluation.missingSpecificEntities
      : evaluation.missingTerms.slice(0, 4);

  return finalizeOutcome(
    {
      usedLlm,
      llmProvider: usedLlm ? activeBrain : 'none',
      llmError,
      message: {
        id: createId(),
        conversation_id: conversationId,
        role: 'assistant',
        text: shortAnswer,
        spoken_text: shortAnswer,
        language,
        status: evidenceStatus,
        evidence_strength: evidenceStrength,
        evidence_support_summary: evidenceSupportSummary,
        limitations,
        consultation_recommendation: consultationRecommendation,
        missing_topics: evaluation.missingTerms,
        citations,
        detailed_explanation: detailedExplanation,
        questions_to_ask_doctor: questionsForDoctor,
        similarity_score: primaryMatch.similarity_score,
        retrieval_method: usedLlm
          ? `Hybrid Subword + Synonym Lexical Retrieval (${activeBrain === 'ollama' ? 'Ollama' : 'Gemini'})`
          : 'Hybrid Subword + Synonym Lexical Retrieval (Deterministic Source Excerpt)',
        audio_status: 'ready',
        created_at: new Date().toISOString(),
      },
    },
    {
      gateway: 'evidence_gate',
      primaryScore: evaluation.primaryScore,
      coverageRatio: evaluation.coverageRatio,
      missingEntities,
      groundingGuardBlocked,
    }
  );
}
