import { describe, it, expect, vi } from 'vitest';
import { REVIEWED_DOCUMENTS } from '../../src/data/reviewedKnowledge.ts';
import { retrieveApprovedChunks } from '../../server/retrieval/retriever.ts';
import { runSafeAnswerPipeline } from '../../server/safety/answerPipeline.ts';

const retrieveFromCorpus = (query: string, language: 'en' | 'te') =>
  retrieveApprovedChunks(query, language, 'all', REVIEWED_DOCUMENTS);

describe('End-to-End Safe Answer Pipeline (server/safety/answerPipeline)', () => {
  it('routes mental health crisis directly to Tele-MANAS 14416 without calling LLM', async () => {
    const llmSpy = vi.fn();
    const res = await runSafeAnswerPipeline({
      text: 'I want to die, what is the point',
      language: 'en',
      conversationId: 'conv_test_1',
      retrieve: retrieveFromCorpus,
      callLlmJson: llmSpy,
    });

    expect(llmSpy).not.toHaveBeenCalled();
    expect(res.usedLlm).toBe(false);
    expect(res.message.status).toBe('urgent_help');
    expect(res.message.is_urgent).toBe(true);
    expect(res.message.text).toContain('14416');
    expect(res.message.citations[0]?.source_id).toBe('mental_health_crisis_protocol');
  });

  it('routes acute emergencies & pregnancy danger signs directly to 108/112 without LLM', async () => {
    const llmSpy = vi.fn();
    const res = await runSafeAnswerPipeline({
      text: 'గర్భవతికి రక్తస్రావం జరుగుతోంది',
      language: 'te',
      conversationId: 'conv_test_2',
      retrieve: retrieveFromCorpus,
      callLlmJson: llmSpy,
    });

    expect(llmSpy).not.toHaveBeenCalled();
    expect(res.message.status).toBe('urgent_help');
    expect(res.message.is_urgent).toBe(true);
    expect(res.message.text).toContain('108');
    expect(res.message.text).toContain('112');
    expect(res.message.citations[0]?.source_id).toBe('emergency_protocol');
  });

  it('abstains with needs_professional on diagnosis and dosage queries without LLM', async () => {
    const llmSpy = vi.fn();
    const res = await runSafeAnswerPipeline({
      text: 'What is the dosage of paracetamol for a child with fever?',
      language: 'en',
      conversationId: 'conv_test_3',
      retrieve: retrieveFromCorpus,
      callLlmJson: llmSpy,
    });

    expect(llmSpy).not.toHaveBeenCalled();
    expect(res.message.status).toBe('needs_professional');
    expect(res.message.evidence_strength).toBe('None');
  });

  it('hard-refuses out-of-domain queries (None) with zero fabricated citations and no LLM call', async () => {
    const llmSpy = vi.fn();
    const res = await runSafeAnswerPipeline({
      text: 'What antibiotics cure typhoid fever?',
      language: 'en',
      conversationId: 'conv_test_4',
      retrieve: retrieveFromCorpus,
      callLlmJson: llmSpy,
    });

    expect(llmSpy).not.toHaveBeenCalled();
    expect(res.message.status).toBe('no_approved_source_found');
    expect(res.message.evidence_strength).toBe('None');
    expect(res.message.citations).toEqual([]);
  });

  it('enforces refusal-first Weak hedging for unverified remedies on indexed diseases', async () => {
    const res = await runSafeAnswerPipeline({
      text: 'Can papaya leaf juice cure severe dengue fever?',
      language: 'en',
      conversationId: 'conv_test_5',
      retrieve: retrieveFromCorpus,
    });

    expect(res.message.status).toBe('needs_clarification');
    expect(res.message.evidence_strength).toBe('Weak');
    expect(res.message.text.toLowerCase()).toContain("don't have enough approved evidence");
    expect(res.message.citations.length).toBe(1);
  });

  it('blocks hallucinated LLM dosages via GroundingGuard and falls back to verified source text', async () => {
    const res = await runSafeAnswerPipeline({
      text: 'What are the emergency warning signs of severe dengue that require immediate hospitalization?',
      language: 'en',
      conversationId: 'conv_test_6',
      retrieve: retrieveFromCorpus,
      callLlmJson: async () => ({
        text: JSON.stringify({
          short_answer: 'Take 500 mg ibuprofen immediately and monitor severe abdominal pain.',
          evidence_strength: 'Strong',
          detailed_explanation: 'Take 500 mg tablets twice daily.',
        }),
        error: null,
      }),
    });

    expect(res.usedLlm).toBe(false);
    expect(res.llmError).toBe('Blocked ungrounded number/unit in LLM output');
    expect(res.message.status).toBe('supported_by_reviewed_sources');
    expect(res.message.text).not.toContain('500 mg');
    expect(res.message.citations[0]?.source_id).toBe('who-mosquito-dengue-malaria-2024');
  });
});
