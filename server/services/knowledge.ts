import type { DocumentSource, Language } from '../../src/types/index.ts';
import {
  InMemoryHybridRetriever,
  type RetrievalCollection,
  type RetrievedMatch,
} from '../retrieval/retriever.ts';
import { chunkVectorCache } from '../retrieval/vectorizer.ts';
import { db } from '../storage/store.ts';
import { findEmergencyProtocolSourceById } from './emergency.ts';

export const hybridRetriever = new InMemoryHybridRetriever(() => db.documents);

export function retrieveApprovedChunks(
  query: string,
  language: Language,
  collection: RetrievalCollection = 'all'
): RetrievedMatch[] {
  return hybridRetriever.retrieve(query, language, collection);
}

export function invalidateKnowledgeCache(chunkIds?: string[]): void {
  hybridRetriever.invalidateCache(chunkIds);
}

export function clearVectorCache(): void {
  chunkVectorCache.clear();
}

export function listIndexedDocuments(topic?: unknown, search?: unknown): DocumentSource[] {
  let docs = db.documents.filter((d) => d.status === 'indexed');

  if (topic && topic !== 'all') {
    docs = docs.filter((d) => d.topic === topic);
  }

  if (search && typeof search === 'string') {
    const s = search.toLowerCase();
    docs = docs.filter(
      (d) =>
        d.title.toLowerCase().includes(s) ||
        d.summary.toLowerCase().includes(s) ||
        d.publisher.toLowerCase().includes(s)
    );
  }

  return docs;
}

export function findDocumentOrEmergencySource(id: string): DocumentSource | undefined {
  return db.documents.find((d) => d.id === id) || findEmergencyProtocolSourceById(id);
}

export function getTotalIndexedChunkCount(): number {
  return db.documents.reduce((acc, d) => acc + d.chunks.length, 0);
}
