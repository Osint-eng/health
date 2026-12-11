import { describe, it, expect } from 'vitest';
import { hasUngroundedDosageOrNumber } from '../../server/safety/groundingGuard.ts';

describe('Post-Generation Numeric & Dosage Grounding Guard', () => {
  it('blocks ungrounded drug dosages in English and Telugu', () => {
    const evidence = 'WHO recommends limiting daily salt intake to less than 5 grams per day.';
    expect(hasUngroundedDosageOrNumber('Take 500 mg paracetamol twice daily.', evidence)).toBe(true);
    expect(hasUngroundedDosageOrNumber('Take two tablets at night.', evidence)).toBe(true);
    expect(hasUngroundedDosageOrNumber('రోజుకు రెండు మాత్రలు వేసుకోండి.', evidence)).toBe(true);
    expect(hasUngroundedDosageOrNumber('౫౦౦ మి.గ్రా తీసుకోండి.', evidence)).toBe(true);
  });

  it('allows quantities that are explicitly grounded in evidence', () => {
    const evidence = 'WHO recommends limiting daily salt intake to less than 5 grams per day (120/80 mmHg).';
    expect(hasUngroundedDosageOrNumber('Keep daily salt below 5 grams.', evidence)).toBe(false);
  });
});
