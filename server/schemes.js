'use strict';

/*
 * Domain catalog of Indian civic/public-benefit loan schemes and localized copy.
 * Keeps content separate from state-machine logic and HTTP handlers.
 */

const SUPPORTED_LANGS = ['en', 'hi', 'te'];

const LOAN_SCHEMES = {
  education: {
    schemeName: {
      en: 'Vidya Lakshmi / Bank Education Loan',
      hi: 'विद्या लक्ष्मी / बैंक शिक्षा ऋण',
      te: 'విద్యా లక్ష్మి / బ్యాంక్ విద్యా రుణం'
    },
    collateralThreshold: 400000,
    documents: [
      { id: 'aadhaar_pan', mandatory: true, label: { en: 'Student & Co-applicant Aadhaar + PAN Card', hi: 'छात्र और सह-आवेदक का आधार + पैन कार्ड', te: 'విద్యార్థి & సహ-దరఖాస్తుదారు ఆధార్ + పాన్ కార్డ్' } },
      { id: 'admission_letter', mandatory: true, label: { en: 'College Admission Letter & Fee Structure', hi: 'कॉलेज प्रवेश पत्र और शुल्क विवरण', te: 'కాలేజీ అడ్మిషన్ లెటర్ & ఫీజు వివరాలు' } },
      { id: 'marksheets', mandatory: true, label: { en: '10th, 12th / Previous Academic Marksheets', hi: '10वीं, 12वीं / पिछली परीक्षा की मार्कशीट', te: '10వ, 12వ / గత మార్కుల జాబితా' } },
      { id: 'income_proof', mandatory: true, label: { en: 'Parent/Guardian Income Certificate or ITR', hi: 'अभिभावक का आय प्रमाण पत्र या ITR', te: 'తల్లిదండ్రుల ఆదాయ ధృవీకరణ పత్రం లేదా ITR' } },
      { id: 'bank_passbook', mandatory: true, label: { en: 'Last 6 Months Bank Statement / Passbook', hi: 'पिछले 6 महीने का बैंक स्टेटमेंट / पासबुक', te: 'గత 6 నెలల బ్యాంక్ స్టేట్‌మెంట్ / పాస్‌బుక్' } }
    ],
    collateralDoc: {
      id: 'collateral',
      mandatory: false,
      label: { en: 'Collateral / Property Papers (required above ₹4,00,000 if not covered by CGFSEL)', hi: 'संपत्ति के कागजात (₹4,00,000 से अधिक के लिए)', te: 'ఆస్తి పత్రాలు (₹4,00,000 పైబడిన రుణానికి)' }
    },
    tip: {
      en: 'Apply via the official Vidya Lakshmi Portal (vidyalakshmi.co.in) to track multiple banks with one form. Up to ₹4 lakh requires zero collateral.',
      hi: 'एक ही फॉर्म से कई बैंकों में आवेदन करने के लिए विद्या लक्ष्मी पोर्टल (vidyalakshmi.co.in) का उपयोग करें। ₹4 लाख तक कोई गारंटी नहीं लगती।',
      te: 'విద్యా లక్ష్మి పోర్టల్ (vidyalakshmi.co.in) ద్వారా ఒకే ఫారమ్‌తో పలు బ్యాంకులకు దరఖాస్తు చేయవచ్చు. ₹4 లక్షల వరకు హామీ అవసరం లేదు.'
    }
  },
  business: {
    schemeName: {
      en: 'PMMY MUDRA Loan (Shishu / Kishore / Tarun)',
      hi: 'प्रधानमंत्री मुद्रा योजना (PMMY)',
      te: 'పీఎం ముద్ర లోన్ (PMMY)'
    },
    collateralThreshold: 1000000,
    documents: [
      { id: 'aadhaar_pan', mandatory: true, label: { en: 'Applicant Aadhaar, PAN & 2 Passport Photos', hi: 'आवेदक का आधार, पैन और 2 पासपोर्ट फोटो', te: 'దరఖాస్తుదారు ఆధార్, పాన్ & 2 ఫోటోలు' } },
      { id: 'udyam', mandatory: true, label: { en: 'Udyam Registration / Shop & Establishment License', hi: 'उद्यम रजिस्ट्रेशन / दुकान लाइसेंस', te: 'ఉద్యమ్ రిజిస్ట్రేషన్ / షాప్ లైసెన్స్' } },
      { id: 'quotation', mandatory: true, label: { en: 'Equipment / Stock Quotation & Simple Business Plan', hi: 'सामान/मशीन का कोटेशन और व्यापार योजना', te: 'పరికరాలు / స్టాక్ కొటేషన్ & వ్యాపార ప్రణాళిక' } },
      { id: 'bank_passbook', mandatory: true, label: { en: 'Last 6 Months Bank Account Statement', hi: 'पिछले 6 महीने का बैंक स्टेटमेंट', te: 'గత 6 నెలల బ్యాంక్ స్టేట్‌మెంట్' } },
      { id: 'address_proof', mandatory: true, label: { en: 'Shop / Residence Electricity Bill or Rent Agreement', hi: 'दुकान/घर का बिजली बिल या किराया नामा', te: 'షాప్/ఇంటి కరెంట్ బిల్లు లేదా అద్దె ఒప్పందం' } }
    ],
    collateralDoc: {
      id: 'collateral',
      mandatory: false,
      label: { en: 'Collateral / Guarantor (MUDRA loans up to ₹10 lakh are collateral-free)', hi: 'गारंटर (मुद्रा योजना में ₹10 लाख तक बिना गारंटी)', te: 'హామీ పత్రాలు (ముద్ర లోన్ ₹10 లక్షల వరకు హామీ అవసరం లేదు)' }
    },
    tip: {
      en: 'MUDRA loans up to ₹10 lakh do NOT require collateral or third-party guarantees. Apply on JanSamarth (jansamarth.in) for faster bank tracking.',
      hi: '₹10 लाख तक के मुद्रा लोन के लिए कोई गारंटी जरूरी नहीं है। जनसमर्थ पोर्टल (jansamarth.in) पर ऑनलाइन आवेदन करें।',
      te: '₹10 లక్షల వరకు ముద్ర లోన్‌కు ఎటువంటి ఆస్తి హామీ అవసరం లేదు. జన్‌సమర్థ్ (jansamarth.in) పోర్టల్‌లో దరఖాస్తు చేయండి.'
    }
  },
  agriculture: {
    schemeName: {
      en: 'Kisan Credit Card (KCC) / Crop Loan',
      hi: 'किसान क्रेडिट कार्ड (KCC) / फसल ऋण',
      te: 'కిసాన్ క్రెడిట్ కార్డ్ (KCC) / పంట రుణం'
    },
    collateralThreshold: 160000,
    documents: [
      { id: 'aadhaar_pan', mandatory: true, label: { en: 'Farmer Aadhaar Card & Passport Photos', hi: 'किसान आधार कार्ड और पासपोर्ट फोटो', te: 'రైతు ఆధార్ కార్డ్ & పాస్‌పోర్ట్ ఫోటోలు' } },
      { id: 'land_records', mandatory: true, label: { en: 'Land Passbook / Pattadar / RoR / Khatauni', hi: 'खसरा-खतौनी / भूमि पासबुक', te: 'పట్టాదార్ పాస్‌బుక్ / భూమి రికార్డులు (1B/అడంగల్)' } },
      { id: 'crop_details', mandatory: true, label: { en: 'Sowing / Crop Details certified by Village Officer', hi: 'बोई गई फसल का विवरण', te: 'సాగు చేస్తున్న పంట వివరాలు' } },
      { id: 'bank_passbook', mandatory: true, label: { en: 'Existing Bank Passbook & No-Dues Declaration', hi: 'बैंक पासबुक और नो-ड्यूज घोषणा पत्र', te: 'బ్యాంక్ పాస్‌బుక్ & నో-డ్యూస్ డిక్లరేషన్' } }
    ],
    collateralDoc: {
      id: 'collateral',
      mandatory: false,
      label: { en: 'Land Mortgage / Security (only above ₹1,60,000 KCC limit)', hi: 'भूमि बंधक पत्र (₹1,60,000 से अधिक सीमा पर)', te: 'భూమి తనఖా పత్రాలు (₹1,60,000 పైబడిన రుణానికి)' }
    },
    tip: {
      en: 'KCC loans up to ₹1.60 lakh require zero collateral and carry a 4% effective interest rate on timely repayment.',
      hi: '₹1.60 लाख तक के केसीसी ऋण पर कोई गारंटी नहीं लगती और समय पर चुकाने पर ब्याज दर केवल 4% होती है।',
      te: '₹1.60 లక్షల వరకు KCC రుణానికి హామీ అవసరం లేదు మరియు సమయానికి చెల్లిస్తే 4% వడ్డీ మాత్రమే వర్తిస్తుంది.'
    }
  },
  home: {
    schemeName: {
      en: 'PMAY / Affordable Home Loan',
      hi: 'प्रधानमंत्री आवास योजना (PMAY) / होम लोन',
      te: 'PMAY / గృహ రుణం'
    },
    collateralThreshold: 0,
    documents: [
      { id: 'aadhaar_pan', mandatory: true, label: { en: 'Applicant & Co-applicant Aadhaar + PAN Card', hi: 'आवेदक और सह-आवेदक का आधार + पैन कार्ड', te: 'దరఖాస్తుదారు ఆధార్ + పాన్ కార్డ్' } },
      { id: 'income_proof', mandatory: true, label: { en: 'Salary Slips / ITR / Income Certificate (Last 2 Years)', hi: 'वेतन पर्ची / ITR / आय प्रमाण पत्र', te: 'జీతం స్లిప్పులు / ITR / ఆదాయ ధృవీకరణ పత్రం' } },
      { id: 'property_docs', mandatory: true, label: { en: 'Sale Agreement / Title Deed & Approved Building Plan', hi: 'बिक्री समझौता / रजिस्ट्री और स्वीकृत नक्शा', te: 'సేల్ అగ్రిమెంట్ / టైటిల్ డీడ్ & బిల్డింగ్ ప్లాన్' } },
      { id: 'bank_passbook', mandatory: true, label: { en: 'Last 6 Months Bank Statement', hi: 'पिछले 6 महीने का बैंक स्टेटमेंट', te: 'గత 6 నెలల బ్యాంక్ స్టేట్‌మెంట్' } }
    ],
    collateralDoc: {
      id: 'collateral',
      mandatory: true,
      label: { en: 'Property Encumbrance Certificate (EC) for 13-30 Years', hi: 'संपत्ति का भारमुक्त प्रमाण पत्र (EC)', te: 'ఆస్తి ఎన్‌కంబరెన్స్ సర్టిఫికేట్ (EC)' }
    },
    tip: {
      en: 'Adding an earning female family member as co-applicant improves eligibility and may qualify for lower stamp duty/interest.',
      hi: 'परिवार की कमाने वाली महिला सदस्य को सह-आवेदक बनाने से लोन मिलने की संभावना बढ़ती है।',
      te: 'కుటుంబంలోని మహిళా సభ్యురాలిని సహ-దరఖాస్తుదారుగా చేర్చడం వల్ల రుణ అర్హత మరియు వడ్డీ రాయితీ పెరుగుతుంది.'
    }
  }
};

const REJECTION_RECOVERY = {
  en: 'If your loan was rejected, request a written reason from the Branch Manager (RBI mandates written reasons for MSME/priority loans). Common fixes: clear small overdue bills, add a co-applicant, or apply via JanSamarth / Vidya Lakshmi so it is tracked.',
  hi: 'यदि आपका लोन रद्द हुआ है, तो बैंक मैनेजर से लिखित कारण मांगें। आम समाधान: छोटे बकाया बिल चुकाएं, सह-आवेदक जोड़ें, या जनसमर्थ पोर्टल से दोबारा आवेदन करें।',
  te: 'మీ లోన్ తిరస్కరించబడితే, బ్రాంచ్ మేనేజర్ నుండి లిఖితపూర్వక కారణం అడగండి. సాధారణ పరిష్కారాలు: చిన్న బకాయిలు క్లియర్ చేయడం, సహ-దరఖాస్తుదారును జోడించడం లేదా జన్‌సమర్థ్ పోర్టల్ ద్వారా దరఖాస్తు చేయడం.'
};

module.exports = {
  SUPPORTED_LANGS,
  LOAN_SCHEMES,
  REJECTION_RECOVERY
};
