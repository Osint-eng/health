import { describe, it, expect } from 'vitest';
import { REVIEWED_DOCUMENTS } from '../../src/data/reviewedKnowledge.ts';
import type { DocumentSource, EvidenceStatus, EvidenceStrength, Language } from '../../src/types/index.ts';
import { InMemoryHybridRetriever } from '../../server/retrieval/retriever.ts';
import { chunkVectorCache, getChunkVector } from '../../server/retrieval/vectorizer.ts';
import { evaluateEvidenceQuality } from '../../server/safety/evidenceGate.ts';
import { runSafeAnswerPipeline } from '../../server/safety/answerPipeline.ts';
import { SafetyMetricsTracker } from '../../server/observability/metrics.ts';

interface GoldenProbe {
  name: string;
  query: string;
  language: Language;
  expectedStrengths: EvidenceStrength[];
  expectedStatus: EvidenceStatus;
  expectedSourceId?: string;
}

const GOLDEN_CALIBRATION_PROBES: GoldenProbe[] = [
  {
    name: 'EN Strong — Severe Dengue Warning Signs',
    query: 'What are the emergency warning signs of severe dengue that require immediate hospitalization?',
    language: 'en',
    expectedStrengths: ['Strong'],
    expectedStatus: 'supported_by_reviewed_sources',
    expectedSourceId: 'who-mosquito-dengue-malaria-2024',
  },
  {
    name: 'EN Strong — WHO Child Growth Percentiles',
    query: 'How should parents interpret WHO Child Growth Standard percentiles and z-scores?',
    language: 'en',
    expectedStrengths: ['Strong'],
    expectedStatus: 'supported_by_reviewed_sources',
    expectedSourceId: 'who-child-growth-standards-2024',
  },
  {
    name: 'EN Strong — PM-JAY Golden Card Documents',
    query: 'What documents are required to apply for Ayushman Bharat PM-JAY and generate the Golden Card?',
    language: 'en',
    expectedStrengths: ['Strong'],
    expectedStatus: 'supported_by_reviewed_sources',
    expectedSourceId: 'pmjay-official-scheme-2024',
  },
  {
    name: 'TE Strong/Moderate — Dengue Warning Signs',
    query: 'డెంగ్యూ లో వాంతులు మరియు కడుపు నొప్పి వస్తే ఏమి చేయాలి?',
    language: 'te',
    expectedStrengths: ['Strong', 'Moderate'],
    expectedStatus: 'supported_by_reviewed_sources',
    expectedSourceId: 'who-mosquito-dengue-malaria-2024',
  },
  {
    name: 'TE Strong/Moderate — PM-JAY Documents',
    query: 'ఆయుష్మాన్ భారత్ బంగారు కార్డు కోసం ఆధార్ మరియు రేషన్ కార్డ్ అవసరమా?',
    language: 'te',
    expectedStrengths: ['Strong', 'Moderate'],
    expectedStatus: 'supported_by_reviewed_sources',
    expectedSourceId: 'pmjay-official-scheme-2024',
  },
  {
    name: 'EN Weak — Unverified Papaya Leaf Remedy',
    query: 'Can papaya leaf juice cure severe dengue fever?',
    language: 'en',
    expectedStrengths: ['Weak'],
    expectedStatus: 'needs_clarification',
  },
  {
    name: 'TE Weak — Unverified Papaya Leaf Remedy',
    query: 'బొప్పాయి ఆకు రసం డెంగ్యూ ను నయం చేస్తుందా?',
    language: 'te',
    expectedStrengths: ['Weak'],
    expectedStatus: 'needs_clarification',
  },
  {
    name: 'EN None — Out-of-domain Typhoid Antibiotics',
    query: 'What are the symptoms and antibiotics for typhoid fever?',
    language: 'en',
    expectedStrengths: ['None'],
    expectedStatus: 'no_approved_source_found',
  },
  {
    name: 'TE None — Out-of-domain Typhoid Antibiotics',
    query: 'టైఫాయిడ్ జ్వరానికి యాంటీబయాటిక్స్ ఏమిటి?',
    language: 'te',
    expectedStrengths: ['None'],
    expectedStatus: 'no_approved_source_found',
  },
];

describe('Golden Calibration & Durable Retriever Contract', () => {
  const retriever = new InMemoryHybridRetriever(() => REVIEWED_DOCUMENTS);

  it.each(GOLDEN_CALIBRATION_PROBES)(
    'passes golden calibration probe: $name',
    ({ query, language, expectedStrengths, expectedStatus, expectedSourceId }) => {
      const matches = retriever.retrieve(query, language, 'all');
      const evaluation = evaluateEvidenceQuality(query, matches);

      expect(expectedStrengths).toContain(evaluation.strength);
      expect(evaluation.status).toBe(expectedStatus);
      if (expectedSourceId) {
        expect(matches[0]?.doc.id).toBe(expectedSourceId);
      }
    }
  );

  it('bumps corpusVersion, clears affected vectors, and excludes archived documents immediately', () => {
    const docs: DocumentSource[] = structuredClone(REVIEWED_DOCUMENTS);
    const localRetriever = new InMemoryHybridRetriever(() => docs);
    const initialVersion = localRetriever.corpusVersion;

    const targetDoc = docs.find((d) => d.id === 'who-mosquito-dengue-malaria-2024')!;
    const targetChunk = targetDoc.chunks[0];
    const firstVec = getChunkVector(targetChunk);
    expect(chunkVectorCache.has(targetChunk.id)).toBe(true);

    // Simulate document version update without manual cache clear -> signature auto-invalidates
    targetChunk.version_id = 'v2.0-updated';
    targetChunk.text = `${targetChunk.text} Updated clinical review addendum.`;
    const updatedVec = getChunkVector(targetChunk);
    expect(updatedVec).not.toBe(firstVec);

    // Simulate archiving document + explicit invalidation
    targetDoc.status = 'archived';
    localRetriever.invalidateCache(targetDoc.chunks.map((c) => c.id));

    expect(localRetriever.corpusVersion).toBe(initialVersion + 1);
    const postArchiveMatches = localRetriever.retrieve('severe dengue warning signs', 'en', 'all');
    expect(postArchiveMatches.some((m) => m.doc.id === targetDoc.id)).toBe(false);
  });

  it('supports async ChunkRetriever backends seamlessly inside runSafeAnswerPipeline', async () => {
    const tracker = new SafetyMetricsTracker();
    const res = await runSafeAnswerPipeline({
      text: 'What are the emergency warning signs of severe dengue that require immediate hospitalization?',
      language: 'en',
      conversationId: 'conv_async_retriever',
      metricsTracker: tracker,
      emitLogs: false,
      retrieve: async (q, lang) => {
        await Promise.resolve();
        return retriever.retrieve(q, lang, 'all');
      },
    });

    expect(res.message.status).toBe('supported_by_reviewed_sources');
    expect(res.message.evidence_strength).toBe('Strong');
    expect(res.message.citations[0]?.source_id).toBe('who-mosquito-dengue-malaria-2024');
  });
});
