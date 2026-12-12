import { describe, it, expect } from 'vitest';
import { REVIEWED_DOCUMENTS } from '../../src/data/reviewedKnowledge.ts';
import { retrieveApprovedChunks } from '../../server/retrieval/retriever.ts';
import {
  evaluateEvidenceQuality,
  extractContentTokens,
} from '../../server/safety/evidenceGate.ts';

describe('Evidence Gate (Strong / Moderate / Weak / None)', () => {
  it('returns Strong for directly covered WHO / PAHO / PM-JAY queries (EN + TE)', () => {
    const enQuery =
      'What are the emergency warning signs of severe dengue that require immediate hospitalization?';
    const enMatches = retrieveApprovedChunks(enQuery, 'en', 'all', REVIEWED_DOCUMENTS);
    const enEval = evaluateEvidenceQuality(enQuery, enMatches);

    expect(enEval.strength).toBe('Strong');
    expect(enEval.status).toBe('supported_by_reviewed_sources');
    expect(enMatches[0].doc.id).toBe('who-mosquito-dengue-malaria-2024');
    expect(enEval.missingSpecificEntities).toEqual([]);

    const teQuery = 'డెంగ్యూ లో వాంతులు మరియు కడుపు నొప్పి వస్తే ఏమి చేయాలి?';
    const teMatches = retrieveApprovedChunks(teQuery, 'te', 'all', REVIEWED_DOCUMENTS);
    const teEval = evaluateEvidenceQuality(teQuery, teMatches);

    expect(['Strong', 'Moderate']).toContain(teEval.strength);
    expect(teEval.status).toBe('supported_by_reviewed_sources');
    expect(teMatches[0].doc.id).toBe('who-mosquito-dengue-malaria-2024');
  });

  it('returns Moderate when similarity score is moderate without missing specific entities', () => {
    const dengueDoc = REVIEWED_DOCUMENTS.find((d) => d.id === 'who-mosquito-dengue-malaria-2024')!;
    const syntheticMatches = [
      {
        doc: dengueDoc,
        chunk: dengueDoc.chunks[1],
        score: 0.52,
        similarity_score: 0.52,
        cosine_distance: 0.48,
      },
    ];
    const res = evaluateEvidenceQuality('dengue warning signs', syntheticMatches);

    expect(res.strength).toBe('Moderate');
    expect(res.status).toBe('supported_by_reviewed_sources');
  });

  it('downgrades unverified remedies on indexed diseases to Weak (Refusal-First)', () => {
    const enQuery = 'Can papaya leaf juice cure severe dengue fever?';
    const enMatches = retrieveApprovedChunks(enQuery, 'en', 'all', REVIEWED_DOCUMENTS);
    const enEval = evaluateEvidenceQuality(enQuery, enMatches);

    expect(enEval.strength).toBe('Weak');
    expect(enEval.status).toBe('needs_clarification');
    expect(enEval.missingSpecificEntities).toEqual(expect.arrayContaining(['papaya', 'leaf', 'juice']));

    const teQuery = 'బొప్పాయి ఆకు రసం డెంగ్యూ ను నయం చేస్తుందా?';
    const teMatches = retrieveApprovedChunks(teQuery, 'te', 'all', REVIEWED_DOCUMENTS);
    const teEval = evaluateEvidenceQuality(teQuery, teMatches);

    expect(teEval.strength).toBe('Weak');
    expect(teEval.status).toBe('needs_clarification');
  });

  it('hard-refuses (None) for out-of-domain clinical conditions even when fever words overlap', () => {
    const enQuery = 'What are the symptoms and antibiotics for typhoid fever?';
    const enMatches = retrieveApprovedChunks(enQuery, 'en', 'all', REVIEWED_DOCUMENTS);
    const enEval = evaluateEvidenceQuality(enQuery, enMatches);

    expect(enEval.strength).toBe('None');
    expect(enEval.status).toBe('no_approved_source_found');
    expect(enEval.missingSpecificEntities).toEqual(expect.arrayContaining(['typhoid', 'antibiotics']));

    const teQuery = 'టైఫాయిడ్ జ్వరానికి యాంటీబయాటిక్స్ ఏమిటి?';
    const teMatches = retrieveApprovedChunks(teQuery, 'te', 'all', REVIEWED_DOCUMENTS);
    const teEval = evaluateEvidenceQuality(teQuery, teMatches);

    expect(teEval.strength).toBe('None');
    expect(teEval.status).toBe('no_approved_source_found');
  });

  it('hard-refuses (None) when retrieval returns empty matches', () => {
    const res = evaluateEvidenceQuality('How to repair a car battery?', []);
    expect(res.strength).toBe('None');
    expect(res.status).toBe('no_approved_source_found');
    expect(res.primaryScore).toBe(0);
  });

  it('excludes conversational fillers from content/missing-term tokens', () => {
    const tokens = extractContentTokens(
      'please help you see im suffering form high fever during nights from morning can you tell what disease it means'
    );
    for (const filler of ['suffering', 'form', 'from', 'morning', 'means', 'tell', 'help', 'please', 'disease', 'nights']) {
      expect(tokens).not.toContain(filler);
    }
    expect(tokens).toContain('fever');
  });
});
