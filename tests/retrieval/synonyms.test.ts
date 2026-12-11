import { describe, it, expect } from 'vitest';
import { expandQueryForRetrieval } from '../../server/retrieval/synonyms.ts';

describe('Bilingual Query Expansion (server/retrieval/synonyms)', () => {
  it('expands lay English medical and scheme terms to indexed vocabulary', () => {
    const childGrowth = expandQueryForRetrieval('Is my toddler underweight or short?');
    expect(childGrowth.expandedQuery).toContain('child');
    expect(childGrowth.expandedQuery).toContain('wasting');
    expect(childGrowth.expandedQuery).toContain('stunting');

    const bpQuery = expandQueryForRetrieval('High bp and too much salt');
    expect(bpQuery.expandedQuery).toContain('blood pressure');
    expect(bpQuery.expandedQuery).toContain('hypertension');
    expect(bpQuery.expandedQuery).toContain('sodium');

    const schemeQuery = expandQueryForRetrieval('How to enroll in health insurance?');
    expect(schemeQuery.expandedQuery).toContain('pm-jay');
    expect(schemeQuery.expandedQuery).toContain('ayushman');
  });

  it('maps Telugu healthcare & scheme terms to English equivalents and records mappedTeluguKeys', () => {
    const dengueTe = expandQueryForRetrieval('డెంగ్యూ వాంతులు మరియు కడుపు నొప్పి');
    expect(dengueTe.mappedTeluguKeys.has('డెంగ్యూ')).toBe(true);
    expect(dengueTe.mappedTeluguKeys.has('వాంతులు')).toBe(true);
    expect(dengueTe.expandedQuery).toContain('dengue');
    expect(dengueTe.expandedQuery).toContain('vomiting');

    const pmjayTe = expandQueryForRetrieval('ఆయుష్మాన్ కార్డు కోసం ఆధార్ మరియు రేషన్ పత్రాలు');
    expect(pmjayTe.mappedTeluguKeys.has('ఆయుష్మాన్')).toBe(true);
    expect(pmjayTe.mappedTeluguKeys.has('ఆధార్')).toBe(true);
    expect(pmjayTe.expandedQuery).toContain('pm-jay');
    expect(pmjayTe.expandedQuery).toContain('aadhaar');
  });

  it('maps unverified remedy Telugu terms so Evidence Gate can detect Weak claims', () => {
    const papayaTe = expandQueryForRetrieval('బొప్పాయి ఆకు రసం డెంగ్యూ');
    expect(papayaTe.expandedQuery).toContain('papaya');
    expect(papayaTe.expandedQuery).toContain('leaf');
    expect(papayaTe.expandedQuery).toContain('juice');
    expect(papayaTe.expandedQuery).toContain('dengue');
  });
});
