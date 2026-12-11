import type { DocumentChunk, DocumentSource, Language } from '../../src/types/index.ts';

export type RetrievalCollection =
  | 'all'
  | 'approved_health_knowledge'
  | 'scheme_knowledge';

export interface RetrievedMatch {
  chunk: DocumentChunk;
  doc: DocumentSource;
  score: number;
  similarity_score: number;
  cosine_distance: number;
}

/**
 * Storage-agnostic retrieval contract consumed by Gateway 3 and the Evidence Gate.
 * Supports both synchronous in-memory retrieval and async durable backends (e.g., pgvector).
 */
export interface ChunkRetriever {
  readonly name: string;
  readonly corpusVersion: number;
  retrieve(
    query: string,
    language: Language,
    collection?: RetrievalCollection
  ): Promise<RetrievedMatch[]> | RetrievedMatch[];
  invalidateCache?(chunkIds?: string[]): void;
}
