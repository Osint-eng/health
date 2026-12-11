const TELUGU_DIGITS_MAP: Record<string, string> = {
  '౦': '0', '౧': '1', '౨': '2', '౩': '3', '౪': '4',
  '౫': '5', '౬': '6', '౭': '7', '౮': '8', '౯': '9',
};

const WORD_NUMBER_MAP: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
  thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  hundred: 100, half: 0.5, quarter: 0.25,
  'ఒక': 1, 'రెండు': 2, 'మూడు': 3, 'నాలుగు': 4, 'ఐదు': 5,
  'ఆరు': 6, 'ఏడు': 7, 'ఎనిమిది': 8, 'తొమ్మిది': 9, 'పది': 10,
  'పదిహేను': 15, 'ఇరవై': 20, 'అరవై': 60, 'సగం': 0.5,
};

const UNIT_CANONICAL_MAP: Record<string, string> = {
  mg: 'mg', milligram: 'mg', milligrams: 'mg', 'మి.గ్రా': 'mg', 'ఎంజి': 'mg',
  mcg: 'mcg', ug: 'mcg', 'µg': 'mcg', microgram: 'mcg', micrograms: 'mcg',
  g: 'g', gm: 'g', gms: 'g', gram: 'g', grams: 'g', 'గ్రాము': 'g', 'గ్రాములు': 'g',
  kg: 'kg', kilogram: 'kg', kilograms: 'kg', 'కిలో': 'kg', 'కిలోలు': 'kg',
  ml: 'ml', 'మి.లీ': 'ml', 'ఎంఎల్': 'ml',
  l: 'l', liter: 'l', liters: 'l', litre: 'l', litres: 'l', 'లీటర్': 'l', 'లీటర్లు': 'l',
  iu: 'iu',
  unit: 'unit', units: 'unit',
  tablet: 'tablet', tablets: 'tablet', tab: 'tablet', tabs: 'tablet', 'మాత్ర': 'tablet', 'మాత్రలు': 'tablet', 'టాబ్లెట్': 'tablet', 'టాబ్లెట్లు': 'tablet',
  capsule: 'capsule', capsules: 'capsule', cap: 'capsule', caps: 'capsule', 'క్యాప్సూల్': 'capsule', 'క్యాప్సూల్స్': 'capsule',
  drop: 'drop', drops: 'drop', 'చుక్క': 'drop', 'చుక్కలు': 'drop',
  pill: 'pill', pills: 'pill',
  tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp', 'చెంచా': 'tsp', 'చెంచాలు': 'tsp',
  tbsp: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp',
  puff: 'puff', puffs: 'puff',
  dose: 'dose', doses: 'dose',
  'mg/dl': 'mg/dl', 'mmol/l': 'mmol/l', mmhg: 'mmhg',
};

export function normalizeNumeralsAndUnits(input: string): string {
  let out = input.replace(/[౦-౯]/g, (ch) => TELUGU_DIGITS_MAP[ch] ?? ch).toLowerCase();
  // Replace compound hyphenated English word numbers like "twenty-five" -> "25"
  out = out.replace(
    /\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[-\s]+(one|two|three|four|five|six|seven|eight|nine)\b/g,
    (_m, tens, ones) => String((WORD_NUMBER_MAP[tens] || 0) + (WORD_NUMBER_MAP[ones] || 0))
  );
  // Replace single English word numbers using word boundaries
  const enWords = 'zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|half|quarter';
  out = out.replace(new RegExp(`\\b(${enWords})\\b`, 'g'), (m) => String(WORD_NUMBER_MAP[m]));
  // Replace Telugu word numbers
  const teWords = 'ఒక|రెండు|మూడు|నాలుగు|ఐదు|ఆరు|ఏడు|ఎనిమిది|తొమ్మిది|పది|పదిహేను|ఇరవై|అరవై|సగం';
  out = out.replace(new RegExp(`(?:^|\\s)(${teWords})(?=$|\\s|[.,;!?])`, 'g'), (full, w) =>
    full.replace(w, String(WORD_NUMBER_MAP[w]))
  );
  return out;
}

export function extractCanonicalQuantityTokens(text: string): Set<string> {
  const normalized = normalizeNumeralsAndUnits(text);
  const unitKeys = Object.keys(UNIT_CANONICAL_MAP)
    .sort((a, b) => b.length - a.length)
    .map((u) => u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');
  const pattern = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${unitKeys})(?=$|[^a-z\\u0C00-\\u0C7F])`, 'gi');
  const tokens = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(normalized)) !== null) {
    const numVal = String(Number(match[1]));
    const rawUnit = match[2].toLowerCase();
    const canonUnit = UNIT_CANONICAL_MAP[rawUnit] || rawUnit;
    tokens.add(`${numVal}|${canonUnit}`);
  }
  return tokens;
}

/**
 * Post-generation verification check ensuring generated responses never introduce
 * ungrounded numeric or word-number quantities with clinical/dosage units.
 * Matches full normalized "<number>|<unit>" pairs rather than bare digits.
 */
export function hasUngroundedDosageOrNumber(generatedText: string, evidenceText: string): boolean {
  if (!generatedText || !generatedText.trim()) return false;
  const generatedTokens = extractCanonicalQuantityTokens(generatedText);
  if (generatedTokens.size === 0) return false;
  const evidenceTokens = extractCanonicalQuantityTokens(evidenceText);
  for (const token of generatedTokens) {
    if (!evidenceTokens.has(token)) {
      return true;
    }
  }
  return false;
}
