import { LanguageCode, TopicId } from "./types";

export interface UiStrings {
  newChat: string;
  caseStatus: string;
  checkMyRecords: string;
  help: string;
  recent: string;
  recentEmpty: string;
  clearData: string;
  clearConfirm: string;
  clear: string;
  cancel: string;
  privacyAbout: string;
  selectTopicPrompt: string;
  inputPlaceholder: string;
  orTypeQuestion: string;
  disclaimerPrefix: string;
  freeLegalAid: string;
  heroTitle: string;
  heroSubtitle: string;
  readyLabel: string;
  tapToSpeak: string;
  featureVoice: string;
  featureFast: string;
  featureReliable: string;
  sayWakePhrase: string;
  heardWakePhrase: string;
  didNotHearWake: string;
  handsFreeTooltip: string;
  handsFreeConsentBody: string;
  settings: string;
  settingsSectionVoice: string;
  spokenReplies: string;
  voiceLabel: string;
  voiceFemale: string;
  voiceMale: string;
  playSample: string;
  playingSample: string;
  settingsSectionHandsFree: string;
  listenForWake: string;
  handsFreeExplain: string;
  handsFreeUnavailable: string;
  settingsSectionPrivacy: string;
  settingsPrivacyNote: string;
  resetSettings: string;
  resetConfirm: string;
  tapAnywhereToStart: string;
  close: string;
  topics: Record<TopicId, string>;
}

export const UI_STRINGS: Record<LanguageCode, UiStrings> = {
  "en-IN": {
    newChat: "New chat",
    caseStatus: "Case status",
    checkMyRecords: "Check my records",
    help: "Help",
    recent: "Recent",
    recentEmpty: "Your chats from this session appear here.",
    clearData: "Clear my data",
    clearConfirm: "Clear this session?",
    clear: "Clear",
    cancel: "Cancel",
    privacyAbout: "Privacy and about",
    selectTopicPrompt: "Select a topic to tailor your questions",
    inputPlaceholder: "Type or tap the mic to speak",
    orTypeQuestion: "Or type your question...",
    disclaimerPrefix: "KYR gives information only, not legal advice. Free legal aid:",
    freeLegalAid: "NALSA 15100",
    heroTitle: "Speak your problem",
    heroSubtitle: "KYR explains your legal rights in simple language",
    readyLabel: "Ready",
    tapToSpeak: "Tap to speak",
    featureVoice: "Voice replies",
    featureFast: "Fast answer",
    featureReliable: "Reliable info",
    sayWakePhrase: "Waiting for 'Hey Kural'",
    heardWakePhrase: "Heard 'Hey Kural'",
    didNotHearWake: "I did not hear a question. Say 'Hey Kural' and ask again.",
    handsFreeTooltip: "Hands-free mode with Hey Kural wake phrase",
    handsFreeConsentBody:
      "Hands-free mode listens for 'Hey Kural'. In Chrome, the browser may send this audio to Google's speech service to detect the phrase. KYR does not store audio. You can turn this off at any time.",
    settings: "Settings",
    settingsSectionVoice: "Voice",
    spokenReplies: "Spoken replies",
    voiceLabel: "Voice",
    voiceFemale: "Female",
    voiceMale: "Male",
    playSample: "Play sample",
    playingSample: "Playing...",
    settingsSectionHandsFree: "Hands-free",
    listenForWake: "Listen for 'Hey Kural'",
    handsFreeExplain:
      "KYR listens for 'Hey Kural' while this tab is open. In Chrome, the browser may send this audio to Google's speech service to detect the phrase. KYR does not store audio.",
    handsFreeUnavailable: "Not available in this browser",
    settingsSectionPrivacy: "Device preferences",
    settingsPrivacyNote:
      "These preferences are saved on this device only. Chats, audio and case numbers are never saved.",
    resetSettings: "Reset settings",
    resetConfirm: "Reset all preferences to defaults?",
    tapAnywhereToStart: "Tap anywhere to start hands-free",
    close: "Close",
    topics: {
      consumer: "Consumer rights",
      labour: "Labour and wages",
      women_family: "Women and family",
      police_fir: "Police and FIR",
      property: "Property and land",
      records: "Check my records",
      general: "General questions",
    },
  },
  "hi-IN": {
    newChat: "नई चैट",
    caseStatus: "केस स्थिति",
    checkMyRecords: "मेरे रिकॉर्ड जांचें",
    help: "सहायता",
    recent: "हाल की चैट",
    recentEmpty: "इस सत्र की आपकी चैट यहाँ दिखेंगी।",
    clearData: "मेरा डेटा मिटाएं",
    clearConfirm: "यह सत्र मिटाएं?",
    clear: "मिटाएं",
    cancel: "रद्द करें",
    privacyAbout: "गोपनीयता और जानकारी",
    selectTopicPrompt: "अपने प्रश्नों के लिए एक विषय चुनें",
    inputPlaceholder: "लिखें या बोलने के लिए माइक दबाएं",
    orTypeQuestion: "या अपना प्रश्न यहाँ लिखें...",
    disclaimerPrefix: "KYR केवल जानकारी देता है, कानूनी सलाह नहीं। मुफ़्त कानूनी सहायता:",
    freeLegalAid: "NALSA 15100",
    heroTitle: "अपनी समस्या बोलकर बताएं",
    heroSubtitle: "KYR आपके कानूनी अधिकार सरल भाषा में समझाता है",
    readyLabel: "तैयार",
    tapToSpeak: "बोलने के लिए टैप करें",
    featureVoice: "आवाज़ में जवाब",
    featureFast: "तुरंत उत्तर",
    featureReliable: "भरोसेमंद जानकारी",
    sayWakePhrase: "शुरू करने के लिए 'Hey Kural' बोलें",
    heardWakePhrase: "'Hey Kural' सुना",
    didNotHearWake: "कुछ सुनाई नहीं दिया। फिर कोशिश करने के लिए Hey Kural बोलें।",
    handsFreeTooltip: "Hey Kural वेक फ़्रेज़ के साथ हैंड्स-फ़्री मोड",
    handsFreeConsentBody:
      "हैंड्स-फ़्री मोड 'Hey Kural' सुनता है। Chrome में, ब्राउज़र इस वाक्यांश को पहचानने के लिए ऑडियो Google की स्पीच सेवा पर भेज सकता है। KYR कोई ऑडियो स्टोर नहीं करता। आप इसे कभी भी बंद कर सकते हैं।",
    settings: "सेटिंग्स",
    settingsSectionVoice: "आवाज़",
    spokenReplies: "आवाज़ में जवाब",
    voiceLabel: "आवाज़ चुनें",
    voiceFemale: "महिला",
    voiceMale: "पुरुष",
    playSample: "नमूना सुनें",
    playingSample: "चल रहा है...",
    settingsSectionHandsFree: "हैंड्स-फ़्री",
    listenForWake: "'Hey Kural' सुनें",
    handsFreeExplain:
      "जब यह टैब खुला हो तब KYR 'Hey Kural' सुनता है। Chrome में, ब्राउज़र इस वाक्यांश को पहचानने के लिए ऑडियो Google की स्पीच सेवा पर भेज सकता है। KYR ऑडियो स्टोर नहीं करता।",
    handsFreeUnavailable: "इस ब्राउज़र में उपलब्ध नहीं है",
    settingsSectionPrivacy: "डिवाइस प्राथमिकताएँ",
    settingsPrivacyNote:
      "ये प्राथमिकताएं केवल इसी डिवाइस पर सहेजी जाती हैं। चैट, ऑडियो और केस नंबर कभी सहेजे नहीं जाते।",
    resetSettings: "सेटिंग्स रीसेट करें",
    resetConfirm: "सभी प्राथमिकताएं डिफ़ॉल्ट पर रीसेट करें?",
    tapAnywhereToStart: "हैंड्स-फ़्री शुरू करने के लिए कहीं भी टैप करें",
    close: "बंद करें",
    topics: {
      consumer: "उपभोक्ता अधिकार",
      labour: "श्रम और वेतन",
      women_family: "महिला और परिवार",
      police_fir: "पुलिस और FIR",
      property: "संपत्ति और ज़मीन",
      records: "मेरे रिकॉर्ड जांचें",
      general: "सामान्य प्रश्न",
    },
  },
  "mr-IN": {
    newChat: "नवीन चॅट",
    caseStatus: "खटल्याची स्थिती",
    checkMyRecords: "माझी नोंद तपासा",
    help: "मदत",
    recent: "अलीकडील चॅट",
    recentEmpty: "या सत्रातील तुमचे चॅट येथे दिसतील.",
    clearData: "माझा डेटा पुसा",
    clearConfirm: "हे सत्र पुसायचे का?",
    clear: "पुसा",
    cancel: "रद्द करा",
    privacyAbout: "गोपनीयता आणि माहिती",
    selectTopicPrompt: "तुमच्या प्रश्नांसाठी एक विषय निवडा",
    inputPlaceholder: "टाइप करा किंवा बोलण्यासाठी माइक दाबा",
    orTypeQuestion: "किंवा तुमचा प्रश्न येथे टाइप करा...",
    disclaimerPrefix: "KYR फक्त माहिती देते, कायदेशीर सल्ला नाही. मोफत कायदेशीर मदत:",
    freeLegalAid: "NALSA 15100",
    heroTitle: "तुमची समस्या बोलून सांगा",
    heroSubtitle: "KYR तुमचे कायदेशीर हक्क सोप्या भाषेत समजावून सांगते",
    readyLabel: "तयार",
    tapToSpeak: "बोलण्यासाठी टॅप करा",
    featureVoice: "आवाजात उत्तर",
    featureFast: "जलद उत्तर",
    featureReliable: "विश्वासार्ह माहिती",
    sayWakePhrase: "सुरू करण्यासाठी 'Hey Kural' म्हणा",
    heardWakePhrase: "'Hey Kural' ऐकले",
    didNotHearWake: "काहीही ऐकू आले नाही. पुन्हा प्रयत्न करण्यासाठी Hey Kural म्हणा.",
    handsFreeTooltip: "Hey Kural वेक फ्रेझसह हँड्स-फ्री मोड",
    handsFreeConsentBody:
      "हँड्स-फ्री मोड 'Hey Kural' ऐकतो. Chrome मध्ये, हा वाक्प्रचार ओळखण्यासाठी ब्राउझर हा ऑडिओ Google च्या स्पीच सेवेकडे पाठवू शकतो. KYR कोणताही ऑडिओ साठवत नाही. तुम्ही हे कधीही बंद करू शकता.",
    settings: "सेटिंग्ज",
    settingsSectionVoice: "आवाज",
    spokenReplies: "आवाजात उत्तरे",
    voiceLabel: "आवाज",
    voiceFemale: "महिला",
    voiceMale: "पुरुष",
    playSample: "नमुना ऐका",
    playingSample: "सुरू आहे...",
    settingsSectionHandsFree: "हँड्स-फ्री",
    listenForWake: "'Hey Kural' ऐका",
    handsFreeExplain:
      "हा टॅब उघडा असताना KYR 'Hey Kural' ऐकतो. Chrome मध्ये, हा वाक्प्रचार ओळखण्यासाठी ब्राउझर हा ऑडिओ Google च्या स्पीच सेवेकडे पाठवू शकतो. KYR ऑडिओ साठवत नाही.",
    handsFreeUnavailable: "या ब्राउझरमध्ये उपलब्ध नाही",
    settingsSectionPrivacy: "डिव्हाइस प्राधान्ये",
    settingsPrivacyNote:
      "या पसंती फक्त या डिव्हाइसवर जतन केल्या जातात. चॅट, ऑडिओ आणि केस क्रमांक कधीही जतन केले जात नाहीत.",
    resetSettings: "सेटिंग्ज रीसेट करा",
    resetConfirm: "सर्व पसंती डीफॉल्टवर रीसेट करायच्या का?",
    tapAnywhereToStart: "हँड्स-फ्री सुरू करण्यासाठी कुठेही टॅप करा",
    close: "बंद करा",
    topics: {
      consumer: "ग्राहक हक्क",
      labour: "कामगार आणि वेतन",
      women_family: "महिला आणि कुटुंब",
      police_fir: "पोलीस आणि FIR",
      property: "मालमत्ता आणि जमीन",
      records: "माझी नोंद तपासा",
      general: "सामान्य प्रश्न",
    },
  },
  "ta-IN": {
    newChat: "புதிய உரையாடல்",
    caseStatus: "வழக்கு நிலை",
    checkMyRecords: "என் பதிவுகளைச் சரிபார்க்கவும்",
    help: "உதவி",
    recent: "சமீபத்தியவை",
    recentEmpty: "இந்த அமர்வின் உரையாடல்கள் இங்கே தோன்றும்.",
    clearData: "என் தரவை அழி",
    clearConfirm: "இந்த அமர்வை அழிக்கவா?",
    clear: "அழி",
    cancel: "ரத்து",
    privacyAbout: "தனியுரிமை மற்றும் விவரம்",
    selectTopicPrompt: "உங்கள் கேள்விகளுக்கு ஒரு தலைப்பைத் தேர்ந்தெடுக்கவும்",
    inputPlaceholder: "தட்டச்சு செய்யவும் அல்லது பேச மைக்கை அழுத்தவும்",
    orTypeQuestion: "அல்லது உங்கள் கேள்வியை தட்டச்சு செய்யவும்...",
    disclaimerPrefix: "KYR தகவல் மட்டுமே தருகிறது, சட்ட ஆலோசனை அல்ல. இலவச சட்ட உதவி:",
    freeLegalAid: "NALSA 15100",
    heroTitle: "உங்கள் பிரச்சினையைப் பேசுங்கள்",
    heroSubtitle: "KYR உங்கள் சட்ட உரிமைகள் பற்றி எளிய முறையில் விளக்குகிறது",
    readyLabel: "தயார்",
    tapToSpeak: "பேசத் தொடங்குங்கள்",
    featureVoice: "குரல் பதில்",
    featureFast: "விரைவான பதில்",
    featureReliable: "நம்பகமான தகவல்",
    sayWakePhrase: "தொடங்க 'Hey Kural' என்று சொல்லுங்கள்",
    heardWakePhrase: "'Hey Kural' கேட்டது",
    didNotHearWake: "எதுவும் கேட்கவில்லை. மீண்டும் முயற்சிக்க Hey Kural என்று சொல்லுங்கள்.",
    handsFreeTooltip: "Hey Kural உடன் ஹேண்ட்ஸ்-ஃப்ரீ முறை",
    handsFreeConsentBody:
      "ஹேண்ட்ஸ்-ஃப்ரீ முறை 'Hey Kural' என்பதைக் கேட்கிறது. Chrome-இல், இந்தச் சொற்றொடரைக் கண்டறிய உலாவி இந்த ஒலியை Google-இன் பேச்சு சேவைக்கு அனுப்பலாம். KYR எந்த ஒலியையும் சேமிப்பதில்லை. இதை எப்போது வேண்டுமானாலும் அணைக்கலாம்.",
    settings: "அமைப்புகள்",
    settingsSectionVoice: "குரல்",
    spokenReplies: "குரல் பதில்கள்",
    voiceLabel: "குரல்",
    voiceFemale: "பெண்",
    voiceMale: "ஆண்",
    playSample: "மாதிரியைக் கேளுங்கள்",
    playingSample: "ஒலிக்கிறது...",
    settingsSectionHandsFree: "ஹேண்ட்ஸ்-ஃப்ரீ",
    listenForWake: "'Hey Kural' என்பதைக் கேளுங்கள்",
    handsFreeExplain:
      "இந்தத் தாவல் திறந்திருக்கும்போது KYR 'Hey Kural' என்பதைக் கேட்கிறது. Chrome-இல், இந்தச் சொற்றொடரைக் கண்டறிய உலாவி Google-இன் பேச்சு சேவைக்கு ஒலியை அனுப்பலாம். KYR ஒலியைச் சேமிப்பதில்லை.",
    handsFreeUnavailable: "இந்த உலாவியில் கிடைக்காது",
    settingsSectionPrivacy: "சாதன விருப்பங்கள்",
    settingsPrivacyNote:
      "இந்த விருப்பங்கள் இந்தச் சாதனத்தில் மட்டுமே சேமிக்கப்படும். உரையாடல்கள், ஒலி மற்றும் வழக்கு எண்கள் ஒருபோதும் சேமிக்கப்படாது.",
    resetSettings: "அமைப்புகளை மீட்டமை",
    resetConfirm: "அனைத்து விருப்பங்களையும் இயல்புநிலைக்கு மீட்டமைக்கவா?",
    tapAnywhereToStart: "ஹேண்ட்ஸ்-ஃப்ரீ தொடங்க எங்கும் தட்டவும்",
    close: "மூடு",
    topics: {
      consumer: "நுகர்வோர் உரிமைகள்",
      labour: "தொழிலாளர் மற்றும் ஊதியம்",
      women_family: "பெண்கள் மற்றும் குடும்பம்",
      police_fir: "காவல்துறை மற்றும் FIR",
      property: "சொத்து மற்றும் நிலம்",
      records: "என் பதிவுகளைச் சரிபார்க்கவும்",
      general: "பொதுவான கேள்விகள்",
    },
  },
  "bn-IN": {
    newChat: "নতুন চ্যাট",
    caseStatus: "মামলার অবস্থা",
    checkMyRecords: "আমার রেকর্ড যাচাই করুন",
    help: "সাহায্য",
    recent: "সাম্প্রতিক",
    recentEmpty: "এই সেশনের চ্যাটগুলো এখানে দেখাবে।",
    clearData: "আমার ডেটা মুছুন",
    clearConfirm: "এই সেশনটি মুছবেন?",
    clear: "মুছুন",
    cancel: "বাতিল",
    privacyAbout: "গোপনীয়তা ও তথ্য",
    selectTopicPrompt: "আপনার প্রশ্নের জন্য একটি বিষয় বেছে নিন",
    inputPlaceholder: "লিখুন বা কথা বলতে মাইক চাপুন",
    orTypeQuestion: "অথবা আপনার প্রশ্ন এখানে লিখুন...",
    disclaimerPrefix: "KYR শুধুমাত্র তথ্য দেয়, আইনি পরামর্শ নয়। বিনামূল্যে আইনি সহায়তা:",
    freeLegalAid: "NALSA 15100",
    heroTitle: "আপনার সমস্যা বলুন",
    heroSubtitle: "KYR আপনার আইনি অধিকার সহজ ভাষায় বুঝিয়ে দেয়",
    readyLabel: "প্রস্তুত",
    tapToSpeak: "কথা বলতে ট্যাপ করুন",
    featureVoice: "ভয়েস উত্তর",
    featureFast: "দ্রুত উত্তর",
    featureReliable: "নির্ভরযোগ্য তথ্য",
    sayWakePhrase: "শুরু করতে 'Hey Kural' বলুন",
    heardWakePhrase: "'Hey Kural' শোনা গেছে",
    didNotHearWake: "কিছু শোনা যায়নি। আবার চেষ্টা করতে Hey Kural বলুন।",
    handsFreeTooltip: "Hey Kural ওয়েক ফ্রেজ সহ হ্যান্ডস-ফ্রি মোড",
    handsFreeConsentBody:
      "হ্যান্ডস-ফ্রি মোড 'Hey Kural' শোনে। Chrome-এ, বাক্যাংশটি শনাক্ত করতে ব্রাউজার এই অডিও Google-এর স্পিচ সার্ভিসে পাঠাতে পারে। KYR কোনো অডিও সংরক্ষণ করে না। আপনি যেকোনো সময় এটি বন্ধ করতে পারেন।",
    settings: "সেটিংস",
    settingsSectionVoice: "ভয়েস",
    spokenReplies: "ভয়েস উত্তর",
    voiceLabel: "ভয়েস",
    voiceFemale: "নারী",
    voiceMale: "পুরুষ",
    playSample: "নমুনা শুনুন",
    playingSample: "চলছে...",
    settingsSectionHandsFree: "হ্যান্ডস-ফ্রি",
    listenForWake: "'Hey Kural' শুনুন",
    handsFreeExplain:
      "এই ট্যাব খোলা থাকা অবস্থায় KYR 'Hey Kural' শোনে। Chrome-এ, বাক্যাংশটি শনাক্ত করতে ব্রাউজার এই অডিও Google-এর স্পিচ সার্ভিসে পাঠাতে পারে। KYR অডিও সংরক্ষণ করে না।",
    handsFreeUnavailable: "এই ব্রাউজারে উপলব্ধ নয়",
    settingsSectionPrivacy: "ডিভাইস পছন্দসমূহ",
    settingsPrivacyNote:
      "এই পছন্দগুলো শুধুমাত্র এই ডিভাইসে সংরক্ষণ করা হয়। চ্যাট, অডিও বা কেস নম্বর কখনো সংরক্ষণ করা হয় না।",
    resetSettings: "সেটিংস রিসেট করুন",
    resetConfirm: "সব পছন্দ ডিফল্টে রিসেট করবেন?",
    tapAnywhereToStart: "হ্যান্ডস-ফ্রি শুরু করতে যেকোনো জায়গায় ট্যাপ করুন",
    close: "বন্ধ করুন",
    topics: {
      consumer: "ভোক্তা অধিকার",
      labour: "শ্রম ও মজুরি",
      women_family: "নারী ও পরিবার",
      police_fir: "পুলিশ ও FIR",
      property: "সম্পত্তি ও জমি",
      records: "আমার রেকর্ড যাচাই করুন",
      general: "সাধারণ প্রশ্ন",
    },
  },
};
