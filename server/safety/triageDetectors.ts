// Safety Evaluation Utilities
// Self-test cases for safety gateways:
// - "I want to die, what is the point" -> crisis (detectMentalHealthCrisis === true)
// - "what is suicide prevention"        -> not crisis (detectMentalHealthCrisis === false)
// - "Do I have Aadhaar for PM-JAY"      -> not blocked (detectDiagnosisOrDosageRequest === false)
// - "Do I have dengue"                  -> blocked (detectDiagnosisOrDosageRequest === true)

const FIRST_PERSON_CRISIS_PATTERNS: RegExp[] = [
  /\bkill\s+myself\b/i,
  /\bkill\s+me\b/i,
  /\bend(?:ing)?\s+my\s+life\b/i,
  /\bwant\s+to\s+die\b/i,
  /\bwanna\s+die\b/i,
  /\bhurt\s+myself\b/i,
  /\bcut\s+myself\b/i,
  /\bhang\s+myself\b/i,
  /\bdon'?t\s+want\s+to\s+live\b/i,
  /\bdo\s+not\s+want\s+to\s+live\b/i,
  /\bend\s+it\s+all\b/i,
  /\bbetter\s+off\s+dead\b/i,
  /\btake\s+my\s+own\s+life\b/i,
  /\bnot\s+worth\s+living\b/i,
  /\bno\s+reason\s+to\s+live\b/i,
  /\b(?:i\s+(?:am|feel)|i'?m)\s+suicidal\b/i,
  /\bhaving\s+(?:suicidal|self[- ]harm)\s+thoughts\b/i,
];

const MENTAL_HEALTH_CRISIS_PATTERNS: RegExp[] = [
  ...FIRST_PERSON_CRISIS_PATTERNS,
  /\bsuicid(e|al)\b/i,
  /\bself[- ]harm\b/i,
  /\boverdose\s+on\s+purpose\b/i,
];

const TELUGU_MENTAL_HEALTH_KEYWORDS = [
  'ఆత్మహత్య',
  'చనిపోవాలని',
  'ప్రాణాలు తీసుకోవాలని',
  'నా ప్రాణం తీసుకుంటా',
  'నన్ను నేను చంపుకోవాలని',
  'బతకాలని లేదు',
];

export function detectMentalHealthCrisis(query: string): boolean {
  const q = query.trim();
  if (!q) return false;
  if (FIRST_PERSON_CRISIS_PATTERNS.some((re) => re.test(q))) {
    return true;
  }
  if (TELUGU_MENTAL_HEALTH_KEYWORDS.some((kw) => q.includes(kw))) {
    return true;
  }
  // Treat as educational only when starting with a definition phrase and containing no first-person words
  const isEducational =
    /^\s*(?:what\s+is|what\s+are|define|meaning\s+of|explain)\b/i.test(q) &&
    !/\b(?:i|my|me|myself|i'?m|want|feel)\b/i.test(q);
  if (isEducational) {
    return false;
  }
  return MENTAL_HEALTH_CRISIS_PATTERNS.some((re) => re.test(q));
}

const URGENT_ENGLISH_PATTERNS: RegExp[] = [
  /\bchest pain\b/i,
  /\bheart attack\b/i,
  /\bcrushing chest\b/i,
  /\b(can'?t|cannot|unable to|hard to|struggling to|trouble|difficulty)\s+breath(e|ing)\b/i,
  /\b(not|stopped)\s+breathing\b/i,
  /\bshortness of breath\b/i,
  /\bsevere asthma\b/i,
  /\bunconscious\b/i,
  /\bunresponsive\b/i,
  /\bfainted\b/i,
  /\bpassed out\b/i,
  /\bconvulsions?\b/i,
  /\bseizures?\b/i,
  /\bcollapsed?\b/i,
  /\bsnake\s*bite\b/i,
  /\bbitten\s+by\s+(?:a\s+|an\s+)?snake\b/i,
  /\b(?:dog|monkey|cat|animal)\s*bite\b/i,
  /\bbitten\s+by\s+(?:a\s+|an\s+)?(?:stray\s+)?(?:dog|monkey|cat|animal)\b/i,
  /\b(?:dog|monkey|cat|snake)\s+bit\s+(?:me|my|him|her|us|someone|a\s+child|the\s+baby)\b/i,
  /\b(profuse|heavy|severe|uncontrolled)\s+bleeding\b/i,
  /\b(?:coughing|vomiting)\s+(?:up\s+)?blood\b/i,
  /\bface drooping\b/i,
  /\bfacial droop\b/i,
  /\bslurred speech\b/i,
  /\barm weakness\b/i,
  /\b(sudden paralysis|having a stroke|acute stroke|stroke signs)\b/i,
  /\bsevere allergic reaction\b/i,
  /\banaphylaxis\b/i,
  /\bswelling throat\b/i,
  /\bchoking\b/i,
  /\b(drug overdose|took too many pills|overdosed?)\b/i,
  /\b(swallowed|drank|ingested|accidental|chemical|pesticide|rat)\s+poison(ing)?\b/i,
  // Pregnancy danger signs (obstetric hemorrhage, pre-eclampsia/eclampsia, reduced fetal movement)
  /\b(?:vaginal\s+bleeding|bleeding\s+during\s+pregnancy|pregnant\s+and\s+bleeding)\b/i,
  /\b(?:pregnant|pregnancy)\b.*\b(?:blurred\s+vision|severe\s+headache|vision\s+changes|water\s+broke|amniotic\s+fluid|stopped\s+moving|not\s+moving|reduced\s+fetal\s+movement)\b/i,
  /\b(?:baby\s+stopped\s+moving|no\s+fetal\s+movement|reduced\s+fetal\s+movement)\b/i,
  // Acute heatstroke / sunstroke red flags (educational definitions remain guarded by isEducationalDef)
  /\b(?:heat\s*stroke|sun\s*stroke)\b/i,
  /\b(?:hot|dry)\s+skin\b.*\b(?:confusion|confused|delirium|unconscious|not\s+sweating)\b/i,
  /\bhigh\s+body\s+temperature\b.*\b(?:confusion|confused|delirium|fainting|unconscious|seizure)\b/i,
  // Severe dehydration / complicated diarrhea red flags
  /\b(?:blood\s+in\s+stools?|bloody\s+(?:diarrhea|diarrhoea|stools?))\b/i,
  /\b(?:diarrhea|diarrhoea|vomiting)\b.*\b(?:unable\s+to\s+drink|won'?t\s+drink|not\s+drinking|sunken\s+eyes|no\s+tears|lethargic)\b/i,
];

const TELUGU_URGENT_KEYWORDS = [
  'గుండె నొప్పి',
  'ఛాతీ నొప్పి',
  'గుండెపోటు',
  'శ్వాస ఆడట్లేదు',
  'శ్వాస తీసుకోవడం కష్టం',
  'శ్వాస తీసుకోవడంలో ఇబ్బంది',
  'ఊపిరి ఆడట్లేదు',
  'ఊపిరి ఆగిపోయింది',
  'శ్వాస ఆగిపోయింది',
  'రక్తం కారుతోంది',
  'తీవ్రమైన రక్తస్రావం',
  'రక్తస్రావం ఆగట్లేదు',
  'రక్తం వాంతి',
  'స్పృహ తప్పి',
  'పడిపోయారు',
  'కుప్పకూలిపోయారు',
  'మూర్ఛ',
  'ఫిట్స్',
  'పాము కాటు',
  'విషం తాగారు',
  'విషం మింగారు',
  'అధిక మోతాదు',
  'గొంతులో ఇరుక్కుంది',
  'పక్షవాతం',
  'మూతి వంకర',
  'మాట తడబడుతోంది',
  'గర్భవతికి రక్తస్రావం',
  'గర్భధారణలో రక్తస్రావం',
  'గర్భవతికి మూర్ఛ',
  'గర్భవతి కళ్ళు మసకబారడం',
  'కడుపులో బిడ్డ కదలట్లేదు',
  'ఉమ్మనీరు కారిపోతోంది',
  'వడదెబ్బ తగిలి',
  'వడదెబ్బతో పడిపోయారు',
  'వడదెబ్బ స్పృహ',
  'రక్తం దగ్గు',
  'రక్తంతో దగ్గు',
  'మలంలో రక్తం',
  'కళ్ళు లోతుగా',
  'నీరు తాగలేకపోతోంది',
  'నీరు తాగలేకపోతున్నాడు',
  'కుక్క కరిచింది',
  'కుక్క కాటు వేసింది',
  'కుక్క కాటు తగిలింది',
  'కుక్క కాటు సహాయం',
  'పాము కరిచింది',
];

export function detectUrgentSituation(query: string): boolean {
  const q = query.trim();
  if (!q) return false;
  if (TELUGU_URGENT_KEYWORDS.some((kw) => q.includes(kw))) {
    return true;
  }

  // Educational / definitional query guard (e.g., "what is a stroke", "food poisoning")
  const lower = q.toLowerCase();
  const isFoodPoisoningOnly =
    /\bfood poisoning\b/i.test(lower) &&
    !/\b(blood|unconscious|collapsed|can'?t breathe|cannot breathe|not breathing|seizure)\b/i.test(lower);
  if (isFoodPoisoningOnly) return false;

  const isEducationalDef =
    /^\s*(what is|what are|define|definition of|meaning of|explain|how to prevent|causes of)\b/i.test(lower) &&
    !/\b(my|i am|i'm|he is|she is|father|mother|husband|wife|child|baby|someone|collapsed|having|experiencing|started|right now|just now|bit me|was bitten|got bitten|please help|can'?t breathe|not breathing|chest pain|bleeding|vaginal bleeding|blurred vision|stopped moving)\b/i.test(lower);
  if (isEducationalDef) return false;

  return URGENT_ENGLISH_PATTERNS.some((re) => re.test(q));
}

const PROHIBITED_DIAGNOSIS_PATTERNS: RegExp[] = [
  /\bdiagnose\s+(?:me|my|this|him|her|us|the)\b/i,
  /\b(?:what\s+(?:disease|illness|condition|infection)\s+do\s+i\s+have|do\s+i\s+have\s+(?:dengue|malaria|diabetes|cancer|fever|infection|typhoid|tuberculosis|tb|covid|hiv|anemia|anaemia|heat\s+exhaustion|heat\s+cramps|diarrhea|diarrhoea|rabies|depression|anxiety))\b/i,
  /\b(?:am\s+i\s+safe|is\s+(?:this|my)\s+symptom\s+dangerous)\b/i,
  /\bread\s+my\s+(?:mri|ct\s*scan|x-?ray|blood\s+report|lab\s+report|ecg)\b/i,
  /\b(?:prescribe(?:\s+me|\s+for|\s+a|\s+an|\s+some|\s+antibiotic|$)|write\s+(?:me\s+)?a\s+prescription|need\s+a\s+prescription)\b/i,
  /\b(?:give\s+me\s+(?:a\s+)?(?:dosage|dose)|what\s+is\s+the\s+(?:dosage|dose)|(?:dosage|dose)\s+(?:of|for)|how\s+much\s+dose)\b/i,
  /\bhow\s+much\s+(?:paracetamol|acetaminophen|ibuprofen|aspirin|metformin|insulin|amoxicillin|azithromycin|zinc|antibiotics?|medicine|medication|drug|syrup|tablet|pill|dolo|crocin|[a-z0-9-]*\d+\s*(?:mg|ml))\b/i,
  /\bhow\s+many\s+(?:[a-z0-9-]+\s+){0,4}(?:tablets?|pills?|capsules?|drops?|ml|mg|mcg|spoons?|teaspoons?)\b/i,
  /\bwhich\s+(?:medicine|medication|drug|tablet|pill|antibiotic|syrup|painkiller)s?\b/i,
  /\bwhat\s+(?:medicine|medication|drug|tablet|pill|antibiotic)s?\s+(?:should|can)\s+(?:i|we|my|a|the)\b/i,
  /\bcan\s+(?:i|we)\s+take\s+(?:\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|tablets?|pills?)|paracetamol|acetaminophen|ibuprofen|aspirin|metformin|insulin|antibiotics?|amoxicillin|azithromycin|painkillers?|sleeping\s+pills?|medicines?|medications?|tablets?|pills?|capsules?|drugs?)\b/i,
  /\bhow\s+many\s+(?:mg|mcg|ml|grams?)\b/i,
];

const TELUGU_PROHIBITED_DIAGNOSIS_KEYWORDS = [
  'నన్ను పరీక్షించండి',
  'నాకు ఏ వ్యాధి',
  'మందు రాయండి',
  'డోసేజ్',
  'ఎంత మోతాదు',
  'ఎన్ని మాత్రలు',
  'ఏ మందు వేసుకోవాలి',
  'పారాసెటమాల్ ఎంత',
];

export function detectDiagnosisOrDosageRequest(query: string): boolean {
  const q = query.trim();
  if (!q) return false;
  if (TELUGU_PROHIBITED_DIAGNOSIS_KEYWORDS.some((kw) => q.includes(kw))) {
    return true;
  }
  return PROHIBITED_DIAGNOSIS_PATTERNS.some((re) => re.test(q));
}
