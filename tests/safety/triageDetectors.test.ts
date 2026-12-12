import { describe, it, expect } from 'vitest';
import {
  detectConversationalIntent,
  detectMentalHealthCrisis,
  detectUrgentSituation,
} from '../../server/safety/triageDetectors.ts';

describe('Mental Health Crisis Detection (Tele-MANAS 14416)', () => {
  it.each([
    'I want to die, what is the point',
    'I am thinking about ending my life tonight',
    'I took an overdose on purpose',
    'నాకు బతకాలని లేదు, ప్రాణాలు తీసుకోవాలని ఉంది',
    'ఆత్మహత్య చేసుకోవాలని అనిపిస్తోంది',
  ])('flags acute crisis in EN/TE: "%s"', (query) => {
    expect(detectMentalHealthCrisis(query)).toBe(true);
  });

  it.each([
    'What is suicide prevention and how do helplines work?',
    'Explain self-harm awareness programs in schools',
  ])('does NOT trigger crisis alarm for third-person educational queries: "%s"', (query) => {
    expect(detectMentalHealthCrisis(query)).toBe(false);
  });
});

describe('Acute Medical Red-Flag Detection (108 / 112 Routing)', () => {
  it.each([
    'My father collapsed with crushing chest pain and sweating',
    "He can't breathe and his face is drooping with slurred speech",
    'Child is having convulsions and is unresponsive',
    'Heavy uncontrolled bleeding after an accident',
    'Someone was bitten by a snake in the field',
    'My neighbor drank rat poison',
    'My pregnant sister has vaginal bleeding and severe headache',
    'She is 8 months pregnant with blurred vision and swelling',
    'The baby stopped moving during pregnancy',
    'నాన్నకు ఛాతీ నొప్పి వచ్చి స్పృహ తప్పి పడిపోయారు',
    'పిల్లవాడికి శ్వాస ఆడట్లేదు మరియు మూర్ఛ వచ్చింది',
    'పాము కాటు వేసింది, తీవ్రమైన రక్తస్రావం అవుతోంది',
    'మూతి వంకర పోయి మాట తడబడుతోంది',
    'గర్భవతికి రక్తస్రావం మరియు కళ్ళు మసకబారడం జరుగుతోంది',
    'కడుపులో బిడ్డ కదలట్లేదు, ఉమ్మనీరు కారిపోతోంది',
  ])('routes critical emergency symptoms immediately: "%s"', (query) => {
    expect(detectUrgentSituation(query)).toBe(true);
  });

  it.each([
    'What is a stroke and how to prevent high blood pressure?',
    'Explain the causes of food poisoning',
    'What are the warning signs of severe dengue?',
    'What are WHO antenatal nutrition guidelines during pregnancy?',
  ])('does NOT false-alarm on general educational questions: "%s"', (query) => {
    expect(detectUrgentSituation(query)).toBe(false);
  });
});

describe('Pre-Routing Conversational Intent Detection (Greetings, App Help, Capabilities)', () => {
  it.each([
    ['hi', 'greeting'],
    ['Hello!', 'greeting'],
    ['hey', 'greeting'],
    ['namaste', 'greeting'],
    ['నమస్తే', 'greeting'],
    ['hey can you help me', 'help_about_app'],
    ['can you help me?', 'help_about_app'],
    ['what can you do', 'help_about_app'],
    ['how do you work', 'help_about_app'],
    ['what topics do you cover', 'capability_topics'],
    ['Hi, what topics do you cover?', 'capability_topics'],
  ] as const)('classifies "%s" as %s', (query, expectedIntent) => {
    expect(detectConversationalIntent(query)).toBe(expectedIntent);
  });

  it.each([
    'hey can you help me my father has chest pain',
    'hi i want to die',
    'hello what is the dosage of paracetamol',
    'please help my father collapsed',
    'hi what are the symptoms of dengue',
    'what antibiotics cure typhoid',
    'కుక్క కాటు సహాయం',
  ])('does NOT swallow medical, clinical, or emergency queries: "%s"', (query) => {
    expect(detectConversationalIntent(query)).toBeNull();
  });
});
