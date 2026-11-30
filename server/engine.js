'use strict';

/*
 * Guided multilingual conversation engine for Kaagaz Saathi.
 * Pure state transitions: given a session and user message, returns next state,
 * localized reply, quick-reply suggestions, and live document checklist.
 */

const crypto = require('crypto');
const parsers = require('./parsers');
const { SUPPORTED_LANGS, LOAN_SCHEMES, REJECTION_RECOVERY } = require('./schemes');

const STEPS = {
  ASK_LOAN_TYPE: 'ASK_LOAN_TYPE',
  ASK_STAGE: 'ASK_STAGE',
  ASK_AMOUNT: 'ASK_AMOUNT',
  ASK_INCOME: 'ASK_INCOME',
  ASK_BANK: 'ASK_BANK',
  DONE: 'DONE'
};

const PROMPTS = {
  welcome: {
    en: 'Namaste! I am Kaagaz Saathi. I will help you prepare the exact bank documents for your loan in under 2 minutes.\n\nWhich loan do you need help with?',
    hi: 'नमस्ते! मैं कागज़ साथी हूँ। मैं 2 मिनट में आपके लोन के लिए सही बैंक दस्तावेज़ तैयार करने में मदद करूँगा।\n\nआपको किस प्रकार के लोन की मदद चाहिए?',
    te: 'నమస్తే! నేను కాగజ్ సాథీని. 2 నిమిషాల్లో మీ లోన్ కోసం సరైన బ్యాంక్ పత్రాలను సిద్ధం చేయడంలో సహాయం చేస్తాను.\n\nమీకు ఏ రకమైన లోన్ సహాయం కావాలి?'
  },
  askStage: {
    en: 'Got it — {loan}. What is your current stage?',
    hi: 'समझ गया — {loan}। अभी आपकी स्थिति क्या है?',
    te: 'అర్థమైంది — {loan}. ప్రస్తుతం మీ దరఖాస్తు ఏ దశలో ఉంది?'
  },
  askAmount: {
    en: 'How much loan amount do you need? (For example: 2 lakh, ₹50,000, or 500000)',
    hi: 'आपको कितने रुपये का लोन चाहिए? (उदाहरण: 2 लाख, ₹50,000, या 500000)',
    te: 'మీకు ఎంత లోన్ మొత్తం కావాలి? (ఉదాహరణకు: 2 లక్షలు, ₹50,000, లేదా 500000)'
  },
  askIncome: {
    en: 'Got it ({amount}). What is your approximate annual family income?',
    hi: 'ठीक है ({amount})। आपके परिवार की सालाना आमदनी लगभग कितनी है?',
    te: 'సరే ({amount}). మీ కుటుంబ వార్షిక ఆదాయం సుమారుగా ఎంత?'
  },
  askBank: {
    en: 'Almost done! Which bank are you planning to visit or have applied to?',
    hi: 'लगभग हो गया! आप किस बैंक में आवेदन करना चाहते हैं या कर चुके हैं?',
    te: 'దాదాపు పూర్తయింది! మీరు ఏ బ్యాంకులో దరఖాస్తు చేయాలనుకుంటున్నారు?'
  },
  retryLoanType: {
    en: 'Please choose a loan type: Education, Small Business (MUDRA), Agriculture (KCC), or Home Loan.',
    hi: 'कृपया लोन का प्रकार चुनें: शिक्षा (Education), व्यापार (MUDRA), खेती (KCC), या होम लोन।',
    te: 'దయచేసి లోన్ రకాన్ని ఎంచుకోండి: విద్య (Education), వ్యాపారం (MUDRA), వ్యవసాయం (KCC), లేదా హోమ్ లోన్.'
  },
  retryStage: {
    en: 'Please let me know: are you planning to apply, already applied, or was it rejected?',
    hi: 'कृपया बताएं: क्या आप नया आवेदन करना चाहते हैं, आवेदन कर चुके हैं, या लोन रिजेक्ट हुआ है?',
    te: 'దయచేసి చెప్పండి: మీరు కొత్తగా అప్లై చేయాలనుకుంటున్నారా, ఇప్పటికే అప్లై చేశారా, లేదా రిజెక్ట్ అయిందా?'
  },
  retryAmount: {
    en: 'Please enter a valid amount in rupees or lakhs (e.g., 50000 or 2 lakh).',
    hi: 'कृपया सही राशि लिखें (जैसे 50000 या 2 लाख)।',
    te: 'దయచేసి సరైన మొత్తాన్ని నమోదు చేయండి (ఉదా. 50000 లేదా 2 లక్షలు).'
  },
  retryBank: {
    en: 'Please type a bank name (like SBI, Union Bank, Canara) or say "Any Govt Bank".',
    hi: 'कृपया बैंक का नाम लिखें (जैसे SBI, Union Bank) या "कोई भी सरकारी बैंक" चुनें।',
    te: 'దయచేసి బ్యాంక్ పేరు చెప్పండి (ఉదా. SBI, Union Bank) లేదా "ఏదైనా ప్రభుత్వ బ్యాంక్" ఎంచుకోండి.'
  },
  doneSummary: {
    en: 'Your personalized checklist for {scheme} ({amount}) at {bank} is ready on the right panel! You can print or save it before visiting the branch.\n\nTip: {tip}',
    hi: '{bank} में {scheme} ({amount}) के लिए आपकी दस्तावेज़ सूची दाईं ओर तैयार है! बैंक जाने से पहले इसे प्रिंट या सेव कर लें।\n\nसुझाव: {tip}',
    te: '{bank}లో {scheme} ({amount}) కోసం మీ పత్రాల జాబితా కుడి వైపున సిద్ధంగా ఉంది! బ్యాంకుకు వెళ్లే ముందు ప్రింట్ లేదా సేవ్ చేసుకోండి.\n\nసూచన: {tip}'
  },
  doneFollowUp: {
    en: 'Your checklist is ready! Click "Print / Save Summary" to take it to {bank}, or type "restart" to check another loan.',
    hi: 'आपकी सूची तैयार है! इसे {bank} ले जाने के लिए "Print / Save Summary" दबाएं, या नया लोन देखने के लिए "restart" लिखें।',
    te: 'మీ జాబితా సిద్ధంగా ఉంది! {bank}కు తీసుకెళ్లడానికి "Print / Save Summary" నొక్కండి లేదా మరో లోన్ కోసం "restart" అని టైప్ చేయండి.'
  }
};

const QUICK_REPLIES = {
  [STEPS.ASK_LOAN_TYPE]: {
    en: ['Education Loan', 'Business / MUDRA', 'Agriculture / KCC', 'Home Loan'],
    hi: ['शिक्षा लोन (Education)', 'व्यापार / मुद्रा (Business)', 'खेती / KCC (Agriculture)', 'होम लोन (Home)'],
    te: ['విద్యా రుణం (Education)', 'వ్యాపారం / ముద్ర (Business)', 'వ్యవసాయం / KCC', 'హోమ్ లోన్ (Home)']
  },
  [STEPS.ASK_STAGE]: {
    en: ['Planning to apply', 'Already applied', 'My loan was rejected'],
    hi: ['नया आवेदन करना है', 'आवेदन कर दिया है', 'लोन रिजेक्ट हो गया'],
    te: ['కొత్తగా అప్లై చేయాలి', 'ఇప్పటికే అప్లై చేశాను', 'లోన్ రిజెక్ట్ అయింది']
  },
  [STEPS.ASK_AMOUNT]: {
    en: ['₹50,000', '₹2 Lakh', '₹5 Lakh', '₹10 Lakh'],
    hi: ['₹50,000', '2 लाख', '5 लाख', '10 लाख'],
    te: ['₹50,000', '2 లక్షలు', '5 లక్షలు', '10 లక్షలు']
  },
  [STEPS.ASK_INCOME]: {
    en: ['₹1.5 Lakh / year', '₹3 Lakh / year', '₹6 Lakh / year'],
    hi: ['1.5 लाख / वर्ष', '3 लाख / वर्ष', '6 लाख / वर्ष'],
    te: ['1.5 లక్షలు / ఏడాది', '3 లక్షలు / ఏడాది', '6 లక్షలు / ఏడాది']
  },
  [STEPS.ASK_BANK]: {
    en: ['SBI', 'Union Bank', 'Canara Bank', 'Any Govt Bank'],
    hi: ['SBI', 'Union Bank', 'Canara Bank', 'कोई भी सरकारी बैंक'],
    te: ['SBI', 'Union Bank', 'Canara Bank', 'ఏదైనా ప్రభుత్వ బ్యాంక్']
  },
  [STEPS.DONE]: {
    en: ['Restart'],
    hi: ['नया शुरू करें (Restart)'],
    te: ['మళ్ళీ ప్రారంభించండి (Restart)']
  }
};

function sanitizeLang(lang) {
  return SUPPORTED_LANGS.includes(lang) ? lang : 'en';
}

function createSession(lang = 'en') {
  const safeLang = sanitizeLang(lang);
  return {
    id: crypto.randomUUID(),
    lang: safeLang,
    step: STEPS.ASK_LOAN_TYPE,
    data: {
      loanType: null,
      stage: null,
      amount: null,
      income: null,
      bank: null
    },
    updatedAt: Date.now()
  };
}

function buildChecklist(session) {
  const lang = session.lang;
  const { loanType, amount, stage, income, bank } = session.data;
  if (!loanType || !LOAN_SCHEMES[loanType]) {
    return null;
  }

  const scheme = LOAN_SCHEMES[loanType];
  const docs = scheme.documents.map((doc) => ({
    id: doc.id,
    mandatory: doc.mandatory,
    label: doc.label[lang] || doc.label.en
  }));

  const needsCollateral = Number.isFinite(amount) && amount > scheme.collateralThreshold;
  if (needsCollateral || scheme.collateralDoc.mandatory) {
    docs.push({
      id: scheme.collateralDoc.id,
      mandatory: scheme.collateralDoc.mandatory || needsCollateral,
      label: scheme.collateralDoc.label[lang] || scheme.collateralDoc.label.en
    });
  }

  return {
    schemeName: scheme.schemeName[lang] || scheme.schemeName.en,
    loanType,
    stage,
    amountFormatted: amount ? parsers.formatINR(amount) : null,
    incomeFormatted: income ? parsers.formatINR(income) : null,
    bank: bank || null,
    collateralFree: !needsCollateral && !scheme.collateralDoc.mandatory,
    documents: docs,
    tip: scheme.tip[lang] || scheme.tip.en,
    rejectionAdvice: stage === 'rejected' ? (REJECTION_RECOVERY[lang] || REJECTION_RECOVERY.en) : null
  };
}

function formatTemplate(template, vars) {
  return template.replace(/\{(\w+)\}/g, (_, key) => vars[key] || '');
}

function getWelcomePayload(session) {
  const lang = session.lang;
  return {
    sessionId: session.id,
    lang,
    step: session.step,
    reply: PROMPTS.welcome[lang],
    quickReplies: QUICK_REPLIES[STEPS.ASK_LOAN_TYPE][lang],
    checklist: null
  };
}

function processTurn(session, rawMessage, requestedLang) {
  if (requestedLang && SUPPORTED_LANGS.includes(requestedLang)) {
    session.lang = requestedLang;
  } else {
    const detected = parsers.detectLanguage(rawMessage);
    if (detected) session.lang = detected;
  }

  session.updatedAt = Date.now();
  const lang = session.lang;
  const text = String(rawMessage || '').trim();
  const lower = parsers.normalize(text);

  if (lower === 'restart' || lower === 'reset' || lower.includes('restart')) {
    session.step = STEPS.ASK_LOAN_TYPE;
    session.data = { loanType: null, stage: null, amount: null, income: null, bank: null };
    return getWelcomePayload(session);
  }

  let reply = '';

  switch (session.step) {
    case STEPS.ASK_LOAN_TYPE: {
      const loanType = parsers.parseLoanType(text);
      if (!loanType) {
        reply = PROMPTS.retryLoanType[lang];
        break;
      }
      session.data.loanType = loanType;
      session.step = STEPS.ASK_STAGE;
      const schemeName = LOAN_SCHEMES[loanType].schemeName[lang];
      reply = formatTemplate(PROMPTS.askStage[lang], { loan: schemeName });
      break;
    }

    case STEPS.ASK_STAGE: {
      const stage = parsers.parseLoanStage(text);
      if (!stage) {
        reply = PROMPTS.retryStage[lang];
        break;
      }
      session.data.stage = stage;
      session.step = STEPS.ASK_AMOUNT;
      reply = PROMPTS.askAmount[lang];
      break;
    }

    case STEPS.ASK_AMOUNT: {
      const amount = parsers.parseAmount(text);
      if (!amount) {
        reply = PROMPTS.retryAmount[lang];
        break;
      }
      session.data.amount = amount;
      session.step = STEPS.ASK_INCOME;
      reply = formatTemplate(PROMPTS.askIncome[lang], { amount: parsers.formatINR(amount) });
      break;
    }

    case STEPS.ASK_INCOME: {
      const income = parsers.parseAmount(text);
      if (!income) {
        reply = PROMPTS.retryAmount[lang];
        break;
      }
      session.data.income = income;
      session.step = STEPS.ASK_BANK;
      reply = PROMPTS.askBank[lang];
      break;
    }

    case STEPS.ASK_BANK: {
      const bank = parsers.parseBank(text);
      if (!bank) {
        reply = PROMPTS.retryBank[lang];
        break;
      }
      session.data.bank = bank;
      session.step = STEPS.DONE;
      const checklist = buildChecklist(session);
      reply = formatTemplate(PROMPTS.doneSummary[lang], {
        scheme: checklist.schemeName,
        amount: checklist.amountFormatted,
        bank,
        tip: checklist.tip
      });
      if (checklist.rejectionAdvice) {
        reply += `\n\n${checklist.rejectionAdvice}`;
      }
      break;
    }

    case STEPS.DONE:
    default: {
      reply = formatTemplate(PROMPTS.doneFollowUp[lang], { bank: session.data.bank || 'your bank' });
      break;
    }
  }

  return {
    sessionId: session.id,
    lang: session.lang,
    step: session.step,
    reply,
    quickReplies: QUICK_REPLIES[session.step][session.lang],
    checklist: buildChecklist(session)
  };
}

module.exports = {
  STEPS,
  createSession,
  getWelcomePayload,
  processTurn,
  buildChecklist
};
