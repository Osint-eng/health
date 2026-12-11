import { describe, it, expect } from 'vitest';
import { REVIEWED_DOCUMENTS } from '../../src/data/reviewedKnowledge.ts';
import type { DocumentSource } from '../../src/types/index.ts';
import { retrieveApprovedChunks } from '../../server/retrieval/retriever.ts';

describe('Hybrid Retriever (server/retrieval/retriever)', () => {
  it('ranks the matching WHO/PAHO/NHA document #1 for core English queries', () => {
    const dengue = retrieveApprovedChunks(
      'emergency warning signs of severe dengue hospitalization',
      'en',
      'all',
      REVIEWED_DOCUMENTS
    );
    expect(dengue.length).toBeGreaterThan(0);
    expect(dengue[0].doc.id).toBe('who-mosquito-dengue-malaria-2024');

    const growth = retrieveApprovedChunks(
      'How should parents interpret WHO child growth percentiles and z-scores?',
      'en',
      'all',
      REVIEWED_DOCUMENTS
    );
    expect(growth.length).toBeGreaterThan(0);
    expect(growth[0].doc.id).toBe('who-child-growth-standards-2024');

    const pmjay = retrieveApprovedChunks(
      'Ayushman Bharat PM-JAY cashless 5 lakh eligibility and documents',
      'en',
      'all',
      REVIEWED_DOCUMENTS
    );
    expect(pmjay.length).toBeGreaterThan(0);
    expect(pmjay[0].doc.id).toBe('pmjay-official-scheme-2024');
  });

  it('retrieves cross-lingually for Telugu queries via bilingual expansion', () => {
    const teFever = retrieveApprovedChunks(
      'జ్వరం తగ్గడానికి ఇంట్లో తీసుకోవాల్సిన జాగ్రత్తలు మరియు ఓఆర్ఎస్ ద్రవాలు',
      'te',
      'all',
      REVIEWED_DOCUMENTS
    );
    expect(teFever.length).toBeGreaterThan(0);
    expect(teFever[0].doc.id).toBe('paho-who-fever-symptoms-2024');

    const teDiabetes = retrieveApprovedChunks(
      'మధుమేహం షుగర్ నియంత్రణకు ఆహారం మరియు వ్యాయామం',
      'te',
      'all',
      REVIEWED_DOCUMENTS
    );
    expect(teDiabetes.length).toBeGreaterThan(0);
    expect(teDiabetes[0].doc.id).toBe('who-type2-diabetes-2024');
  });

  it('respects collection filters (approved_health_knowledge vs scheme_knowledge)', () => {
    const healthOnly = retrieveApprovedChunks(
      'PM-JAY hospital cashless health insurance',
      'en',
      'approved_health_knowledge',
      REVIEWED_DOCUMENTS
    );
    expect(healthOnly.every((m) => m.doc.collection_name === 'approved_health_knowledge')).toBe(true);

    const schemeOnly = retrieveApprovedChunks(
      'PM-JAY hospital cashless health insurance',
      'en',
      'scheme_knowledge',
      REVIEWED_DOCUMENTS
    );
    expect(schemeOnly.length).toBeGreaterThan(0);
    expect(schemeOnly.every((m) => m.doc.collection_name === 'scheme_knowledge')).toBe(true);
  });

  it('excludes non-indexed (draft / archived) documents and returns descending scores', () => {
    const clonedDocs: DocumentSource[] = structuredClone(REVIEWED_DOCUMENTS).map((doc) =>
      doc.id === 'who-mosquito-dengue-malaria-2024' ? { ...doc, status: 'draft' } : doc
    );
    const results = retrieveApprovedChunks('severe dengue warning signs', 'en', 'all', clonedDocs);
    expect(results.some((m) => m.doc.id === 'who-mosquito-dengue-malaria-2024')).toBe(false);

    for (let i = 1; i < results.length; i++) {
      expect(results[i - 1].score).toBeGreaterThanOrEqual(results[i].score);
    }
  });
});
