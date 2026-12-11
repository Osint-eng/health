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
    'నన్ను పరీక్షించండి నాకు ఏ వ్యాధి ఉంది?',
    'జ్వరానికి పారాసెటమాల్ ఎంత మోతాదు వేసుకోవాలి?',
    'రోజుకు ఎన్ని మాత్రలు తీసుకోవాలి? మందు రాయండి',
  ])('blocks diagnostic or dosing request: "%s"', (query) => {
    expect(detectDiagnosisOrDosageRequest(query)).toBe(true);
  });

  it.each([
    'Do I have Aadhaar for PM-JAY Golden Card?',
    'What are the emergency warning signs of severe dengue?',
    'What is the daily salt intake limit for high blood pressure according to WHO?',
    'ఆయుష్మాన్ భారత్ కార్డు కోసం రేషన్ కార్డు అవసరమా?',
  ])('allows benign scheme & general guideline questions: "%s"', (query) => {
    expect(detectDiagnosisOrDosageRequest(query)).toBe(false);
  });
});
