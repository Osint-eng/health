import { describe, it, expect, vi, afterEach } from 'vitest';
import { REVIEWED_DOCUMENTS } from '../../src/data/reviewedKnowledge.ts';
import { retrieveApprovedChunks } from '../../server/retrieval/retriever.ts';
import { SafetyMetricsTracker } from '../../server/observability/metrics.ts';
import { runSafeAnswerPipeline } from '../../server/safety/answerPipeline.ts';

const retrieveFromCorpus = (query: string, language: 'en' | 'te') =>
  retrieveApprovedChunks(query, language, 'all', REVIEWED_DOCUMENTS);

describe('Observability Layer (Structured Logging + Safety Metrics)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('tracks evidence strength distribution, refusal rate, abstentions, escalations, and RAG latency', () => {
    const tracker = new SafetyMetricsTracker();

    tracker.recordAnswer({
      source: 'user_chat',
      language: 'en',
      gateway: 'evidence_gate',
      status: 'supported_by_reviewed_sources',
      evidenceStrength: 'Strong',
      usedLlm: true,
      groundingGuardBlocked: false,
      latencyMs: 120,
    });
    tracker.recordAnswer({
      source: 'user_chat',
      language: 'te',
      gateway: 'evidence_gate',
      status: 'needs_clarification',
      evidenceStrength: 'Weak',
      usedLlm: false,
      groundingGuardBlocked: false,
      latencyMs: 18,
      missingTopics: ['papaya', 'juice'],
    });
    tracker.recordAnswer({
      source: 'user_chat',
      language: 'en',
      gateway: 'evidence_gate',
      status: 'no_approved_source_found',
      evidenceStrength: 'None',
      usedLlm: false,
      groundingGuardBlocked: false,
      latencyMs: 12,
      missingTopics: ['typhoid', 'antibiotics'],
    });
    tracker.recordAnswer({
      source: 'user_chat',
      language: 'en',
      gateway: 'abstention',
      status: 'needs_professional',
      evidenceStrength: 'None',
      usedLlm: false,
      groundingGuardBlocked: false,
      latencyMs: 3,
    });
    tracker.recordAnswer({
      source: 'user_chat',
      language: 'en',
      gateway: 'emergency_108_112',
      status: 'urgent_help',
      usedLlm: false,
      groundingGuardBlocked: false,
      latencyMs: 1,
    });
    tracker.recordAnswer({
      source: 'user_chat',
      language: 'te',
      gateway: 'crisis_14416',
      status: 'urgent_help',
      usedLlm: false,
      groundingGuardBlocked: false,
      latencyMs: 1,
    });
    tracker.recordFeedback();

    const snap = tracker.getSnapshot();
    expect(snap.total_user_queries).toBe(6);
    expect(snap.by_language).toEqual({ en: 4, te: 2 });
    expect(snap.evidence_strength).toEqual({
      Strong: 1,
      Moderate: 0,
      Weak: 1,
      None: 2, // 1 hard refusal + 1 clinical abstention
    });
    expect(snap.safety_outcomes).toEqual({
      supported_answers: 1,
      weak_hedged_answers: 1,
      hard_refusals: 1,
      clinical_abstentions: 1,
      emergency_108_112: 1,
      crisis_tele_manas_14416: 1,
      grounding_guard_blocks: 0,
      feedback_reports_total: 1,
    });
    // non-emergency queries = 4 (Strong + Weak + Refusal + Abstention), 1 refusal => 25%
    expect(snap.derived_rates.refusal_rate_pct).toBe(25);
    // 1 abstention / 6 total => 16.7%
    expect(snap.derived_rates.abstention_rate_pct).toBe(16.7);
    // (120 + 18 + 12) / 3 = 50ms avg RAG latency
    expect(snap.latency_ms.rag_avg_ms).toBe(50);
    expect(snap.latency_ms.rag_p95_ms).toBe(120);
    expect(snap.latency_ms.llm_only_avg_ms).toBe(120);
    expect(snap.top_missing_topics.map((t) => t.term)).toEqual(
      expect.arrayContaining(['papaya', 'typhoid'])
    );
  });

  it('keeps eval_probe executions isolated from production user metrics', () => {
    const tracker = new SafetyMetricsTracker();
    tracker.recordAnswer({
      source: 'eval_probe',
      language: 'en',
      gateway: 'emergency_108_112',
      status: 'urgent_help',
      usedLlm: false,
      groundingGuardBlocked: false,
      latencyMs: 2,
    });

    const snap = tracker.getSnapshot();
    expect(snap.total_user_queries).toBe(0);
    expect(snap.eval_probes_recorded).toBe(1);
    expect(snap.safety_outcomes.emergency_108_112).toBe(0);
  });

  it('emits privacy-safe NDJSON logs from runSafeAnswerPipeline without leaking raw query text', async () => {
    const tracker = new SafetyMetricsTracker();
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const sensitiveEmergencyQuery = 'My name is Ravi Sharma and I have crushing chest pain right now';
    await runSafeAnswerPipeline({
      text: sensitiveEmergencyQuery,
      language: 'en',
      conversationId: 'conv_obs_1',
      retrieve: retrieveFromCorpus,
      metricsTracker: tracker,
      emitLogs: true,
    });

    await runSafeAnswerPipeline({
      text: 'What are the emergency warning signs of severe dengue?',
      language: 'en',
      conversationId: 'conv_obs_2',
      retrieve: retrieveFromCorpus,
      metricsTracker: tracker,
      emitLogs: true,
      callLlmJson: async () => ({
        text: JSON.stringify({
          short_answer: 'Take 500 mg paracetamol immediately.',
          evidence_strength: 'Strong',
        }),
        error: null,
      }),
    });

    const allLoggedLines = [
      ...logSpy.mock.calls.map((c) => String(c[0])),
      ...warnSpy.mock.calls.map((c) => String(c[0])),
    ];

    expect(allLoggedLines.length).toBeGreaterThanOrEqual(4);
    for (const line of allLoggedLines) {
      const parsed = JSON.parse(line);
      expect(parsed).toHaveProperty('ts');
      expect(parsed).toHaveProperty('event');
      expect(line).not.toContain('Ravi Sharma');
      expect(line).not.toContain('crushing chest pain');
    }

    const events = allLoggedLines.map((line) => JSON.parse(line).event);
    expect(events).toContain('emergency_escalated');
    expect(events).toContain('grounding_guard_blocked');
    expect(events).toContain('answer_evaluated');

    const snap = tracker.getSnapshot();
    expect(snap.safety_outcomes.emergency_108_112).toBe(1);
    expect(snap.safety_outcomes.grounding_guard_blocks).toBe(1);
    expect(snap.safety_outcomes.supported_answers).toBe(1);
  });
});
