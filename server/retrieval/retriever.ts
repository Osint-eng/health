import { REVIEWED_DOCUMENTS } from '../../src/data/reviewedKnowledge.ts';
import type { DocumentSource, Language } from '../../src/types/index.ts';
import { matchesWholeWordInSet } from '../safety/evidenceGate.ts';
import { RETRIEVAL_STOPWORDS, TELUGU_STOPWORDS, expandQueryForRetrieval } from './synonyms.ts';
import type { ChunkRetriever, RetrievalCollection, RetrievedMatch } from './types.ts';
import {
  computeDenseVector,
  cosineSimilarity,
  getChunkVector,
  invalidateChunkVectors,
} from './vectorizer.ts';

export type { ChunkRetriever, RetrievalCollection, RetrievedMatch };

export function retrieveApprovedChunks(
  query: string,
  _language: Language,
  collection: RetrievalCollection = 'all',
  documents: DocumentSource[] = REVIEWED_DOCUMENTS
): RetrievedMatch[] {
  const { expandedQuery } = expandQueryForRetrieval(query);
  const queryVec = computeDenseVector(expandedQuery);
  const expandedTokens = Array.from(
    new Set(
      expandedQuery
        .toLowerCase()
        .split(/[^a-z0-9\u0C00-\u0C7F]+/)
        .filter((w) => w.length >= 2 && !RETRIEVAL_STOPWORDS.has(w) && !TELUGU_STOPWORDS.has(w))
    )
  );
  const expandedTokenSet = new Set(expandedTokens);
  const scoredChunks: RetrievedMatch[] = [];

  for (const doc of documents) {
    if (doc.status !== 'indexed') continue;
    if (collection !== 'all' && doc.collection_name !== collection) continue;

    for (const chunk of doc.chunks) {
      const chunkVec = getChunkVector(chunk);
      const cosSim = cosineSimilarity(queryVec, chunkVec);

      // Build whole-word set from chunk text + keywords + title
      const chunkWholeWords = new Set(
        `${chunk.title} ${chunk.section} ${chunk.text} ${chunk.keywords.join(' ')}`
          .toLowerCase()
          .split(/[^a-z0-9\u0C00-\u0C7F]+/)
          .filter(Boolean)
      );

      // Whole-word keyword & title boost computed on EXPANDED query (so Telugu queries also receive boosts)
      let keywordHits = 0;
      for (const kw of chunk.keywords) {
        const kwParts = kw.toLowerCase().split(/[^a-z0-9]+/).filter((p) => p.length >= 2);
        if (kwParts.length > 0 && kwParts.every((p) => expandedTokenSet.has(p))) {
          keywordHits += 1;
        }
      }
      const titleWords = chunk.title
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length > 3 && !RETRIEVAL_STOPWORDS.has(t));
      let titleHits = 0;
      for (const tw of titleWords) {
        if (expandedTokenSet.has(tw)) titleHits += 1;
      }

      // Lexical content-token recall ratio against chunk whole words
      let chunkLexHits = 0;
      for (const qt of expandedTokens) {
        if (matchesWholeWordInSet(qt, chunkWholeWords, false)) {
          chunkLexHits += 1;
        }
      }
      const lexicalRecall = expandedTokens.length > 0 ? chunkLexHits / Math.min(expandedTokens.length, 6) : 0;

      const keywordBoost = Math.min(0.24, keywordHits * 0.05 + titleHits * 0.03 + lexicalRecall * 0.14);
      const calibratedScore = Math.min(0.99, cosSim + keywordBoost);

      if (cosSim >= 0.20 || (keywordBoost >= 0.09 && calibratedScore >= 0.25)) {
        scoredChunks.push({
          chunk,
          doc,
          score: calibratedScore,
          similarity_score: Number(calibratedScore.toFixed(4)),
          cosine_distance: Number((1.0 - calibratedScore).toFixed(4)),
        });
      }
    }
  }

  scoredChunks.sort((a, b) => b.score - a.score);
  return scoredChunks;
}

export class InMemoryHybridRetriever implements ChunkRetriever {
  readonly name = 'in_memory_hybrid';
  private _corpusVersion = 1;
  private readonly getDocuments: () => DocumentSource[];

  constructor(getDocuments: () => DocumentSource[] = () => REVIEWED_DOCUMENTS) {
    this.getDocuments = getDocuments;
  }

  get corpusVersion(): number {
    return this._corpusVersion;
  }

  retrieve(
    query: string,
    language: Language,
    collection: RetrievalCollection = 'all'
  ): RetrievedMatch[] {
    return retrieveApprovedChunks(query, language, collection, this.getDocuments());
  }

  invalidateCache(chunkIds?: string[]): void {
    this._corpusVersion += 1;
    invalidateChunkVectors(chunkIds);
  }
}
