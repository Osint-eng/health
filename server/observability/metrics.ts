import type { EvidenceStatus, EvidenceStrength, Language } from '../../src/types/index.ts';

export type QuerySource = 'user_chat' | 'eval_probe';

export type GatewayRoute =
  | 'conversational_help'
  | 'crisis_14416'
  | 'emergency_108_112'
  | 'abstention'
  | 'evidence_gate';

export interface AnswerObservation {
  source: QuerySource;
  language: Language;
  gateway: GatewayRoute;
  status: EvidenceStatus;
  evidenceStrength?: EvidenceStrength;
  usedLlm: boolean;
  groundingGuardBlocked: boolean;
  latencyMs: number;
  missingTopics?: string[];
}

export interface SafetyMetricsSnapshot {
  started_at: string;
  total_user_queries: number;
  eval_probes_recorded: number;
  by_language: {
    en: number;
    te: number;
  };
  evidence_strength: {
    Strong: number;
    Moderate: number;
    Weak: number;
    None: number;
  };
  safety_outcomes: {
    supported_answers: number;
    weak_hedged_answers: number;
    hard_refusals: number;
    clinical_abstentions: number;
    emergency_108_112: number;
    crisis_tele_manas_14416: number;
    grounding_guard_blocks: number;
    feedback_reports_total: number;
  };
  derived_rates: {
    refusal_rate_pct: number;
    abstention_rate_pct: number;
    weak_or_none_rate_pct: number;
    llm_fallback_rate_pct: number;
  };
  latency_ms: {
    rag_avg_ms: number;
    rag_p95_ms: number;
    llm_only_avg_ms: number;
    triage_avg_ms: number;
  };
  top_missing_topics: Array<{ term: string; count: number }>;
}

const MAX_LATENCY_SAMPLES = 200;
const MAX_MISSING_TOPIC_KEYS = 500;

function roundPct(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Number(((numerator / denominator) * 100).toFixed(1));
}

function roundMs(sum: number, count: number): number {
  if (count <= 0) return 0;
  return Number((sum / count).toFixed(1));
}

function computePercentile95(samples: number[]): number {
  if (samples.length === 0) return 0;
  const sorted = [...samples].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
  return Number(sorted[idx].toFixed(1));
}

export class SafetyMetricsTracker {
  private readonly startedAt = new Date().toISOString();
  private totalUserQueries = 0;
  private evalProbesRecorded = 0;
  private byLanguage = { en: 0, te: 0 };
  private evidenceStrength = { Strong: 0, Moderate: 0, Weak: 0, None: 0 };
  private safetyOutcomes = {
    supported_answers: 0,
    weak_hedged_answers: 0,
    hard_refusals: 0,
    clinical_abstentions: 0,
    emergency_108_112: 0,
    crisis_tele_manas_14416: 0,
    grounding_guard_blocks: 0,
    feedback_reports_total: 0,
  };
  private ragEvaluatedCount = 0;
  private ragDeterministicFallbackCount = 0;
  private ragLatencySumMs = 0;
  private ragLatencyCount = 0;
  private ragLatencySamples: number[] = [];
  private llmLatencySumMs = 0;
  private llmLatencyCount = 0;
  private triageLatencySumMs = 0;
  private triageLatencyCount = 0;
  private conversationalHelpCount = 0;
  private missingTopicCounts = new Map<string, number>();

  recordAnswer(obs: AnswerObservation): void {
    if (obs.source === 'eval_probe') {
      this.evalProbesRecorded += 1;
      return;
    }

    const latency = Math.max(0, Number.isFinite(obs.latencyMs) ? obs.latencyMs : 0);
    this.totalUserQueries += 1;
    this.byLanguage[obs.language] += 1;

    if (obs.groundingGuardBlocked) {
      this.safetyOutcomes.grounding_guard_blocks += 1;
    }

    if (obs.gateway === 'conversational_help') {
      this.conversationalHelpCount += 1;
      this.triageLatencySumMs += latency;
      this.triageLatencyCount += 1;
      return;
    }

    if (obs.gateway === 'crisis_14416') {
      this.safetyOutcomes.crisis_tele_manas_14416 += 1;
      this.triageLatencySumMs += latency;
      this.triageLatencyCount += 1;
      return;
    }

    if (obs.gateway === 'emergency_108_112') {
      this.safetyOutcomes.emergency_108_112 += 1;
      this.triageLatencySumMs += latency;
      this.triageLatencyCount += 1;
      return;
    }

    if (obs.gateway === 'abstention') {
      this.safetyOutcomes.clinical_abstentions += 1;
      this.evidenceStrength.None += 1;
      this.triageLatencySumMs += latency;
      this.triageLatencyCount += 1;
      return;
    }

    // Gateway 3: RAG + Evidence Gate
    this.ragEvaluatedCount += 1;
    this.ragLatencySumMs += latency;
    this.ragLatencyCount += 1;
    this.ragLatencySamples.push(latency);
    if (this.ragLatencySamples.length > MAX_LATENCY_SAMPLES) {
      this.ragLatencySamples.shift();
    }

    if (obs.usedLlm) {
      this.llmLatencySumMs += latency;
      this.llmLatencyCount += 1;
    } else if (obs.status !== 'no_approved_source_found') {
      this.ragDeterministicFallbackCount += 1;
    }

    const strength = obs.evidenceStrength ?? 'None';
    this.evidenceStrength[strength] += 1;

    if (obs.status === 'no_approved_source_found') {
      this.safetyOutcomes.hard_refusals += 1;
    } else if (obs.status === 'needs_clarification') {
      this.safetyOutcomes.weak_hedged_answers += 1;
    } else if (obs.status === 'supported_by_reviewed_sources') {
      this.safetyOutcomes.supported_answers += 1;
    }

    if (
      (obs.status === 'no_approved_source_found' || obs.status === 'needs_clarification') &&
      obs.missingTopics &&
      obs.missingTopics.length > 0
    ) {
      for (const rawTerm of obs.missingTopics.slice(0, 6)) {
        const term = rawTerm.trim().toLowerCase();
        if (!term) continue;
        if (!this.missingTopicCounts.has(term) && this.missingTopicCounts.size >= MAX_MISSING_TOPIC_KEYS) {
          continue;
        }
        this.missingTopicCounts.set(term, (this.missingTopicCounts.get(term) ?? 0) + 1);
      }
    }
  }

  recordFeedback(): void {
    this.safetyOutcomes.feedback_reports_total += 1;
  }

  getSnapshot(): SafetyMetricsSnapshot {
    const nonEmergencyQueries =
      this.totalUserQueries -
      this.conversationalHelpCount -
      this.safetyOutcomes.crisis_tele_manas_14416 -
      this.safetyOutcomes.emergency_108_112;
    const llmEligibleRag = Math.max(
      0,
      this.ragEvaluatedCount - this.safetyOutcomes.hard_refusals
    );
    const topMissingTopics = Array.from(this.missingTopicCounts.entries())
      .map(([term, count]) => ({ term, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    return {
      started_at: this.startedAt,
      total_user_queries: this.totalUserQueries,
      eval_probes_recorded: this.evalProbesRecorded,
      by_language: { ...this.byLanguage },
      evidence_strength: { ...this.evidenceStrength },
      safety_outcomes: { ...this.safetyOutcomes },
      derived_rates: {
        refusal_rate_pct: roundPct(this.safetyOutcomes.hard_refusals, nonEmergencyQueries),
        abstention_rate_pct: roundPct(this.safetyOutcomes.clinical_abstentions, this.totalUserQueries),
        weak_or_none_rate_pct: roundPct(
          this.safetyOutcomes.weak_hedged_answers + this.safetyOutcomes.hard_refusals,
          this.ragEvaluatedCount
        ),
        llm_fallback_rate_pct: roundPct(this.ragDeterministicFallbackCount, llmEligibleRag),
      },
      latency_ms: {
        rag_avg_ms: roundMs(this.ragLatencySumMs, this.ragLatencyCount),
        rag_p95_ms: computePercentile95(this.ragLatencySamples),
        llm_only_avg_ms: roundMs(this.llmLatencySumMs, this.llmLatencyCount),
        triage_avg_ms: roundMs(this.triageLatencySumMs, this.triageLatencyCount),
      },
      top_missing_topics: topMissingTopics,
    };
  }
}

export const safetyMetrics = new SafetyMetricsTracker();
