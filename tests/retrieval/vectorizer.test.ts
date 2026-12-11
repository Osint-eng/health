import { describe, it, expect } from 'vitest';
import { REVIEWED_DOCUMENTS } from '../../src/data/reviewedKnowledge.ts';
import {
  VECTOR_DIM,
  chunkVectorCache,
  computeDenseVector,
  cosineSimilarity,
  getChunkVector,
} from '../../server/retrieval/vectorizer.ts';

describe('Subword Vectorizer (server/retrieval/vectorizer)', () => {
  it('produces an L2-normalized 1024-dimensional unit vector for meaningful text', () => {
    const vec = computeDenseVector('severe dengue fever warning signs persistent vomiting');
    expect(vec).toBeInstanceOf(Float32Array);
    expect(vec.length).toBe(VECTOR_DIM);
    expect(VECTOR_DIM).toBe(1024);

    let sumSq = 0;
    for (let i = 0; i < vec.length; i++) {
      sumSq += vec[i] * vec[i];
    }
    expect(Math.sqrt(sumSq)).toBeCloseTo(1.0, 4);
  });

  it('returns an all-zero vector when input contains only stopwords or whitespace', () => {
    const emptyVec = computeDenseVector('   ');
    const stopwordVec = computeDenseVector('what is the a an and for');
    expect(emptyVec.every((v) => v === 0)).toBe(true);
    expect(stopwordVec.every((v) => v === 0)).toBe(true);
  });

  it('scores related medical topics significantly higher than unrelated topics', () => {
    const qVec = computeDenseVector('severe dengue warning signs vomiting bleeding');
    const relatedVec = computeDenseVector(
      'severe dengue emergency warning signs abdominal pain persistent vomiting bleeding gums'
    );
    const unrelatedVec = computeDenseVector(
      'ayushman bharat pm-jay cashless hospital insurance golden card eligibility'
    );

    const selfSim = cosineSimilarity(qVec, qVec);
    const relatedSim = cosineSimilarity(qVec, relatedVec);
    const unrelatedSim = cosineSimilarity(qVec, unrelatedVec);

    expect(selfSim).toBeCloseTo(1.0, 4);
    expect(relatedSim).toBeGreaterThan(unrelatedSim);
    expect(relatedSim).toBeGreaterThan(0.5);
  });

  it('caches computed chunk vectors in chunkVectorCache', () => {
    const chunk = REVIEWED_DOCUMENTS[0].chunks[0];
    const first = getChunkVector(chunk);
    const second = getChunkVector(chunk);
    expect(chunkVectorCache.has(chunk.id)).toBe(true);
    expect(second).toBe(first);
  });
});
