import type { Language } from '../types/sojourn';

export const TRANSLATIONS = {
  en: {
    brand: 'Sojourn',
    tagline: 'A place to rest. A clearer way to find it.',
    simBanner:
      'LOCAL DEMO — Simulated facility responses around AIIMS New Delhi · Not an official AIIMS or government system',
    navOverview: 'Overview',
    navTriage: 'Find Shelter',
    navOperator: 'Operator Console',
    navOps: 'Operations',
    navInspector: 'Local Stack Viewer',
    demoTools: 'Demo Tools',
    resetDemo: 'Reset Demo',
    menuLabel: 'Menu',

    // Landing / Overview (plain, human-centred language)
    heroEyebrow: 'Winter Accommodation Coordination · Local Demo',
    heroTitle: 'A place to rest. A clearer way to find it.',
    heroBody:
      'When someone is accompanying a patient, finding somewhere safe to rest should not become another challenge. Sojourn checks which facilities fit your group, asks them to confirm space, and issues a referral pass.',
    heroCtaPrimary: 'Find accommodation',
    heroCtaSecondary: 'For facility operators',
    heroTrustLine:
      'Local demo · Simulated facility responses around AIIMS New Delhi · No identity documents or medical records required',

    coordTitle: 'How a referral progresses',
    coordIllustrativeBadge: 'Illustrative guide — select any stage',
    coordPreCheckTitle: 'Eligibility & availability check',
    coordCreatedTitle: 'Request recorded',
    coordAttemptingTitle: 'Waiting for facility response',
    coordConfirmedTitle: 'Facility accepted referral',
    coordAdmittedTitle: 'Arrival confirmed at desk',
    coordExhaustedTitle: 'No facility confirmed',

    stageDescPreCheck:
      "Sojourn checks whether a facility's latest reported information fits your group's needs before sending a request.",
    stageDescCreated:
      'Your request has been recorded with your group size, accessibility needs and budget preference.',
    stageDescAttempting:
      'Sojourn is waiting for a facility to respond to the request. If it declines or does not reply in time, Sojourn tries the next suitable option.',
    stageDescConfirmed:
      'The facility has accepted the referral and reserved your place. A referral pass with a code is issued.',
    stageDescAdmitted:
      'The facility has confirmed your arrival at the desk.',
    stageDescExhausted:
      'No attempted facility has confirmed this request. You can start a new request or adjust your options.',

    problemTitle: 'Discovering a shelter is not the same as securing a place to stay.',
    problemBody:
      'Public directories list addresses and historical capacities, but a family outside a hospital at night still needs to know whether a facility is accepting requests, whether their group is eligible, and whether the facility has actually confirmed a place.',
    mechanismTitle: 'How Sojourn coordinates a referral',
    mech1Title: '1. Share basic needs',
    mech1Desc:
      'Tell us who is travelling, how many beds you need, accessibility needs and budget—no Aadhaar or medical records.',
    mech2Title: '2. Eligibility & availability check',
    mech2Desc:
      'Sojourn checks whether a facility’s latest reported information fits your group’s needs, then filters out outdated or unverified listings.',
    mech3Title: '3. Facility confirmation',
    mech3Desc:
      'The best matching facility receives a timed request. If it declines or does not respond in time, Sojourn automatically tries the next suitable option.',
    mech4Title: '4. Example referral pass',
    mech4Desc:
      'Only after the facility accepts does Sojourn issue a referral pass for arrival check-in.',
    passPreviewBadge: 'Illustrative preview — not a real booking',
    passPreviewTitle: 'Example referral pass',
    passPreviewSubtitle: 'Show at facility desk',
    passPreviewPlaceholder: 'Facility & arrival details appear only after a facility confirms.',

    trustTitle: 'Privacy, honesty and clear boundaries',
    trust1: 'You can request accommodation without an Aadhaar card, ABHA ID, or medical document uploads.',
    trust2: 'Public historical listings are kept strictly separate from capacity confirmed by the facility.',
    trust3: 'Submitting a request is not a confirmed booking until a facility accepts it.',
    trust4: 'This demonstration uses simulated facility operators and has no live hospital or DUSIB integration.',

    // Attendant Triage (plain, calm, mobile-first)
    triageHeroTitle: 'Request overnight accommodation',
    triageHeroSub: 'Takes under a minute. No Aadhaar card or medical records required.',
    lookupLabel: 'Already have a Referral ID?',
    lookupPlaceholder: 'Enter Referral ID (e.g. ref-...)',
    lookupButton: 'View Referral',
    aadhaarNote:
      'You can request accommodation without an Aadhaar card. Sojourn does not ask you to upload identity documents or enter your Aadhaar number.',
    step1Title: 'Step 1 — Who needs accommodation?',
    step2Title: 'Step 2 — Group size & affordability',
    step3Title: 'Step 3 — Review & submit request',
    womenChildren: 'Family with women or children',
    soloMale: 'Solo male attendant',
    elderly: 'Elderly person in group',
    wheelchair: 'Wheelchair / step-free access needed',
    volunteerAssisted: 'Volunteer-assisted entry (helpdesk)',
    headcount: 'Number of beds needed',
    freeOnly: 'Free shelter only (₹0)',
    subsidised: 'Subsidised up to ₹150 / night',
    disclaimer:
      'Submitting sends a referral request to eligible facilities. A place is confirmed only after the facility accepts.',
    next: 'Continue',
    back: 'Back',
    submitReferral: 'Request Confirmed Placement',
    submitting: 'Checking fit & contacting facility...',
    cancelReferral: 'Cancel Request',
    referralPass: 'Confirmed Referral Pass',
    referralCode: 'Referral Code',
    cascadeTimeline: 'Facility Matching & Response Timeline',
    waitingOperator: 'Waiting for facility confirmation...',
    exhaustedTitle: 'No facility has confirmed this request yet',
    exhaustedDesc:
      'None of the suitable facilities were able to accept this request in time. You can start a new request or adjust your group or budget options.',
    cancelledTitle: 'This referral was cancelled',
    cancelledDesc:
      'This request is no longer active, and any held beds have been released. Start a new request to look for another option.',
    noShowTitle: 'The arrival was not confirmed',
    noShowDesc:
      'This referral was marked as not arriving in time, and the held beds were released. Check with the facility or start a new request before relying on it.',
    startNew: 'Start New Request',
    nextStepConfirmed: 'Show this QR code or referral code at the facility desk to complete arrival check-in.',

    // Operator Console
    operatorSelect: 'Active Facility Operator (Simulated Identity)',
    incomingRequests: 'Operational Inbox — Pending Requests',
    noPending: 'No pending requests for this facility right now.',
    accept: 'Accept & Lock Bed',
    reject: 'Decline',
    pauseIntake: 'Pause Intake',
    resumeIntake: 'Resume Intake',
    verifyCapacity: 'Verify Available Beds',
    confirmArrival: 'Confirm Arrival (QR / Code)',
    markNoShow: 'Mark No-Show',
    docsVerified: 'Hospital slip / ID verified in person (boolean only)',
    opsTitle: 'Operations & Unmet-Demand Dashboard',
    inspectorTitle: 'Local Stack & Cedar Execution Viewer',
    privacyNote: 'Zero PII: No Aadhaar, ABHA, UID, UHID, or medical diagnosis is collected or stored.',
  },
  hi: {
    brand: 'Sojourn · सोजर्न',
    tagline: 'ठहरने की जगह। उसे पाने का एक स्पष्ट रास्ता।',
    simBanner:
      'स्थानीय डेमो — एम्स नई दिल्ली क्षेत्र में सिमुलेटेड सुविधा प्रतिक्रियाएं · यह कोई आधिकारिक एम्स या सरकारी प्रणाली नहीं है',
    navOverview: 'परिचय',
    navTriage: 'आश्रय खोजें',
    navOperator: 'ऑपरेटर कंसोल',
    navOps: 'संचालन डैशबोर्ड',
    navInspector: 'स्थानीय स्टैक व्यूअर',
    demoTools: 'डेमो टूल्स',
    resetDemo: 'डेमो रीसेट करें',
    menuLabel: 'मेनू',

    heroEyebrow: 'शीतकालीन आवास समन्वय · स्थानीय डेमो',
    heroTitle: 'ठहरने की जगह। उसे पाने का एक स्पष्ट रास्ता।',
    heroBody:
      'जब कोई व्यक्ति अस्पताल में मरीज़ के साथ हो, तो सुरक्षित ठहरने की जगह खोजना एक और परेशानी नहीं बननी चाहिए। सोजर्न जांचता है कि कौन-सी सुविधा आपके समूह के लिए उपयुक्त है, उनसे पुष्टि मांगता है और रेफरल पास जारी करता है।',
    heroCtaPrimary: 'आवास अनुरोध करें',
    heroCtaSecondary: 'सुविधा ऑपरेटरों के लिए',
    heroTrustLine:
      'स्थानीय डेमो · एम्स नई दिल्ली क्षेत्र में सिमुलेटेड प्रतिक्रियाएं · किसी पहचान पत्र या मेडिकल रिकॉर्ड की आवश्यकता नहीं',

    coordTitle: 'रेफरल की प्रक्रिया कैसे आगे बढ़ती है',
    coordIllustrativeBadge: 'उदाहरण मार्गदर्शिका — कोई भी चरण चुनें',
    coordPreCheckTitle: 'पात्रता और उपलब्धता जांच',
    coordCreatedTitle: 'अनुरोध दर्ज हुआ',
    coordAttemptingTitle: 'सुविधा की प्रतिक्रिया की प्रतीक्षा',
    coordConfirmedTitle: 'सुविधा ने रेफरल स्वीकार किया',
    coordAdmittedTitle: 'डेस्क पर आगमन की पुष्टि',
    coordExhaustedTitle: 'किसी सुविधा ने पुष्टि नहीं की',

    stageDescPreCheck:
      'अनुरोध भेजने से पहले सोजर्न जांचता है कि सुविधा की ताज़ा जानकारी आपके समूह की ज़रूरतों से मेल खाती है या नहीं।',
    stageDescCreated:
      'आपका अनुरोध समूह के आकार, सुलभता और बजट के साथ दर्ज हो गया है।',
    stageDescAttempting:
      'सोजर्न सुविधा की प्रतिक्रिया की प्रतीक्षा कर रहा है। अस्वीकार करने या समय समाप्त होने पर स्वतः अगला उपयुक्त विकल्प आज़माया जाता है।',
    stageDescConfirmed:
      'सुविधा ने रेफरल स्वीकार कर लिया है और आपका स्थान आरक्षित है। कोड के साथ रेफरल पास जारी हो जाता है।',
    stageDescAdmitted:
      'सुविधा ने डेस्क पर आपके आगमन की पुष्टि कर दी है।',
    stageDescExhausted:
      'किसी भी सुविधा ने इस अनुरोध की पुष्टि नहीं की। आप नया अनुरोध शुरू कर सकते हैं या विकल्प बदल सकते हैं।',

    problemTitle: 'आश्रय की सूची देखना और ठहरने की पक्की जगह मिलना अलग बातें हैं।',
    problemBody:
      'सार्वजनिक सूचियां केवल पते और पुरानी क्षमता दिखाती हैं, लेकिन रात में परिवार को यह जानना ज़रूरी होता है कि क्या सुविधा अभी अनुरोध स्वीकार कर रही है और क्या सुविधा ने स्थान की पुष्टि की है।',
    mechanismTitle: 'सोजर्न रेफरल का समन्वय कैसे करता है',
    mech1Title: '1. बुनियादी ज़रूरत बताएं',
    mech1Desc: 'समूह, बिस्तरों की संख्या, सुलभता और बजट—कोई आधार या मेडिकल रिकॉर्ड नहीं।',
    mech2Title: '2. पात्रता और उपलब्धता जांच',
    mech2Desc:
      'सोजर्न जांचता है कि सुविधा की ताज़ा जानकारी आपके समूह के लिए उपयुक्त है या नहीं, और पुरानी या असत्यापित सूचियों को बाहर रखता है।',
    mech3Title: '3. सुविधा की पुष्टि',
    mech3Desc:
      'उपयुक्त सुविधा को समयबद्ध अनुरोध भेजा जाता है; अस्वीकृति या समय समाप्ति पर स्वतः अगला विकल्प चुना जाता है।',
    mech4Title: '4. उदाहरण रेफरल पास',
    mech4Desc: 'सुविधा की स्वीकृति के बाद ही आगमन जांच के लिए रेफरल पास जारी होता है।',
    passPreviewBadge: 'उदाहरण पूर्वावलोकन — वास्तविक बुकिंग नहीं',
    passPreviewTitle: 'उदाहरण रेफरल पास',
    passPreviewSubtitle: 'सुविधा डेस्क पर दिखाएं',
    passPreviewPlaceholder: 'सुविधा और आगमन का विवरण केवल पुष्टि के बाद दिखाई देता है।',

    trustTitle: 'गोपनीयता, ईमानदारी और स्पष्ट सीमाएं',
    trust1: 'आप बिना आधार कार्ड, आभा आईडी या किसी मेडिकल दस्तावेज़ अपलोड के अनुरोध कर सकते हैं।',
    trust2: 'सार्वजनिक ऐतिहासिक क्षमता को सुविधा द्वारा सत्यापित उपलब्धता से अलग रखा जाता है।',
    trust3: 'अनुरोध भेजना पक्की बुकिंग नहीं है जब तक सुविधा स्वीकार न करे।',
    trust4: 'यह डेमो सिमुलेटेड ऑपरेटर पहचान का उपयोग करता है; कोई वास्तविक अस्पताल या DUSIB एकीकरण नहीं है।',

    triageHeroTitle: 'रात्रि विश्राम आवास का अनुरोध करें',
    triageHeroSub: 'एक मिनट से कम समय। कोई आधार कार्ड या मेडिकल रिकॉर्ड आवश्यक नहीं।',
    lookupLabel: 'पहले से रेफरल आईडी है?',
    lookupPlaceholder: 'रेफरल आईडी दर्ज करें (जैसे ref-...)',
    lookupButton: 'रेफरल देखें',
    aadhaarNote:
      'आप बिना आधार कार्ड के आवास का अनुरोध कर सकते हैं। सोजर्न आपसे पहचान पत्र अपलोड करने या आधार नंबर दर्ज करने के लिए नहीं कहता।',
    step1Title: 'चरण 1 — किसे आवास की आवश्यकता है?',
    step2Title: 'चरण 2 — समूह का आकार और बजट',
    step3Title: 'चरण 3 — समीक्षा करें और अनुरोध भेजें',
    womenChildren: 'महिलाओं या बच्चों वाला परिवार',
    soloMale: 'अकेला पुरुष परिचारक',
    elderly: 'समूह में बुजुर्ग व्यक्ति',
    wheelchair: 'व्हीलचेयर / सुलभ प्रवेश आवश्यक',
    volunteerAssisted: 'स्वयंसेवक सहायता प्राप्त प्रविष्टि',
    headcount: 'आवश्यक बिस्तरों की संख्या',
    freeOnly: 'केवल निःशुल्क आश्रय (₹0)',
    subsidised: '₹150 / रात तक रियायती',
    disclaimer:
      'यह पात्र सुविधाओं को रेफरल अनुरोध भेजता है। सुविधा की स्वीकृति के बाद ही स्थान पक्का माना जाएगा।',
    next: 'आगे बढ़ें',
    back: 'पीछे',
    submitReferral: 'पक्का स्थान अनुरोध भेजें',
    submitting: 'उपयुक्तता जांच और संपर्क हो रहा है...',
    cancelReferral: 'अनुरोध रद्द करें',
    referralPass: 'पक्का रेफरल पास',
    referralCode: 'रेफरल कोड',
    cascadeTimeline: 'सुविधा मिलान और प्रतिक्रिया टाइमलाइन',
    waitingOperator: 'सुविधा की पुष्टि की प्रतीक्षा है...',
    exhaustedTitle: 'अभी किसी सुविधा ने इस अनुरोध की पुष्टि नहीं की',
    exhaustedDesc:
      'कोई भी उपयुक्त सुविधा समय पर स्वीकार नहीं कर सकी। आप नया अनुरोध शुरू कर सकते हैं या समूह/बजट विकल्प बदल सकते हैं।',
    cancelledTitle: 'यह रेफरल रद्द कर दिया गया था',
    cancelledDesc:
      'यह अनुरोध अब सक्रिय नहीं है और आरक्षित बिस्तर मुक्त कर दिए गए हैं। दूसरा विकल्प खोजने के लिए नया अनुरोध शुरू करें।',
    noShowTitle: 'आगमन की पुष्टि नहीं हुई',
    noShowDesc:
      'इस रेफरल को समय पर न पहुंचने के रूप में चिह्नित किया गया है। इस पर निर्भर रहने से पहले सुविधा से जांच लें या नया अनुरोध करें।',
    startNew: 'नया अनुरोध शुरू करें',
    nextStepConfirmed: 'आगमन जांच पूरी करने के लिए सुविधा डेस्क पर यह QR कोड या रेफरल कोड दिखाएं।',

    operatorSelect: 'सक्रिय सुविधा ऑपरेटर (सिमुलेटेड पहचान)',
    incomingRequests: 'संचालन इनबॉक्स — लंबित अनुरोध',
    noPending: 'इस सुविधा के लिए अभी कोई लंबित अनुरोध नहीं है।',
    accept: 'स्वीकार करें और बिस्तर लॉक करें',
    reject: 'अस्वीकार करें',
    pauseIntake: 'प्रवेश रोकें',
    resumeIntake: 'प्रवेश शुरू करें',
    verifyCapacity: 'उपलब्ध बिस्तर सत्यापित करें',
    confirmArrival: 'आगमन की पुष्टि करें (QR / कोड)',
    markNoShow: 'अनुपस्थित चिह्नित करें',
    docsVerified: 'अस्पताल पर्ची / पहचान व्यक्तिगत रूप से सत्यापित (केवल हाँ/नहीं)',
    opsTitle: 'संचालन और अपूर्ण मांग डैशबोर्ड',
    inspectorTitle: 'स्थानीय स्टैक और सीडर निष्पादन व्यूअर',
    privacyNote: 'शून्य निजी डेटा: कोई आधार, आभा, UHID या चिकित्सा निदान संग्रहीत नहीं किया जाता।',
  },
} as const;

export function t(lang: Language, key: keyof typeof TRANSLATIONS.en): string {
  return TRANSLATIONS[lang][key];
}
