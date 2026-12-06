import { LanguageCode } from "./types";

export interface RecordsPageCopy {
  title: string;
  intro: string;
  privacyNote: string;
  ecourtsPrivacyLinkLabel: string;
  opensNewTab: string;
  listenBtn: string;
  listenOffNote: string;
  askBtn: string;
  formTitle: string;
  formSubtitle: string;
  fullNameLabel: string;
  fullNamePlaceholder: string;
  stateLabel: string;
  allStates: string;
  noStateHint: string;
  districtLabel: string;
  allDistricts: string;
  roleLabel: string;
  roleAny: string;
  rolePetitioner: string;
  roleRespondent: string;
  statusLabel: string;
  statusAny: string;
  statusPending: string;
  statusDisposed: string;
  matchLabel: string;
  matchExact: string;
  matchFuzzy: string;
  consentLabel: string;
  findMyCasesBtn: string;
  searchingPrefix: string;
  searchingSuffix: string;
  retryBtn: string;
  possibleMatchesLabel: string;
  pendingCountLabel: string;
  disposedCountLabel: string;
  dataFromNote: string;
  truncatedNotice: string;
  tabAll: string;
  tabPending: string;
  tabDisposed: string;
  filterYear: string;
  allYears: string;
  filterCourtLevel: string;
  allCourtLevels: string;
  filterCaseType: string;
  allCaseTypes: string;
  filterSearchPlaceholder: string;
  sortLabel: string;
  sortNewest: string;
  sortOldest: string;
  sortNextHearing: string;
  viewCards: string;
  viewTable: string;
  downloadCsvBtn: string;
  matchedAsPetitioner: string;
  matchedAsRespondent: string;
  filingDateLabel: string;
  nextHearingLabel: string;
  decisionDateLabel: string;
  actsLabel: string;
  cnrLabel: string;
  fullDetailsBtn: string;
  explainCaseBtn: string;
  detailCapReached: string;
  prevBtn: string;
  nextBtn: string;
  noMatchesMsg: string;
  singleCaveat: string;
  noScreeningNotice: string;
  neutralCaveat: string;
  drawerTitle: string;
  closeLabel: string;
  judgesLabel: string;
  hearingTimelineLabel: string;
  ordersLabel: string;
  sectionsCitedLabel: string;
  askCaseQuestionPlaceholder: string;
  sendBtn: string;
  backToResults: string;
  caseExplanationTitle: string;
  regenerateBtn: string;
  copySummaryBtn: string;
  recentFilingBanner: string;
  caseFollowUpChips: string[];
}

export const RECORDS_PAGE_COPY: Record<LanguageCode, RecordsPageCopy> = {
  "en-IN": {
    title: "Check my records",
    intro:
      "Search possible matching District and High Court cases by name in one place.",
    privacyNote:
      "Your search is sent from KYR's server to eCourtsIndia, a private (non-government) provider of public court records. KYR does not store or log your name or the results.",
    ecourtsPrivacyLinkLabel: "eCourtsIndia privacy policy",
    opensNewTab: "opens in a new tab",
    listenBtn: "Listen",
    listenOffNote: "Voice replies are turned off in Settings.",
    askBtn: "Ask KYR about this",
    formTitle: "Find my cases",
    formSubtitle:
      "Enter a name and optional location to search District and High Court records.",
    fullNameLabel: "Full name",
    fullNamePlaceholder: "Type full name (minimum 3 characters)",
    stateLabel: "State (optional)",
    allStates: "All states",
    noStateHint: "Choosing a state and district gives more accurate results.",
    districtLabel: "District (optional)",
    allDistricts: "All districts",
    roleLabel: "Role",
    roleAny: "Any",
    rolePetitioner: "Petitioner or complainant",
    roleRespondent: "Respondent or accused",
    statusLabel: "Case status",
    statusAny: "Any",
    statusPending: "Pending",
    statusDisposed: "Disposed",
    matchLabel: "Match",
    matchExact: "Exact words",
    matchFuzzy: "Similar spellings",
    consentLabel:
      "I am searching my own name, or I have the person's permission.",
    findMyCasesBtn: "Find my cases",
    searchingPrefix: "Searching court records... found",
    searchingSuffix: "so far",
    retryBtn: "Retry",
    possibleMatchesLabel: "possible matches",
    pendingCountLabel: "Pending",
    disposedCountLabel: "Disposed",
    dataFromNote:
      "Data from eCourtsIndia, a private provider of public court records.",
    truncatedNotice:
      "Showing the first 500 matches. Add a state or district to narrow the search.",
    tabAll: "All",
    tabPending: "Pending",
    tabDisposed: "Disposed",
    filterYear: "Year",
    allYears: "All years",
    filterCourtLevel: "Court level",
    allCourtLevels: "All levels",
    filterCaseType: "Case type",
    allCaseTypes: "All types",
    filterSearchPlaceholder: "Search within results...",
    sortLabel: "Sort",
    sortNewest: "Newest",
    sortOldest: "Oldest",
    sortNextHearing: "Next hearing",
    viewCards: "Cards",
    viewTable: "Table",
    downloadCsvBtn: "Download list (CSV)",
    matchedAsPetitioner: "Matched as: petitioner",
    matchedAsRespondent: "Matched as: respondent",
    filingDateLabel: "Filed",
    nextHearingLabel: "Next hearing",
    decisionDateLabel: "Decided",
    actsLabel: "Acts & sections",
    cnrLabel: "CNR",
    fullDetailsBtn: "Full details",
    explainCaseBtn: "Explain this case",
    detailCapReached:
      "You have reached the limit of 5 full case detail lookups for this session.",
    prevBtn: "Previous",
    nextBtn: "Next",
    noMatchesMsg:
      "No matches found. A result list is not proof that it is complete or that nothing else exists. Court data can be incomplete or delayed.",
    singleCaveat:
      "A result list is not proof that it is complete or that nothing else exists. Court data can be incomplete or delayed.",
    noScreeningNotice:
      "Do not use this tool to screen other people for jobs, rentals or loans without their consent.",
    neutralCaveat:
      "Name matches are not confirmed to be you; many people share the same name.",
    drawerTitle: "Case details",
    closeLabel: "Close",
    judgesLabel: "Judges",
    hearingTimelineLabel: "Hearing history",
    ordersLabel: "Orders & descriptions",
    sectionsCitedLabel: "Sections cited",
    askCaseQuestionPlaceholder: "Ask a question about this case...",
    sendBtn: "Ask",
    backToResults: "Back to results",
    caseExplanationTitle: "Case explanation",
    regenerateBtn: "Regenerate",
    copySummaryBtn: "Copy summary",
    recentFilingBanner:
      "This case was filed recently. The court may not have published hearings or orders yet.",
    caseFollowUpChips: [
      "What does this stage mean?",
      "When is the next date?",
      "What should I keep ready?",
      "Where can I get free legal help?",
    ],
  },
  "hi-IN": {
    title: "मेरे रिकॉर्ड जांचें",
    intro:
      "एक ही जगह नाम से संभावित ज़िला और उच्च न्यायालय के मामले खोजें।",
    privacyNote:
      "आपकी खोज KYR के सर्वर से eCourtsIndia (सार्वजनिक कोर्ट रिकॉर्ड का एक निजी, गैर-सरकारी प्रदाता) को भेजी जाती है। KYR आपका नाम या परिणाम सहेजता या लॉग नहीं करता।",
    ecourtsPrivacyLinkLabel: "eCourtsIndia गोपनीयता नीति",
    opensNewTab: "नए टैब में खुलता है",
    listenBtn: "सुनें",
    listenOffNote: "सेटिंग्स में आवाज़ के जवाब बंद हैं।",
    askBtn: "इस बारे में KYR से पूछें",
    formTitle: "मेरे केस खोजें",
    formSubtitle:
      "ज़िला और उच्च न्यायालय के रिकॉर्ड खोजने के लिए नाम और वैकल्पिक स्थान दर्ज करें।",
    fullNameLabel: "पूरा नाम",
    fullNamePlaceholder: "पूरा नाम लिखें (कम से कम 3 अक्षर)",
    stateLabel: "राज्य (वैकल्पिक)",
    allStates: "सभी राज्य",
    noStateHint: "राज्य और ज़िला चुनने से अधिक सटीक परिणाम मिलते हैं।",
    districtLabel: "ज़िला (वैकल्पिक)",
    allDistricts: "सभी ज़िले",
    roleLabel: "भूमिका",
    roleAny: "कोई भी",
    rolePetitioner: "याचिकाकर्ता या शिकायतकर्ता",
    roleRespondent: "प्रतिवादी या आरोपी",
    statusLabel: "केस की स्थिति",
    statusAny: "कोई भी",
    statusPending: "लंबित (Pending)",
    statusDisposed: "निस्तारित (Disposed)",
    matchLabel: "मिलान",
    matchExact: "सटीक शब्द",
    matchFuzzy: "मिलती-जुलती वर्तनी",
    consentLabel:
      "मैं अपना खुद का नाम खोज रहा/रही हूँ, या मेरे पास संबंधित व्यक्ति की अनुमति है।",
    findMyCasesBtn: "मेरे केस खोजें",
    searchingPrefix: "कोर्ट रिकॉर्ड खोजे जा रहे हैं... अब तक मिले:",
    searchingSuffix: "",
    retryBtn: "फिर से प्रयास करें",
    possibleMatchesLabel: "संभावित मिलान",
    pendingCountLabel: "लंबित",
    disposedCountLabel: "निस्तारित",
    dataFromNote:
      "डेटा eCourtsIndia (सार्वजनिक कोर्ट रिकॉर्ड का निजी प्रदाता) से प्राप्त है।",
    truncatedNotice:
      "पहले 500 मिलान दिखाए जा रहे हैं। खोज को सीमित करने के लिए राज्य या ज़िला चुनें।",
    tabAll: "सभी",
    tabPending: "लंबित",
    tabDisposed: "निस्तारित",
    filterYear: "वर्ष",
    allYears: "सभी वर्ष",
    filterCourtLevel: "अदालत स्तर",
    allCourtLevels: "सभी स्तर",
    filterCaseType: "केस प्रकार",
    allCaseTypes: "सभी प्रकार",
    filterSearchPlaceholder: "परिणामों में खोजें...",
    sortLabel: "क्रम",
    sortNewest: "नवीनतम",
    sortOldest: "सबसे पुराना",
    sortNextHearing: "अगली सुनवाई",
    viewCards: "कार्ड",
    viewTable: "तालिका",
    downloadCsvBtn: "सूची डाउनलोड करें (CSV)",
    matchedAsPetitioner: "मिलान: याचिकाकर्ता",
    matchedAsRespondent: "मिलान: प्रतिवादी",
    filingDateLabel: "दाखिल",
    nextHearingLabel: "अगली सुनवाई",
    decisionDateLabel: "निर्णय",
    actsLabel: "धाराएं और अधिनियम",
    cnrLabel: "CNR",
    fullDetailsBtn: "पूरा विवरण",
    explainCaseBtn: "इस केस को समझाएं",
    detailCapReached:
      "आप इस सत्र में 5 केस विवरण देखने की सीमा तक पहुँच गए हैं।",
    prevBtn: "पिछला",
    nextBtn: "अगला",
    noMatchesMsg:
      "कोई मिलान नहीं मिला। परिणाम सूची इस बात का प्रमाण नहीं है कि वह पूर्ण है या कुछ और मौजूद नहीं है। कोर्ट डेटा अधूरा या देरी से हो सकता है।",
    singleCaveat:
      "परिणाम सूची इस बात का प्रमाण नहीं है कि वह पूर्ण है या कुछ और मौजूद नहीं है। कोर्ट डेटा अधूरा या देरी से हो सकता है।",
    noScreeningNotice:
      "नौकरी, किराए या लोन के लिए किसी अन्य व्यक्ति की बिना अनुमति जांच करने हेतु इस टूल का उपयोग न करें।",
    neutralCaveat:
      "नाम का मिलान यह पक्का नहीं करता कि यह आप ही हैं; कई लोगों के नाम एक जैसे होते हैं।",
    drawerTitle: "केस विवरण",
    closeLabel: "बंद करें",
    judgesLabel: "न्यायाधीश",
    hearingTimelineLabel: "सुनवाई इतिहास",
    ordersLabel: "आदेश व विवरण",
    sectionsCitedLabel: "उद्धृत धाराएं",
    askCaseQuestionPlaceholder: "इस केस के बारे में सवाल पूछें...",
    sendBtn: "पूछें",
    backToResults: "परिणामों पर वापस जाएं",
    caseExplanationTitle: "केस विवरण",
    regenerateBtn: "फिर से समझाएं",
    copySummaryBtn: "सारांश कॉपी करें",
    recentFilingBanner:
      "यह मामला हाल ही में दर्ज किया गया है। अदालत ने अभी तक सुनवाई या आदेश प्रकाशित नहीं किए होंगे।",
    caseFollowUpChips: [
      "इस चरण का क्या मतलब है?",
      "अगली तारीख कब है?",
      "मुझे क्या तैयार रखना चाहिए?",
      "मुफ्त कानूनी सहायता कहाँ मिल सकती है?",
    ],
  },
  "mr-IN": {
    title: "माझी नोंद तपासा",
    intro:
      "एकाच ठिकाणी नावाने संभाव्य जिल्हा आणि उच्च न्यायालयाचे खटले शोधा.",
    privacyNote:
      "तुमचा शोध KYR च्या सर्व्हरवरून eCourtsIndia (सार्वजनिक न्यायालयीन नोंदींचा एक खाजगी, बिगर-सरकारी प्रदाता) कडे पाठवला जातो. KYR तुमचे नाव किंवा परिणाम साठवत किंवा लॉग करत नाही.",
    ecourtsPrivacyLinkLabel: "eCourtsIndia गोपनीयता धोरण",
    opensNewTab: "नवीन टॅबमध्ये उघडते",
    listenBtn: "ऐका",
    listenOffNote: "सेटिंग्जमध्ये आवाजाची उत्तरे बंद आहेत.",
    askBtn: "याबद्दल KYR ला विचारा",
    formTitle: "माझे खटले शोधा",
    formSubtitle:
      "जिल्हा आणि उच्च न्यायालयातील नोंदी शोधण्यासाठी नाव आणि ऐच्छिक ठिकाण टाका.",
    fullNameLabel: "पूर्ण नाव",
    fullNamePlaceholder: "पूर्ण नाव टाइप करा (किमान ३ अक्षरे)",
    stateLabel: "राज्य (ऐच्छिक)",
    allStates: "सर्व राज्ये",
    noStateHint: "राज्य आणि जिल्हा निवडल्यास अधिक अचूक परिणाम मिळतात.",
    districtLabel: "जिल्हा (ऐच्छिक)",
    allDistricts: "सर्व जिल्हे",
    roleLabel: "भूमिका",
    roleAny: "कोणतीही",
    rolePetitioner: "याचिकाकर्ता किंवा तक्रारदार",
    roleRespondent: "प्रतिवादी किंवा आरोपी",
    statusLabel: "खटल्याची स्थिती",
    statusAny: "कोणतीही",
    statusPending: "प्रलंबित (Pending)",
    statusDisposed: "निकाली (Disposed)",
    matchLabel: "जुळणी",
    matchExact: "अचूक शब्द",
    matchFuzzy: "सारखे स्पेलिंग",
    consentLabel:
      "मी माझे स्वतःचे नाव शोधत आहे, किंवा माझ्याकडे त्या व्यक्तीची परवानगी आहे.",
    findMyCasesBtn: "माझे खटले शोधा",
    searchingPrefix: "न्यायालयीन नोंदी शोधत आहे... आतापर्यंत सापडले:",
    searchingSuffix: "",
    retryBtn: "पुन्हा प्रयत्न करा",
    possibleMatchesLabel: "संभाव्य नोंदी",
    pendingCountLabel: "प्रलंबित",
    disposedCountLabel: "निकाली",
    dataFromNote:
      "माहिती eCourtsIndia (सार्वजनिक न्यायालयीन नोंदींचा खाजगी प्रदाता) कडून आहे.",
    truncatedNotice:
      "पहिले ५०० परिणाम दाखवले आहेत. शोध मर्यादित करण्यासाठी राज्य किंवा जिल्हा निवडा.",
    tabAll: "सर्व",
    tabPending: "प्रलंबित",
    tabDisposed: "निकाली",
    filterYear: "वर्ष",
    allYears: "सर्व वर्षे",
    filterCourtLevel: "न्यायालय स्तर",
    allCourtLevels: "सर्व स्तर",
    filterCaseType: "खटला प्रकार",
    allCaseTypes: "सर्व प्रकार",
    filterSearchPlaceholder: "परिणामांमध्ये शोधा...",
    sortLabel: "क्रम",
    sortNewest: "नवीनतम",
    sortOldest: "सर्वात जुने",
    sortNextHearing: "पुढील सुनावणी",
    viewCards: "कार्ड्स",
    viewTable: "तक्ता",
    downloadCsvBtn: "यादी डाउनलोड करा (CSV)",
    matchedAsPetitioner: "जुळणी: याचिकाकर्ता",
    matchedAsRespondent: "जुळणी: प्रतिवादी",
    filingDateLabel: "दाखल",
    nextHearingLabel: "पुढील सुनावणी",
    decisionDateLabel: "निर्णय",
    actsLabel: "कायदे व कलमे",
    cnrLabel: "CNR",
    fullDetailsBtn: "संपूर्ण तपशील",
    explainCaseBtn: "हा खटला समजावून सांगा",
    detailCapReached:
      "या सत्रात ५ खटल्यांचा संपूर्ण तपशील पाहण्याची मर्यादा पूर्ण झाली आहे.",
    prevBtn: "मागील",
    nextBtn: "पुढील",
    noMatchesMsg:
      "कोणतीही नोंद आढळली नाही. निकालाची यादी पूर्ण असल्याचा किंवा इतर काहीही अस्तित्वात नसल्याचा पुरावा नाही. न्यायालयीन डेटा अपूर्ण किंवा उशिरा अपडेट होऊ शकतो.",
    singleCaveat:
      "निकालाची यादी पूर्ण असल्याचा किंवा इतर काहीही अस्तित्वात नसल्याचा पुरावा नाही. न्यायालयीन डेटा अपूर्ण किंवा उशिरा अपडेट होऊ शकतो.",
    noScreeningNotice:
      "नोकरी, भाडे किंवा कर्जासाठी इतरांची परवानगीशिवाय तपासणी करण्यासाठी या साधनाचा वापर करू नका.",
    neutralCaveat:
      "नावाची जुळणी म्हणजे ती व्यक्ती तुम्हीच आहात असे नाही; अनेकांची नावे सारखी असतात.",
    drawerTitle: "खटल्याचा तपशील",
    closeLabel: "बंद करा",
    judgesLabel: "न्यायाधीश",
    hearingTimelineLabel: "सुनावणी इतिहास",
    ordersLabel: "आदेश व वर्णन",
    sectionsCitedLabel: "उद्धृत कलमे",
    askCaseQuestionPlaceholder: "या खटल्याबद्दल प्रश्न विचारा...",
    sendBtn: "विचारा",
    backToResults: "निकालांकडे परत जा",
    caseExplanationTitle: "खटल्याचे स्पष्टीकरण",
    regenerateBtn: "पुन्हा तयार करा",
    copySummaryBtn: "सारांश कॉपी करा",
    recentFilingBanner:
      "हा खटला अलीकडेच दाखल झाला आहे. न्यायालयाने अद्याप सुनावणी किंवा आदेश प्रसिद्ध केलेले नसू शकतात.",
    caseFollowUpChips: [
      "या टप्प्याचा अर्थ काय?",
      "पुढील तारीख कधी आहे?",
      "मी काय तयार ठेवावे?",
      "मोफत कायदेशीर मदत कुठे मिळेल?",
    ],
  },
  "ta-IN": {
    title: "என் பதிவுகளைச் சரிபார்க்கவும்",
    intro:
      "மாவட்ட மற்றும் உயர் நீதிமன்ற வழக்குகளை ஒரே இடத்தில் பெயரால் தேடுங்கள்.",
    privacyNote:
      "உங்கள் தேடல் KYR சேவையகத்திலிருந்து eCourtsIndia (பொது நீதிமன்றப் பதிவுகளை வழங்கும் தனியார், அரசு சாரா நிறுவனம்) என்பதற்கு அனுப்பப்படுகிறது. KYR உங்கள் பெயரையோ முடிவுகளையோ சேமிக்காது.",
    ecourtsPrivacyLinkLabel: "eCourtsIndia தனியுரிமைக் கொள்கை",
    opensNewTab: "புதிய தாவலில் திறக்கும்",
    listenBtn: "கேளுங்கள்",
    listenOffNote: "அமைப்புகளில் குரல் பதில்கள் முடக்கப்பட்டுள்ளன.",
    askBtn: "இதைப்பற்றி KYR-இடம் கேளுங்கள்",
    formTitle: "என் வழக்குகளைக் கண்டறியவும்",
    formSubtitle:
      "மாவட்ட மற்றும் உயர் நீதிமன்றப் பதிவுகளைத் தேட பெயர் மற்றும் விருப்ப இடத்தை உள்ளிடவும்.",
    fullNameLabel: "முழுப் பெயர்",
    fullNamePlaceholder: "முழுப் பெயரைத் தட்டச்சு செய்யவும் (குறைந்தது 3 எழுத்துகள்)",
    stateLabel: "மாநிலம் (விருப்பம்)",
    allStates: "அனைத்து மாநிலங்களும்",
    noStateHint: "மாநிலம் மற்றும் மாவட்டத்தைத் தேர்ந்தெடுப்பது துல்லியமான முடிவுகளைத் தரும்.",
    districtLabel: "மாவட்டம் (விருப்பம்)",
    allDistricts: "அனைத்து மாவட்டங்களும்",
    roleLabel: "பங்கு",
    roleAny: "ஏதேனும்",
    rolePetitioner: "மனுதாரர் அல்லது புகார்தாரர்",
    roleRespondent: "எதிர்மனுதாரர் அல்லது குற்றம் சாட்டப்பட்டவர்",
    statusLabel: "வழக்கு நிலை",
    statusAny: "ஏதேனும்",
    statusPending: "நிலுவையில் (Pending)",
    statusDisposed: "முடிந்தது (Disposed)",
    matchLabel: "பொருத்தம்",
    matchExact: "சரியான சொற்கள்",
    matchFuzzy: "ஒத்த எழுத்துக்கூட்டல்கள்",
    consentLabel:
      "நான் என் சொந்தப் பெயரைத் தேடுகிறேன், அல்லது அந்த நபரின் அனுமதி உள்ளது.",
    findMyCasesBtn: "என் வழக்குகளைக் கண்டறியவும்",
    searchingPrefix: "நீதிமன்றப் பதிவுகள் தேடப்படுகின்றன... இதுவரை:",
    searchingSuffix: "",
    retryBtn: "மீண்டும் முயற்சி",
    possibleMatchesLabel: "சாத்தியமான பொருத்தங்கள்",
    pendingCountLabel: "நிலுவையில்",
    disposedCountLabel: "முடிந்தது",
    dataFromNote:
      "பொது நீதிமன்றப் பதிவுகளை வழங்கும் தனியார் நிறுவனமான eCourtsIndia-விலிருந்து தரவு.",
    truncatedNotice:
      "முதல் 500 பொருத்தங்கள் காட்டப்படுகின்றன. தேடலைக் குறுக்க மாநிலம் அல்லது மாவட்டத்தைச் சேர்க்கவும்.",
    tabAll: "அனைத்தும்",
    tabPending: "நிலுவையில்",
    tabDisposed: "முடிந்தது",
    filterYear: "ஆண்டு",
    allYears: "அனைத்து ஆண்டுகளும்",
    filterCourtLevel: "நீதிமன்ற நிலை",
    allCourtLevels: "அனைத்து நிலைகளும்",
    filterCaseType: "வழக்கு வகை",
    allCaseTypes: "அனைத்து வகைகளும்",
    filterSearchPlaceholder: "முடிவுகளுக்குள் தேடு...",
    sortLabel: "வரிசை",
    sortNewest: "புதியது",
    sortOldest: "பழையது",
    sortNextHearing: "அடுத்த விசாரணை",
    viewCards: "அட்டைகள்",
    viewTable: "அட்டவணை",
    downloadCsvBtn: "பட்டியலைப் பதிவிறக்கவும் (CSV)",
    matchedAsPetitioner: "பொருத்தம்: மனுதாரர்",
    matchedAsRespondent: "பொருத்தம்: எதிர்மனுதாரர்",
    filingDateLabel: "தாக்கல்",
    nextHearingLabel: "அடுத்த விசாரணை",
    decisionDateLabel: "தீர்ப்பு",
    actsLabel: "சட்டங்கள் மற்றும் பிரிவுகள்",
    cnrLabel: "CNR",
    fullDetailsBtn: "முழு விவரங்கள்",
    explainCaseBtn: "இந்த வழக்கை விளக்கு",
    detailCapReached:
      "இந்த அமர்வில் 5 முழு வழக்கு விவரங்களைப் பார்க்கும் வரம்பை எட்டிவிட்டீர்கள்.",
    prevBtn: "முந்தைய",
    nextBtn: "அடுத்த",
    noMatchesMsg:
      "பொருத்தங்கள் எதுவும் கிடைக்கவில்லை. முடிவுப் பட்டியல் முழுமையானது என்பதற்கோ வேறு எதுவும் இல்லை என்பதற்கோ ஆதாரம் அல்ல. நீதிமன்றத் தரவு முழுமையற்றதாகவோ தாமதமாகவோ இருக்கலாம்.",
    singleCaveat:
      "முடிவுப் பட்டியல் முழுமையானது என்பதற்கோ வேறு எதுவும் இல்லை என்பதற்கோ ஆதாரம் அல்ல. நீதிமன்றத் தரவு முழுமையற்றதாகவோ தாமதமாகவோ இருக்கலாம்.",
    noScreeningNotice:
      "வேலை, வாடகை அல்லது கடனுக்காக மற்றவர்களின் அனுமதியின்றி சரிபார்க்க இந்தக் கருவியைப் பயன்படுத்தாதீர்கள்.",
    neutralCaveat:
      "பெயர் பொருந்தினாலும் அது நீங்கள்தான் என உறுதிப்படுத்தப்படவில்லை; பலருக்கு ஒரே பெயர் இருக்கலாம்.",
    drawerTitle: "வழக்கு விவரங்கள்",
    closeLabel: "மூடு",
    judgesLabel: "நீதிபதிகள்",
    hearingTimelineLabel: "விசாரணை வரலாறு",
    ordersLabel: "உத்தரவுகள் மற்றும் விளக்கங்கள்",
    sectionsCitedLabel: "குறிப்பிடப்பட்ட பிரிவுகள்",
    askCaseQuestionPlaceholder: "இந்த வழக்கைப் பற்றி கேள்வி கேளுங்கள்...",
    sendBtn: "கேள்",
    backToResults: "முடிவுகளுக்குத் திரும்பு",
    caseExplanationTitle: "வழக்கு விளக்கம்",
    regenerateBtn: "மீண்டும் உருவாக்கு",
    copySummaryBtn: "சுருக்கத்தை நகலெடு",
    recentFilingBanner:
      "இந்த வழக்கு சமீபத்தில் தாக்கல் செய்யப்பட்டது. நீதிமன்றம் இன்னும் விசாரணைகள் அல்லது உத்தரவுகளை வெளியிடாமல் இருக்கலாம்.",
    caseFollowUpChips: [
      "இந்த நிலையின் அர்த்தம் என்ன?",
      "அடுத்த தேதி எப்போது?",
      "நான் என்ன தயாராக வைத்திருக்க வேண்டும்?",
      "இலவச சட்ட உதவி எங்கே கிடைக்கும்?",
    ],
  },
  "bn-IN": {
    title: "আমার রেকর্ড যাচাই করুন",
    intro:
      "একই জায়গায় নাম দিয়ে সম্ভাব্য জেলা ও হাইকোর্টের মামলা খুঁজুন।",
    privacyNote:
      "আপনার অনুসন্ধান KYR-এর সার্ভার থেকে eCourtsIndia (সরকারি নয় এমন একটি বেসরকারি পাবলিক কোর্ট রেকর্ড প্রদানকারী)-এ পাঠানো হয়। KYR আপনার নাম বা ফলাফল সংরক্ষণ বা লগ করে না।",
    ecourtsPrivacyLinkLabel: "eCourtsIndia গোপনীয়তা নীতি",
    opensNewTab: "নতুন ট্যাবে খুলবে",
    listenBtn: "শুনুন",
    listenOffNote: "সেটিংসে ভয়েস উত্তর বন্ধ করা আছে।",
    askBtn: "এ বিষয়ে KYR-কে জিজ্ঞাসা করুন",
    formTitle: "আমার মামলা খুঁজুন",
    formSubtitle:
      "জেলা ও হাইকোর্টের রেকর্ড খুঁজতে নাম এবং ঐচ্ছিক অবস্থান লিখুন।",
    fullNameLabel: "পূর্ণ নাম",
    fullNamePlaceholder: "পূর্ণ নাম টাইপ করুন (ন্যূনতম ৩ অক্ষর)",
    stateLabel: "রাজ্য (ঐচ্ছিক)",
    allStates: "সব রাজ্য",
    noStateHint: "রাজ্য ও জেলা নির্বাচন করলে আরও নির্ভুল ফলাফল পাওয়া যায়।",
    districtLabel: "জেলা (ঐচ্ছিক)",
    allDistricts: "সব জেলা",
    roleLabel: "ভূমিকা",
    roleAny: "যেকোনো",
    rolePetitioner: "আবেদনকারী বা অভিযোগকারী",
    roleRespondent: "প্রতিপক্ষ বা অভিযুক্ত",
    statusLabel: "মামলার অবস্থা",
    statusAny: "যেকোনো",
    statusPending: "বিচারাধীন (Pending)",
    statusDisposed: "নিষ্পত্তি (Disposed)",
    matchLabel: "মিল",
    matchExact: "সঠিক শব্দ",
    matchFuzzy: "কাছাকাছি বানান",
    consentLabel:
      "আমি আমার নিজের নাম খুঁজছি, অথবা সংশ্লিষ্ট ব্যক্তির অনুমতি রয়েছে।",
    findMyCasesBtn: "আমার মামলা খুঁজুন",
    searchingPrefix: "আদালতের রেকর্ড খোঁজা হচ্ছে... এখন পর্যন্ত:",
    searchingSuffix: "",
    retryBtn: "আবার চেষ্টা করুন",
    possibleMatchesLabel: "সম্ভাব্য মিল",
    pendingCountLabel: "বিচারাধীন",
    disposedCountLabel: "নিষ্পত্তি",
    dataFromNote:
      "তথ্য eCourtsIndia (পাবলিক কোর্ট রেকর্ডের বেসরকারি প্রদানকারী) থেকে প্রাপ্ত।",
    truncatedNotice:
      "প্রথম ৫০০টি মিল দেখানো হচ্ছে। অনুসন্ধান সীমিত করতে রাজ্য বা জেলা যোগ করুন।",
    tabAll: "সব",
    tabPending: "বিচারাধীন",
    tabDisposed: "নিষ্পত্তি",
    filterYear: "বছর",
    allYears: "সব বছর",
    filterCourtLevel: "আদালতের স্তর",
    allCourtLevels: "সব স্তর",
    filterCaseType: "মামলার ধরন",
    allCaseTypes: "সব ধরন",
    filterSearchPlaceholder: "ফলাফলের মধ্যে খুঁজুন...",
    sortLabel: "সাজান",
    sortNewest: "নতুনতম",
    sortOldest: "পুরোনো",
    sortNextHearing: "পরবর্তী শুনানি",
    viewCards: "কার্ড",
    viewTable: "টেবিল",
    downloadCsvBtn: "তালিকা ডাউনলোড করুন (CSV)",
    matchedAsPetitioner: "মিল: আবেদনকারী",
    matchedAsRespondent: "মিল: প্রতিপক্ষ",
    filingDateLabel: "দাখিল",
    nextHearingLabel: "পরবর্তী শুনানি",
    decisionDateLabel: "রায়",
    actsLabel: "আইন ও ধারা",
    cnrLabel: "CNR",
    fullDetailsBtn: "সম্পূর্ণ বিবরণ",
    explainCaseBtn: "এই মামলাটি ব্যাখ্যা করুন",
    detailCapReached:
      "এই সেশনে ৫টি মামলার সম্পূর্ণ বিবরণ দেখার সীমা পূর্ণ হয়েছে।",
    prevBtn: "পূর্ববর্তী",
    nextBtn: "পরবর্তী",
    noMatchesMsg:
      "কোনো মিল পাওয়া যায়নি। ফলাফলের তালিকা সম্পূর্ণ বা অন্য কিছু নেই এমন প্রমাণ নয়। আদালতের তথ্য অসম্পূর্ণ বা বিলম্বিত হতে পারে।",
    singleCaveat:
      "ফলাফলের তালিকা সম্পূর্ণ বা অন্য কিছু নেই এমন প্রমাণ নয়। আদালতের তথ্য অসম্পূর্ণ বা বিলম্বিত হতে পারে।",
    noScreeningNotice:
      "চাকরি, বাড়িভাড়া বা ঋণের জন্য অন্য কারো অনুমতি ছাড়া যাচাই করতে এই টুল ব্যবহার করবেন না।",
    neutralCaveat:
      "নামের মিল মানেই তা আপনার মামলা নয়; অনেকেরই একই নাম থাকতে পারে।",
    drawerTitle: "মামলার বিবরণ",
    closeLabel: "বন্ধ করুন",
    judgesLabel: "বিচারক",
    hearingTimelineLabel: "শুনানির ইতিহাস",
    ordersLabel: "আদেশ ও বিবরণ",
    sectionsCitedLabel: "উল্লিখিত ধারা",
    askCaseQuestionPlaceholder: "এই মামলা সম্পর্কে প্রশ্ন করুন...",
    sendBtn: "জিজ্ঞাসা করুন",
    backToResults: "ফলাফলে ফিরে যান",
    caseExplanationTitle: "মামলার ব্যাখ্যা",
    regenerateBtn: "পুনরায় তৈরি করুন",
    copySummaryBtn: "সারসংক্ষেপ কপি করুন",
    recentFilingBanner:
      "এই মামলাটি সম্প্রতি দায়ের করা হয়েছে। আদালত এখনও শুনানি বা আদেশ প্রকাশ নাও করে থাকতে পারে।",
    caseFollowUpChips: [
      "এই ধাপটির অর্থ কী?",
      "পরবর্তী তারিখ কবে?",
      "আমার কী প্রস্তুত রাখা উচিত?",
      "বিনামূল্যে আইনি সহায়তা কোথায় পাব?",
    ],
  },
};

import type { RecordsErrorType } from "./records-search";

export const RECORDS_ERROR_MESSAGES: Record<
  LanguageCode,
  Record<RecordsErrorType, string>
> = {
  "en-IN": {
    CONFIG_MISSING: "Record search is not configured",
    UPSTREAM_NETWORK:
      "Could not reach the court records service. Check your connection and try again.",
    UPSTREAM_TIMEOUT:
      "The court records service took too long to respond. Try adding a state or district.",
    UPSTREAM_AUTH: "Record search is not configured",
    UPSTREAM_CREDITS: "Search limit reached for now",
    UPSTREAM_RATE_LIMIT:
      "Too many court record requests right now. Please wait a moment and retry.",
    UPSTREAM_BAD_REQUEST:
      "The search parameters were not accepted. Please check your inputs and retry.",
    UPSTREAM_SERVER:
      "The court records service returned a server error. Please retry.",
    UPSTREAM_BAD_RESPONSE:
      "Received an unexpected response from the court records service.",
    VALIDATION: "Please check your inputs and try again.",
    RATE_LIMITED:
      "You have reached the limit of 5 searches per 10 minutes. Please wait before searching again.",
    DISTINCT_NAMES_LIMIT:
      "You can search at most 3 different names per 30 minutes to help prevent bulk lookups.",
  },
  "hi-IN": {
    CONFIG_MISSING: "रिकॉर्ड खोज कॉन्फ़िगर नहीं है",
    UPSTREAM_NETWORK:
      "कोर्ट रिकॉर्ड सेवा से संपर्क नहीं हो सका। अपना कनेक्शन जांचें और फिर प्रयास करें।",
    UPSTREAM_TIMEOUT:
      "कोर्ट रिकॉर्ड सेवा ने जवाब देने में बहुत समय लिया। राज्य या ज़िला चुनकर प्रयास करें।",
    UPSTREAM_AUTH: "रिकॉर्ड खोज कॉन्फ़िगर नहीं है",
    UPSTREAM_CREDITS: "अभी के लिए खोज सीमा पूरी हो गई है",
    UPSTREAM_RATE_LIMIT:
      "अभी बहुत अधिक अनुरोध हैं। कृपया कुछ देर रुकें और फिर प्रयास करें।",
    UPSTREAM_BAD_REQUEST:
      "खोज विवरण स्वीकार नहीं किए गए। कृपया अपनी जानकारी जांचें और फिर प्रयास करें।",
    UPSTREAM_SERVER:
      "कोर्ट रिकॉर्ड सेवा में सर्वर त्रुटि आई। कृपया फिर प्रयास करें।",
    UPSTREAM_BAD_RESPONSE:
      "कोर्ट रिकॉर्ड सेवा से अनपेक्षित उत्तर प्राप्त हुआ।",
    VALIDATION: "कृपया अपनी जानकारी जांचें और फिर प्रयास करें।",
    RATE_LIMITED:
      "आप 10 मिनट में 5 खोजों की सीमा तक पहुँच गए हैं। कृपया थोड़ी देर बाद प्रयास करें।",
    DISTINCT_NAMES_LIMIT:
      "थोक खोज रोकने के लिए आप 30 मिनट में अधिकतम 3 अलग-अलग नाम खोज सकते हैं।",
  },
  "mr-IN": {
    CONFIG_MISSING: "नोंद शोध कॉन्फिगर केलेला नाही",
    UPSTREAM_NETWORK:
      "न्यायालयीन नोंद सेवेशी संपर्क होऊ शकला नाही. कनेक्शन तपासा आणि पुन्हा प्रयत्न करा.",
    UPSTREAM_TIMEOUT:
      "न्यायालयीन नोंद सेवेने प्रतिसाद देण्यास खूप वेळ घेतला. राज्य किंवा जिल्हा निवडून पहा.",
    UPSTREAM_AUTH: "नोंद शोध कॉन्फिगर केलेला नाही",
    UPSTREAM_CREDITS: "सध्यासाठी शोध मर्यादा संपली आहे",
    UPSTREAM_RATE_LIMIT:
      "सध्या खूप जास्त विनंत्या आहेत. कृपया थोडा वेळ थांबून पुन्हा प्रयत्न करा.",
    UPSTREAM_BAD_REQUEST:
      "शोध तपशील स्वीकारले गेले नाहीत. कृपया माहिती तपासा आणि पुन्हा प्रयत्न करा.",
    UPSTREAM_SERVER:
      "न्यायालयीन नोंद सेवेत सर्व्हर त्रुटी आली. कृपया पुन्हा प्रयत्न करा.",
    UPSTREAM_BAD_RESPONSE:
      "न्यायालयीन नोंद सेवेकडून अनपेक्षित प्रतिसाद मिळाला.",
    VALIDATION: "कृपया तुमची माहिती तपासा आणि पुन्हा प्रयत्न करा.",
    RATE_LIMITED:
      "१० मिनिटांत ५ शोधांची मर्यादा पूर्ण झाली आहे. कृपया थोड्या वेळाने पुन्हा प्रयत्न करा.",
    DISTINCT_NAMES_LIMIT:
      "मोठ्या प्रमाणावर शोध टाळण्यासाठी तुम्ही ३० मिनिटांत जास्तीत जास्त ३ वेगवेगळी नावे शोधू शकता.",
  },
  "ta-IN": {
    CONFIG_MISSING: "பதிவுத் தேடல் கட்டமைக்கப்படவில்லை",
    UPSTREAM_NETWORK:
      "நீதிமன்றப் பதிவு சேவையைத் தொடர்பு கொள்ள முடியவில்லை. இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.",
    UPSTREAM_TIMEOUT:
      "நீதிமன்றப் பதிவு சேவை பதிலளிக்க அதிக நேரம் எடுத்தது. மாநிலம் அல்லது மாவட்டத்தைத் தேர்ந்தெடுக்கவும்.",
    UPSTREAM_AUTH: "பதிவுத் தேடல் கட்டமைக்கப்படவில்லை",
    UPSTREAM_CREDITS: "தற்போதைய தேடல் வரம்பு முடிந்துவிட்டது",
    UPSTREAM_RATE_LIMIT:
      "தற்போது அதிக கோரிக்கைகள் உள்ளன. சற்று காத்திருந்து மீண்டும் முயற்சிக்கவும்.",
    UPSTREAM_BAD_REQUEST:
      "தேடல் விவரங்கள் ஏற்கப்படவில்லை. உள்ளீடுகளைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.",
    UPSTREAM_SERVER:
      "நீதிமன்றப் பதிவு சேவையில் சேவையகப் பிழை ஏற்பட்டது. மீண்டும் முயற்சிக்கவும்.",
    UPSTREAM_BAD_RESPONSE:
      "நீதிமன்றப் பதிவு சேவையிலிருந்து எதிர்பாராத பதில் வந்தது.",
    VALIDATION: "உங்கள் உள்ளீடுகளைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.",
    RATE_LIMITED:
      "10 நிமிடங்களில் 5 தேடல்கள் என்ற வரம்பை எட்டிவிட்டீர்கள். சற்றுப் பிறகு முயற்சிக்கவும்.",
    DISTINCT_NAMES_LIMIT:
      "மொத்தத் தேடலைத் தடுக்க 30 நிமிடங்களில் அதிகபட்சம் 3 வெவ்வேறு பெயர்களை மட்டுமே தேட முடியும்.",
  },
  "bn-IN": {
    CONFIG_MISSING: "রেকর্ড অনুসন্ধান কনফিগার করা নেই",
    UPSTREAM_NETWORK:
      "আদালতের রেকর্ড পরিষেবার সাথে যোগাযোগ করা যায়নি। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।",
    UPSTREAM_TIMEOUT:
      "আদালতের রেকর্ড পরিষেবা উত্তর দিতে অনেক সময় নিয়েছে। রাজ্য বা জেলা যোগ করে চেষ্টা করুন।",
    UPSTREAM_AUTH: "রেকর্ড অনুসন্ধান কনফিগার করা নেই",
    UPSTREAM_CREDITS: "আপাতত অনুসন্ধানের সীমা শেষ হয়েছে",
    UPSTREAM_RATE_LIMIT:
      "এই মুহূর্তে অনেক বেশি অনুরোধ এসেছে। অনুগ্রহ করে কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।",
    UPSTREAM_BAD_REQUEST:
      "অনুসন্ধানের তথ্য গ্রহণ করা হয়নি। অনুগ্রহ করে তথ্য যাচাই করে আবার চেষ্টা করুন।",
    UPSTREAM_SERVER:
      "আদালতের রেকর্ড পরিষেবায় সার্ভার ত্রুটি হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।",
    UPSTREAM_BAD_RESPONSE:
      "আদালতের রেকর্ড পরিষেবা থেকে অপ্রত্যাশিত উত্তর পাওয়া গেছে।",
    VALIDATION: "অনুগ্রহ করে আপনার তথ্য যাচাই করে আবার চেষ্টা করুন।",
    RATE_LIMITED:
      "আপনি ১০ মিনিটে ৫টি অনুসন্ধানের সীমায় পৌঁছেছেন। কিছুক্ষণ পর আবার চেষ্টা করুন।",
    DISTINCT_NAMES_LIMIT:
      "গণ-অনুসন্ধান রোধ করতে আপনি ৩০ মিনিটে সর্বোচ্চ ৩টি ভিন্ন নাম অনুসন্ধান করতে পারবেন।",
  },
};
