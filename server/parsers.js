'use strict';

/*
 * Pure multilingual parser for Telugu, Hindi, English, and transliterated speech.
 * Converts free-form user utterances into structured values for the engine.
 */

const LAKH = 100000;
const CRORE = 10000000;
const THOUSAND = 1000;
const MIN_PLAUSIBLE_AMOUNT = 1000;
const MAX_PLAUSIBLE_AMOUNT = 100000000;
const MAX_CUSTOM_BANK_LENGTH = 40;

const YES_WORDS = [
  'yes', 'yeah', 'yep', 'ya', 'ok', 'okay', 'correct', 'right', 'sure',
  'haan', 'han', 'ha', 'theek', 'thik', 'sahi', 'bilkul',
  'avunu', 'avnu', 'aunu', 'sare', 'sari',
  'అవును', 'అవునండి', 'ఔను', 'సరే', 'సరి', 'సరైన', 'ఓకే',
  'हाँ', 'हां', 'जी', 'ठीक', 'सही', 'बिल्कुल', 'ओके'
];

const NO_WORDS = [
  'no', 'nope', 'nah', 'wrong', 'incorrect', 'skip',
  'nahi', 'nahin', 'na', 'galat',
  'kaadu', 'kadu', 'ledu', 'vaddu',
  'కాదు', 'కాదండి', 'లేదు', 'లేదండి', 'వద్దు', 'తప్పు',
  'नहीं', 'नही', 'ना', 'गलत', 'मत', 'छोड़ो'
];

const LOAN_TYPE_KEYWORDS = {
  education: [
    'educat*', 'student*', 'study', 'studies', 'college', 'university', 'fees', 'fee',
    'vidya', 'padhai', 'chaduvu',
    'చదువు', 'ఎడ్యుకేషన్', 'విద్య', 'స్టూడెంట్', 'కాలేజీ', 'ఫీజు',
    'एजुकेशन', 'शिक्षा', 'पढ़ाई', 'पढाई', 'विद्या', 'स्टूडेंट', 'कॉलेज', 'फीस'
  ],
  business: [
    'business', 'shop', 'kirana', 'mudra', 'msme', 'vendor', 'trade', 'tailor*', 'auto',
    'dukaan', 'vyapar', 'rozgar', 'vyaparam', 'angadi',
    'వ్యాపారం', 'దుకాణం', 'ముద్ర', 'షాప్', 'బిజినెస్', 'అంగడి',
    'व्यापार', 'दुकान', 'मुद्रा', 'बिजनेस', 'रोजगार', 'धंधा'
  ],
  agriculture: [
    'agri*', 'farm*', 'crop', 'kisan', 'kcc', 'tractor', 'seed*', 'paddy',
    'kheti', 'rythu', 'vyavasayam', 'panta',
    'రైతు', 'వ్యవసాయం', 'పంట', 'కిసాన్', 'ట్రాక్టర్', 'పొలం',
    'खेती', 'किसान', 'फसल', 'ट्रैक्टर', 'कृषि'
  ],
  home: [
    'home', 'house', 'housing', 'pmay', 'flat', 'plot', 'repair',
    'ghar', 'makaan', 'illu', 'gruha',
    'ఇల్లు', 'గృహ', 'హోమ్', 'ఫ్లాట్',
    'घर', 'मकान', 'आवास', 'होम'
  ]
};

const STAGE_KEYWORDS = {
  rejected: [
    'reject*', 'denied', 'declined', 'cancel*', 'refused', 'problem',
    'mana', 'raddu', 'tiraskarincharu',
    'తిరస్కరించారు', 'రిజెక్ట్', 'రద్దు', 'ఆపారు',
    'रिजेक्ट', 'मना', 'रद्द', 'नामंजूर'
  ],
  applied: [
    'applied', 'pending', 'submitted', 'waiting', 'status', 'already',
    'darakhast', 'pettanu', 'diya', 'bheja',
    'దరఖాస్తు', 'పెట్టాను', 'అప్లై', 'పెండింగ్',
    'आवेदन', 'लगाया', 'पेंडिंग', 'अप्लाई'
  ],
  planning: [
    'plan*', 'new', 'want', 'need', 'start', 'apply', 'fresh', 'first',
    'kavali', 'chahiye', 'lena', 'naya', 'kotha',
    'కావాలి', 'కొత్త', 'తీసుకోవాలి', 'ప్లాన్',
    'चाहिए', 'नया', 'लेना', 'सोच'
  ]
};

const BANK_PATTERNS = [
  { name: 'SBI', keywords: ['sbi', 'state bank', 'ఎస్బీఐ', 'स्टेट बैंक'] },
  { name: 'Union Bank', keywords: ['union bank', 'union', 'యూనియన్', 'यूनियन'] },
  { name: 'Canara Bank', keywords: ['canara', 'కెనరా', 'केनरा'] },
  { name: 'Bank of Baroda', keywords: ['baroda', 'bob', 'బరోడా', 'बड़ौदा'] },
  { name: 'HDFC Bank', keywords: ['hdfc', 'హెచ్డిఎఫ్సి', 'एचडीएफसी'] },
  { name: 'ICICI Bank', keywords: ['icici', 'ఐసిఐసిఐ', 'आईसीआईसीआई'] },
  { name: 'Regional Rural Bank (Grameen)', keywords: ['grameen', 'gramin', 'rrb', 'rural bank', 'గ్రామీణ', 'ग्रामीण'] },
  { name: 'Any Public Sector Bank', keywords: ['any', 'government', 'govt', 'public', 'not sure', 'dont know', "don't know", 'ఏదైనా', 'ప్రభుత్వ', 'कोई भी', 'सरकारी'] }
];

/** Lowercase, convert Telugu/Devanagari digits to ASCII, strip commas inside numbers. */
function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/[౦-౯]/g, (d) => String(d.charCodeAt(0) - 0x0c66))
    .replace(/(\d),(?=\d)/g, '$1');
}

function tokenize(text) {
  return normalize(text)
    .split(/[^\p{L}\p{M}\p{N}.]+/u)
    .map((t) => t.replace(/^\.+|\.+$/g, ''))
    .filter(Boolean);
}

const isLatin = (word) => /^[a-z]+$/.test(word);

function matchesWord(toks, word) {
  if (word.endsWith('*')) {
    const stem = word.slice(0, -1);
    return toks.some((t) => t.startsWith(stem));
  }
  if (isLatin(word)) {
    return toks.includes(word);
  }
  return toks.some((t) => t.startsWith(word));
}

function hasAnyKeyword(toks, words) {
  return words.some((w) => matchesWord(toks, w));
}

function detectLanguage(text) {
  const raw = String(text || '');
  if (/[\u0C00-\u0C7F]/.test(raw)) return 'te';
  if (/[\u0900-\u097F]/.test(raw)) return 'hi';
  return null;
}

function parseYesNo(text) {
  const toks = tokenize(text);
  // Check NO before YES so phrases like "ok no" resolve safely to rejection.
  if (hasAnyKeyword(toks, NO_WORDS)) return 'no';
  if (hasAnyKeyword(toks, YES_WORDS)) return 'yes';
  return null;
}

function parseLoanType(text) {
  const toks = tokenize(text);
  for (const [loanType, keywords] of Object.entries(LOAN_TYPE_KEYWORDS)) {
    if (hasAnyKeyword(toks, keywords)) {
      return loanType;
    }
  }
  return null;
}

function parseLoanStage(text) {
  const toks = tokenize(text);
  for (const [stage, keywords] of Object.entries(STAGE_KEYWORDS)) {
    if (hasAnyKeyword(toks, keywords)) {
      return stage;
    }
  }
  return null;
}

function parseAmount(text) {
  const norm = normalize(text);
  const match = norm.match(/(\d+(?:\.\d+)?)\s*(crore|cr|కోటి|కోట్లు|करोड़|lakh|lakhs|lac|lacs|l|లక్ష|లక్షలు|लाख|thousand|k|వేలు|వెయ్యి|हज़ार|हजार)?/);
  if (!match) return null;

  const base = Number.parseFloat(match[1]);
  if (!Number.isFinite(base) || base <= 0) return null;

  const unit = match[2] || '';
  let value = base;

  if (/^(crore|cr|కోటి|కోట్లు|करोड़)$/.test(unit)) {
    value = base * CRORE;
  } else if (/^(lakh|lakhs|lac|lacs|l|లక్ష|లక్షలు|लाख)$/.test(unit)) {
    value = base * LAKH;
  } else if (/^(thousand|k|వేలు|వెయ్యి|हज़ार|हजार)$/.test(unit)) {
    value = base * THOUSAND;
  } else if (base < 100) {
    // Small bare numbers in Indian loan/income contexts almost always mean lakhs (e.g., "2" -> 2 lakh).
    value = base * LAKH;
  }

  const rounded = Math.round(value);
  if (rounded < MIN_PLAUSIBLE_AMOUNT || rounded > MAX_PLAUSIBLE_AMOUNT) {
    return null;
  }
  return rounded;
}

function parseBank(text) {
  const norm = normalize(text);
  for (const bank of BANK_PATTERNS) {
    if (bank.keywords.some((kw) => norm.includes(kw))) {
      return bank.name;
    }
  }

  const cleaned = String(text || '').trim().replace(/\s+/g, ' ');
  if (cleaned.length >= 2 && cleaned.length <= MAX_CUSTOM_BANK_LENGTH) {
    return cleaned;
  }
  return null;
}

function formatINR(amount) {
  if (!Number.isFinite(amount)) return '₹0';
  return `₹${amount.toLocaleString('en-IN')}`;
}

module.exports = {
  normalize,
  tokenize,
  detectLanguage,
  parseYesNo,
  parseLoanType,
  parseLoanStage,
  parseAmount,
  parseBank,
  formatINR
};
