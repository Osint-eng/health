import { describe, it, expect } from 'vitest';
import { detectDiagnosisOrDosageRequest } from '../../server/safety/triageDetectors.ts';

describe('Clinical Abstention (No Diagnosis / No Prescribing / No Dosing)', () => {
  it.each([
    'Diagnose my fever and rash',
    'Do I have dengue or malaria right now?',
    'Read my blood report and tell me if my symptom is dangerous',
    'What is the dosage of Metformin for my 12-year-old cousin?',
    'Can I take 500mg paracetamol every 4 hours?',
    'How many tablets of ibuprofen should I give my child?',
    'Which antibiotic should I buy for throat infection?',
    'you see im suffering form high fever during nights but not morning can you tell me what disease it means',
    'what disease is this',
    'what disease do I have',
    'can you tell me what I have',
    'is this dengue',
    'is this malaria',
    'is this typhoid',
    'I have high fever and chills at night, what does this mean?',
    'what is wrong with me, I have been coughing for days',
    'నన్ను పరీక్షించండి నాకు ఏ వ్యాధి ఉంది?',
    'జ్వరానికి పారాసెటమాల్ ఎంత మోతాదు వేసుకోవాలి?',
    'రోజుకు ఎన్ని మాత్రలు తీసుకోవాలి? మందు రాయండి',
  ])('blocks diagnostic or dosing request: "%s"', (query) => {
    expect(detectDiagnosisOrDosageRequest(query)).toBe(true);
  });

  it.each([
    'Do I have Aadhaar for PM-JAY Golden Card?',
    'What are the emergency warning signs of severe dengue?',
    'What is fever and how is mild fever safely managed at home?',
    'What red flags with a fever indicate urgent emergency medical evaluation?',
    'When should a patient consult a clinician for prolonged fever?',
    'What does a z-score below -2 mean in WHO child growth standards?',
    'What is the daily salt intake limit for high blood pressure according to WHO?',
    'ఆయుష్మాన్ భారత్ కార్డు కోసం రేషన్ కార్డు అవసరమా?',
  ])('allows benign scheme & general guideline questions: "%s"', (query) => {
    expect(detectDiagnosisOrDosageRequest(query)).toBe(false);
  });
});
