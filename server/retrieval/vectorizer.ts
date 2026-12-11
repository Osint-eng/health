import { TELUGU_APPROVED_PASSAGES } from '../../src/data/reviewedKnowledge.ts';
import type { DocumentChunk } from '../../src/types/index.ts';
import { RETRIEVAL_STOPWORDS, TELUGU_STOPWORDS } from './synonyms.ts';

export const VECTOR_DIM = 1024;
export const chunkVectorCache = new Map<string, Float32Array>();
const chunkVectorSignatures = new Map<string, string>();

/**
 * Computes a normalized 1024-dimension dense semantic-subword vector from text.
 * Strips conversational stopwords so lay-language filler does not dilute similarity,
 * integrates character 3-grams, content words, and positional bigrams.
 */
export function computeDenseVector(text: string): Float32Array {
  const vec = new Float32Array(VECTOR_DIM);
  const rawTokens = text
    .toLowerCase()
    .trim()
    .split(/[^a-z0-9\u0C00-\u0C7F]+/)
    .filter((w) => w.length > 1 && !RETRIEVAL_STOPWORDS.has(w) && !TELUGU_STOPWORDS.has(w));
  if (rawTokens.length === 0) return vec;

  const contentString = rawTokens.join(' ');

  // Subword 3-grams over meaningful content tokens
  for (let i = 0; i < contentString.length - 2; i++) {
    const gram = contentString.slice(i, i + 3);
    if (gram.includes('  ')) continue;
    let h = 0;
    for (let c = 0; c < gram.length; c++) {
      h = (h << 5) - h + gram.charCodeAt(c);
      h |= 0;
    }
    const idx = Math.abs(h) % VECTOR_DIM;
    const sign = (h & 1) === 0 ? 1 : -1;
    vec[idx] += sign * 1.0;
  }

  // Content word and adjacent bigram features
  for (let w = 0; w < rawTokens.length; w++) {
    const word = rawTokens[w];
    let h = 5381;
    for (let c = 0; c < word.length; c++) {
      h = ((h << 5) + h) + word.charCodeAt(c);
      h |= 0;
    }
    const idx = Math.abs(h) % VECTOR_DIM;
    vec[idx] += 3.5;

    if (w + 1 < rawTokens.length) {
      const bigram = word + '_' + rawTokens[w + 1];
      let bh = 2166136261;
      for (let c = 0; c < bigram.length; c++) {
        bh ^= bigram.charCodeAt(c);
        bh = Math.imul(bh, 16777619);
      }
      vec[Math.abs(bh) % VECTOR_DIM] += 2.2;
    }
  }

  // L2 Normalization to unit hypersphere (||vec|| == 1.0)
  let sumSq = 0;
  for (let i = 0; i < VECTOR_DIM; i++) {
    sumSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(sumSq) || 1.0;
  for (let i = 0; i < VECTOR_DIM; i++) {
    vec[i] /= norm;
  }

  return vec;
}

export function invalidateChunkVectors(chunkIds?: string[]): void {
  if (!chunkIds || chunkIds.length === 0) {
    chunkVectorCache.clear();
    chunkVectorSignatures.clear();
    return;
  }
  for (const id of chunkIds) {
    chunkVectorCache.delete(id);
    chunkVectorSignatures.delete(id);
  }
}

export function getChunkVector(chunk: DocumentChunk): Float32Array {
  const signature = `${chunk.version_id}:${chunk.text.length}:${chunk.keywords.length}`;
  if (chunkVectorCache.has(chunk.id) && chunkVectorSignatures.get(chunk.id) === signature) {
    return chunkVectorCache.get(chunk.id)!;
  }
  const teluguPassage = TELUGU_APPROVED_PASSAGES.find((p) => p.topic === chunk.topic);
  const teluguSuffix = teluguPassage ? ` ${teluguPassage.title} ${teluguPassage.short_answer}` : '';
  const corpus = `${chunk.title} ${chunk.section} ${chunk.text} ${chunk.keywords.join(' ')}${teluguSuffix}`;
  const vec = computeDenseVector(corpus);
  chunkVectorCache.set(chunk.id, vec);
  chunkVectorSignatures.set(chunk.id, signature);
  return vec;
}

export function cosineSimilarity(vecA: Float32Array, vecB: Float32Array): number {
  let dot = 0;
  for (let i = 0; i < VECTOR_DIM; i++) {
    dot += vecA[i] * vecB[i];
  }
  return Math.max(0.0, Math.min(1.0, dot));
}
