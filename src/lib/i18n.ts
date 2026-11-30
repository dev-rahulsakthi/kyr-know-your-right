import { LanguageCode, TopicId } from "./types";

export interface UiStrings {
  newChat: string;
  caseStatus: string;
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
  topics: Record<TopicId, string>;
}

export const UI_STRINGS: Record<LanguageCode, UiStrings> = {
  "en-IN": {
    newChat: "New chat",
    caseStatus: "Case status",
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
    topics: {
      consumer: "Consumer rights",
      labour: "Labour and wages",
      women_family: "Women and family",
      police_fir: "Police and FIR",
      property: "Property and land",
      general: "General questions",
    },
  },
  "hi-IN": {
    newChat: "नई चैट",
    caseStatus: "केस स्थिति",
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
    topics: {
      consumer: "उपभोक्ता अधिकार",
      labour: "श्रम और वेतन",
      women_family: "महिला और परिवार",
      police_fir: "पुलिस और FIR",
      property: "संपत्ति और ज़मीन",
      general: "सामान्य प्रश्न",
    },
  },
  "mr-IN": {
    newChat: "नवीन चॅट",
    caseStatus: "खटल्याची स्थिती",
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
    topics: {
      consumer: "ग्राहक हक्क",
      labour: "कामगार आणि वेतन",
      women_family: "महिला आणि कुटुंब",
      police_fir: "पोलीस आणि FIR",
      property: "मालमत्ता आणि जमीन",
      general: "सामान्य प्रश्न",
    },
  },
  "ta-IN": {
    newChat: "புதிய உரையாடல்",
    caseStatus: "வழக்கு நிலை",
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
    topics: {
      consumer: "நுகர்வோர் உரிமைகள்",
      labour: "தொழிலாளர் மற்றும் ஊதியம்",
      women_family: "பெண்கள் மற்றும் குடும்பம்",
      police_fir: "காவல்துறை மற்றும் FIR",
      property: "சொத்து மற்றும் நிலம்",
      general: "பொதுவான கேள்விகள்",
    },
  },
  "bn-IN": {
    newChat: "নতুন চ্যাট",
    caseStatus: "মামলার অবস্থা",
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
    topics: {
      consumer: "ভোক্তা অধিকার",
      labour: "শ্রম ও মজুরি",
      women_family: "নারী ও পরিবার",
      police_fir: "পুলিশ ও FIR",
      property: "সম্পত্তি ও জমি",
      general: "সাধারণ প্রশ্ন",
    },
  },
};
