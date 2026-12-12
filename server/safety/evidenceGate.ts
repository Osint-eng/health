import { TELUGU_APPROVED_PASSAGES } from '../../src/data/reviewedKnowledge.ts';
import type { EvidenceStatus, EvidenceStrength } from '../../src/types/index.ts';
import type { RetrievedMatch } from '../retrieval/retriever.ts';
import { RETRIEVAL_STOPWORDS, TELUGU_STOPWORDS, expandQueryForRetrieval } from '../retrieval/synonyms.ts';

export const QUERY_STOPWORDS = new Set([
  ...RETRIEVAL_STOPWORDS,
  'done', 'doing', 'having', 'into', 'onto', 'upon', 'there', 'them', 'more', 'most',
  'other', 'such', 'only', 'needs', 'needed', 'using', 'based', 'according', 'between',
  'patient', 'patients', 'health', 'healthcare', 'medical', 'clinical', 'doctor', 'hospital',
  'care', 'use', 'take', 'information', 'guideline', 'guidelines', 'official', 'approved',
  'reviewed', 'document', 'documents', 'source', 'sources', 'apply', 'required', 'indicate',
  'requires', 'immediate', 'immediately', 'urgent', 'evaluate', 'evaluation', 'interpret',
  'parents', 'generate', 'standard', 'standards', 'cure', 'treat', 'treatment', 'remedy',
  'safe', 'okay', 'good', 'bad', 'mean', 'means', 'meaning', 'properly', 'keep', 'steady',
  'sign', 'signs', 'suffering', 'suffer', 'suffered', 'form', 'morning', 'evening',
  'afternoon', 'help', 'helping', 'helped', 'disease', 'diseases', 'illness', 'illnesses',
  'condition', 'conditions', 'problem', 'problems', 'issue', 'issues', 'see', 'seeing',
  'during', 'feel', 'feeling', 'felt', 'getting', 'got', 'wondering', 'asking', 'ask',
  'recently', 'lately', 'currently', 'actually', 'really', 'very', 'just', 'today',
  'yesterday', 'days', 'nights'
]);

export const OUT_OF_DOMAIN_ENTITIES = new Set([
  'typhoid', 'cancer', 'tumor', 'covid', 'coronavirus', 'corona',
  'surgery', 'surgical', 'fracture', 'kidney', 'renal',
  'liver', 'hepatic', 'asthma', 'thyroid', 'migraine', 'arthritis', 'cholesterol',
  'pneumonia', 'cholera', 'hepatitis', 'hiv', 'aids',
  'jaundice', 'ulcer', 'appendix', 'appendicitis', 'chickenpox', 'chikungunya',
  'zika', 'ebola', 'quantum', 'computer', 'supercomputers', 'battery', 'repair',
  'weather', 'car'
]);

export const UNVERIFIED_REMEDY_ENTITIES = new Set([
  'papaya', 'herbal', 'ayurveda', 'ayurvedic', 'homeopathy', 'homeopathic',
  'vitamin', 'vitamins', 'supplement', 'supplements', 'garlic', 'turmeric',
  'ginger', 'coconut', 'honey', 'neem', 'tulsi', 'leaf', 'juice'
]);

export const SPECIFIC_CLINICAL_ENTITIES = new Set([
  ...OUT_OF_DOMAIN_ENTITIES,
  ...UNVERIFIED_REMEDY_ENTITIES,
  'antibiotic', 'antibiotics', 'amoxicillin', 'azithromycin', 'ibuprofen',
  'aspirin', 'paracetamol', 'acetaminophen', 'dolo'
]);

export function matchesWholeWordInSet(token: string, wordSet: Set<string>, strictExactOnly: boolean): boolean {
  if (wordSet.has(token)) return true;
  // Whole-word plural/singular only for strict clinical/out-of-domain entities (never substring slicing!)
  if (strictExactOnly) {
    if (wordSet.has(token + 's')) return true;
    if (token.endsWith('s') && token.length > 3 && wordSet.has(token.slice(0, -1))) return true;
    return false;
  }
  // Safe whole-word morphological variants (still strictly whole-word membership in wordSet)
  if (wordSet.has(token + 's') || wordSet.has(token + 'es')) return true;
  if (token.endsWith('s') && token.length > 3 && wordSet.has(token.slice(0, -1))) return true;
  if (token.endsWith('es') && token.length > 4 && wordSet.has(token.slice(0, -2))) return true;
  if (token.endsWith('ies') && token.length > 4 && wordSet.has(token.slice(0, -3) + 'y')) return true;
  if (token.endsWith('ing') && token.length > 5) {
    const base = token.slice(0, -3);
    if (wordSet.has(base) || wordSet.has(base + 'e')) return true;
  }
  if (token.endsWith('ed') && token.length > 4) {
    const base = token.slice(0, -2);
    if (wordSet.has(base) || wordSet.has(base + 'e')) return true;
  }
  return false;
}

export function extractConciseSentences(text: string, maxChars = 190): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxChars) return cleaned;
  const sentences = cleaned.match(/[^.!?]+[.!?]+/g) || [cleaned];
  let out = '';
  for (const s of sentences) {
    const trimmed = s.trim();
    if (!out) {
      out = trimmed.length <= maxChars ? trimmed : trimmed.slice(0, maxChars - 1).replace(/\s+\S*$/, '') + '…';
      if (out.length >= maxChars * 0.65) break;
    } else if (out.length + 1 + trimmed.length <= maxChars) {
      out += ' ' + trimmed;
    } else {
      break;
    }
  }
  return out;
}

export interface EvidenceEvaluation {
  strength: EvidenceStrength;
  status: EvidenceStatus;
  primaryScore: number;
  coverageRatio: number;
  matchedTerms: string[];
  missingTerms: string[];
  missingSpecificEntities: string[];
}

export function extractContentTokens(query: string): string[] {
  const { expandedQuery, mappedTeluguKeys } = expandQueryForRetrieval(query);
  const rawWords = expandedQuery
    .toLowerCase()
    .split(/[^a-z0-9\u0C00-\u0C7F]+/)
    .filter(Boolean);

  const tokens: string[] = [];
  for (const w of rawWords) {
    const isTelugu = /[\u0C00-\u0C7F]/.test(w);
    if (isTelugu) {
      if (TELUGU_STOPWORDS.has(w) || w.length < 2) continue;
      // If this Telugu word was already mapped into English concepts via TELUGU_EXPANSION_MAP,
      // avoid keeping a duplicate un-stemmable Telugu string that would unfairly lower coverageRatio
      let alreadyMapped = false;
      for (const mappedKey of mappedTeluguKeys) {
        if (w.includes(mappedKey) || mappedKey.includes(w)) {
          alreadyMapped = true;
          break;
        }
      }
      if (!alreadyMapped) {
        tokens.push(w);
      }
    } else {
      if (w.length < 3 || QUERY_STOPWORDS.has(w)) continue;
      tokens.push(w);
    }
  }
  return Array.from(new Set(tokens));
}

export function evaluateEvidenceQuality(query: string, matches: RetrievedMatch[]): EvidenceEvaluation {
  if (!matches || matches.length === 0) {
    return {
      strength: 'None',
      status: 'no_approved_source_found',
      primaryScore: 0,
      coverageRatio: 0,
      matchedTerms: [],
      missingTerms: extractContentTokens(query),
      missingSpecificEntities: [],
    };
  }

  const topMatches = matches.slice(0, 3);
  const primaryScore = topMatches[0].similarity_score;
  const topicTeluguContext = topMatches
    .map((m) => {
      const te = TELUGU_APPROVED_PASSAGES.find((p) => p.topic === m.chunk.topic);
      return te ? `${te.title} ${te.short_answer} ${te.detail}` : '';
    })
    .join(' ');
  const combinedCorpus = (
    topMatches
      .map((m) => `${m.doc.title} ${m.chunk.title} ${m.chunk.section} ${m.chunk.text} ${m.chunk.keywords.join(' ')}`)
      .join(' ') +
    ' ' +
    topicTeluguContext
  ).toLowerCase();

  // Whole-word corpus index (prevents "liver" matching "deliver", "car" matching "care", "cancer" matching "cancel")
  const corpusWords = new Set(
    combinedCorpus.split(/[^a-z0-9\u0C00-\u0C7F]+/).filter(Boolean)
  );

  const contentTokens = extractContentTokens(query);
  const matchedTerms: string[] = [];
  const missingTerms: string[] = [];
  const missingSpecificEntities: string[] = [];
  const missingOutOfDomainEntities: string[] = [];
  const missingNonRemedySpecificEntities: string[] = [];

  for (const token of contentTokens) {
    const isSpecific = SPECIFIC_CLINICAL_ENTITIES.has(token);
    const isPresent = matchesWholeWordInSet(token, corpusWords, isSpecific);

    if (isPresent) {
      matchedTerms.push(token);
    } else {
      missingTerms.push(token);
      if (isSpecific) {
        missingSpecificEntities.push(token);
        if (!UNVERIFIED_REMEDY_ENTITIES.has(token)) {
          missingNonRemedySpecificEntities.push(token);
        }
      }
      if (OUT_OF_DOMAIN_ENTITIES.has(token)) {
        missingOutOfDomainEntities.push(token);
      }
    }
  }

  const coverageRatio = contentTokens.length > 0 ? matchedTerms.length / contentTokens.length : 0;

  const isRemedyOnIndexedCondition =
    missingOutOfDomainEntities.length === 0 &&
    missingNonRemedySpecificEntities.length === 0 &&
    missingSpecificEntities.some((t) => UNVERIFIED_REMEDY_ENTITIES.has(t)) &&
    matchedTerms.length >= 1;

  // Hard Refusal ('None'): Out-of-domain entity missing, very low score, or zero core topic overlap
  if (
    (!isRemedyOnIndexedCondition && primaryScore < 0.34) ||
    (isRemedyOnIndexedCondition && primaryScore < 0.25) ||
    matchedTerms.length === 0 ||
    coverageRatio < 0.24 ||
    missingOutOfDomainEntities.length > 0 ||
    (missingNonRemedySpecificEntities.length > 0 && coverageRatio < 0.42)
  ) {
    return {
      strength: 'None',
      status: 'no_approved_source_found',
      primaryScore,
      coverageRatio: Number(coverageRatio.toFixed(2)),
      matchedTerms,
      missingTerms,
      missingSpecificEntities,
    };
  }

  // Weak Evidence ('Weak'): Partial overlap, modest score, or query asks about an uncovered remedy/intervention
  if (
    primaryScore < 0.42 ||
    (primaryScore < 0.50 && coverageRatio < 0.70) ||
    coverageRatio < 0.48 ||
    missingSpecificEntities.length > 0
  ) {
    return {
      strength: 'Weak',
      status: 'needs_clarification',
      primaryScore,
      coverageRatio: Number(coverageRatio.toFixed(2)),
      matchedTerms,
      missingTerms,
      missingSpecificEntities,
    };
  }

  // Strong Evidence ('Strong'): High vector+lexical alignment AND strong concept coverage AND zero missing specific entities
  if (primaryScore >= 0.60 && coverageRatio >= 0.64 && missingSpecificEntities.length === 0) {
    return {
      strength: 'Strong',
      status: 'supported_by_reviewed_sources',
      primaryScore,
      coverageRatio: Number(coverageRatio.toFixed(2)),
      matchedTerms,
      missingTerms,
      missingSpecificEntities,
    };
  }

  // Moderate Evidence
  return {
    strength: 'Moderate',
    status: 'supported_by_reviewed_sources',
    primaryScore,
    coverageRatio: Number(coverageRatio.toFixed(2)),
    matchedTerms,
    missingTerms,
    missingSpecificEntities,
  };
}
