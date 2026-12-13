import type { CyberFlowCause } from "@/features/cyber/flow";
import type { LanguageCode } from "@/lib/types";

export type CyberResponseAction =
  | "retry"
  | "type"
  | "continue"
  | "call_1930"
  | "hear"
  | "resume"
  | "basics";

export interface CyberResponseEntry {
  spoken: string;
  text: string;
  actions: CyberResponseAction[];
}

type LangMap = Record<LanguageCode, CyberResponseEntry>;

export const CYBER_RESPONSE_TABLE: Record<CyberFlowCause, LangMap> = {
  mic_denied: {
    "en-IN": {
      spoken: "Microphone access is off. You can type your details instead.",
      text: "Microphone permission was denied. Allow mic access in your browser or type instead.",
      actions: ["type", "retry"],
    },
    "hi-IN": {
      spoken: "माइक्रोफ़ोन की अनुमति बंद है। आप नीचे टाइप कर सकते हैं।",
      text: "माइक्रोफ़ोन की अनुमति नहीं मिली। अनुमति दें या टाइप करें।",
      actions: ["type", "retry"],
    },
    "mr-IN": {
      spoken: "मायक्रोफोन परवानगी बंद आहे. तुम्ही खाली टाइप करू शकता.",
      text: "मायक्रोफोन परवानगी नाकारली आहे. परवानगी द्या किंवा टाइप करा.",
      actions: ["type", "retry"],
    },
    "ta-IN": {
      spoken: "மைக்ரோஃபோன் அனுமதி இல்லை. நீங்கள் கீழே டைப் செய்யலாம்.",
      text: "மைக்ரோஃபோன் அனுமதி மறுக்கப்பட்டது. அனுமதி அளிக்கவும் அல்லது டைப் செய்யவும்.",
      actions: ["type", "retry"],
    },
    "bn-IN": {
      spoken: "মাইক্রোফোনের অনুমতি বন্ধ আছে। আপনি নিচে টাইপ করতে পারেন।",
      text: "মাইক্রোফোনের অনুমতি পাওয়া যায়নি। অনুমতি দিন অথবা টাইপ করুন।",
      actions: ["type", "retry"],
    },
  },
  mic_not_found: {
    "en-IN": {
      spoken: "No microphone was found. Please type what happened.",
      text: "No microphone found on this device. You can type your details below.",
      actions: ["type"],
    },
    "hi-IN": {
      spoken: "कोई माइक्रोफ़ोन नहीं मिला। कृपया टाइप करें।",
      text: "इस डिवाइस पर माइक्रोफ़ोन नहीं मिला। कृपया नीचे टाइप करें।",
      actions: ["type"],
    },
    "mr-IN": {
      spoken: "मायक्रोफोन सापडला नाही. कृपया टाइप करा.",
      text: "या डिव्हाइसवर मायक्रोफोन सापडला नाही. कृपया खाली टाइप करा.",
      actions: ["type"],
    },
    "ta-IN": {
      spoken: "மைக்ரோஃபோன் இல்லை. தயவுசெய்து டைப் செய்யவும்.",
      text: "இந்த சாதனத்தில் மைக்ரோஃபோன் இல்லை. கீழே டைப் செய்யவும்.",
      actions: ["type"],
    },
    "bn-IN": {
      spoken: "কোনো মাইক্রোফোন পাওয়া যায়নি। অনুগ্রহ করে টাইপ করুন।",
      text: "এই ডিভাইসে মাইক্রোফোন পাওয়া যায়নি। নিচে টাইপ করুন।",
      actions: ["type"],
    },
  },
  mic_busy: {
    "en-IN": {
      spoken: "Your microphone is busy in another app. Close it and try again, or type instead.",
      text: "Microphone is busy in another app. Try again or type instead.",
      actions: ["retry", "type"],
    },
    "hi-IN": {
      spoken: "माइक्रोफ़ोन किसी दूसरे ऐप में व्यस्त है। फिर कोशिश करें या टाइप करें।",
      text: "माइक्रोफ़ोन दूसरे ऐप में उपयोग हो रहा है। पुनः प्रयास करें या टाइप करें।",
      actions: ["retry", "type"],
    },
    "mr-IN": {
      spoken: "मायक्रोफोन दुसऱ्या अ‍ॅपमध्ये व्यस्त आहे. पुन्हा प्रयत्न करा किंवा टाइप करा.",
      text: "मायक्रोफोन दुसऱ्या अ‍ॅपमध्ये सुरू आहे. पुन्हा प्रयत्न करा किंवा टाइप करा.",
      actions: ["retry", "type"],
    },
    "ta-IN": {
      spoken: "மைக்ரோஃபோன் வேறு செயலியில் உள்ளது. மீண்டும் முயற்சிக்கவும் அல்லது டைப் செய்யவும்.",
      text: "மைக்ரோஃபோன் வேறு செயலியில் பயன்பாட்டில் உள்ளது. மீண்டும் முயற்சிக்கவும் அல்லது டைப் செய்யவும்.",
      actions: ["retry", "type"],
    },
    "bn-IN": {
      spoken: "মাইক্রোফোন অন্য অ্যাপে ব্যস্ত আছে। আবার চেষ্টা করুন বা টাইপ করুন।",
      text: "মাইক্রোফোন অন্য অ্যাপে ব্যবহৃত হচ্ছে। আবার চেষ্টা করুন বা টাইপ করুন।",
      actions: ["retry", "type"],
    },
  },
  recording_failed: {
    "en-IN": {
      spoken: "Recording stopped unexpectedly. Tap Try again or type instead.",
      text: "Could not record audio. Tap Try again or type your details.",
      actions: ["retry", "type"],
    },
    "hi-IN": {
      spoken: "रिकॉर्डिंग रुक गई। फिर कोशिश करें या टाइप करें।",
      text: "ऑडियो रिकॉर्ड नहीं हो सका। पुनः प्रयास करें या टाइप करें।",
      actions: ["retry", "type"],
    },
    "mr-IN": {
      spoken: "रेकॉर्डिंग थांबले. पुन्हा प्रयत्न करा किंवा टाइप करा.",
      text: "ऑडिओ रेकॉर्ड होऊ शकला नाही. पुन्हा प्रयत्न करा किंवा टाइप करा.",
      actions: ["retry", "type"],
    },
    "ta-IN": {
      spoken: "பதிவு நின்றுவிட்டது. மீண்டும் முயற்சிக்கவும் அல்லது டைப் செய்யவும்.",
      text: "ஒலி பதிவு செய்ய முடியவில்லை. மீண்டும் முயற்சிக்கவும் அல்லது டைப் செய்யவும்.",
      actions: ["retry", "type"],
    },
    "bn-IN": {
      spoken: "রেকর্ডিং থেমে গেছে। আবার চেষ্টা করুন বা টাইপ করুন।",
      text: "অডিও রেকর্ড করা যায়নি। আবার চেষ্টা করুন বা টাইপ করুন।",
      actions: ["retry", "type"],
    },
  },
  silence: {
    "en-IN": {
      spoken: "I did not hear anything. Tap Try again or type instead.",
      text: "Nothing was heard. Tap Try again to speak or Type instead.",
      actions: ["retry", "type"],
    },
    "hi-IN": {
      spoken: "कुछ सुनाई नहीं दिया। फिर कोशिश करें या टाइप करें।",
      text: "कुछ सुनाई नहीं दिया। बोलने के लिए पुनः प्रयास करें या टाइप करें।",
      actions: ["retry", "type"],
    },
    "mr-IN": {
      spoken: "काहीही ऐकू आले नाही. पुन्हा प्रयत्न करा किंवा टाइप करा.",
      text: "काहीही ऐकू आले नाही. पुन्हा प्रयत्न करा किंवा टाइप करा.",
      actions: ["retry", "type"],
    },
    "ta-IN": {
      spoken: "ஒன்றும் கேட்கவில்லை. மீண்டும் முயற்சிக்கவும் அல்லது டைப் செய்யவும்.",
      text: "ஒன்றும் கேட்கவில்லை. மீண்டும் முயற்சிக்கவும் அல்லது டைப் செய்யவும்.",
      actions: ["retry", "type"],
    },
    "bn-IN": {
      spoken: "কিছু শোনা যায়নি। আবার চেষ্টা করুন বা টাইপ করুন।",
      text: "কিছু শোনা যায়নি। আবার চেষ্টা করুন অথবা টাইপ করুন।",
      actions: ["retry", "type"],
    },
  },
  too_quiet: {
    "en-IN": {
      spoken: "Your voice was very quiet. Please speak closer to the mic or type instead.",
      text: "Audio was too quiet. Speak closer to the mic or type instead.",
      actions: ["retry", "type"],
    },
    "hi-IN": {
      spoken: "आवाज़ बहुत धीमी थी। माइक के पास बोलें या टाइप करें।",
      text: "आवाज़ बहुत कम थी। माइक के पास बोलें या टाइप करें।",
      actions: ["retry", "type"],
    },
    "mr-IN": {
      spoken: "आवाज खूप हळू होता. माइकजवळ बोला किंवा टाइप करा.",
      text: "आवाज खूप कमी होता. माइकजवळ बोला किंवा टाइप करा.",
      actions: ["retry", "type"],
    },
    "ta-IN": {
      spoken: "குரல் மிகவும் மெதுவாக இருந்தது. மைக் அருகில் பேசவும் அல்லது டைப் செய்யவும்.",
      text: "குரல் மிகவும் குறைவாக இருந்தது. மைக் அருகில் பேசவும் அல்லது டைப் செய்யவும்.",
      actions: ["retry", "type"],
    },
    "bn-IN": {
      spoken: "কণ্ঠস্বর খুব আস্তে ছিল। মাইকের কাছে বলুন বা টাইপ করুন।",
      text: "আওয়াজ খুব কম ছিল। মাইকের কাছে বলুন অথবা টাইপ করুন।",
      actions: ["retry", "type"],
    },
  },
  low_confidence: {
    "en-IN": {
      spoken: "It was noisy or unclear. Please repeat or type instead.",
      text: "Background noise made it unclear. Please try again or type instead.",
      actions: ["retry", "type"],
    },
    "hi-IN": {
      spoken: "शोर के कारण साफ सुनाई नहीं दिया। कृपया फिर से बोलें या टाइप करें।",
      text: "शोर के कारण स्पष्ट नहीं था। कृपया पुनः बोलें या टाइप करें।",
      actions: ["retry", "type"],
    },
    "mr-IN": {
      spoken: "गोंगाटामुळे स्पष्ट ऐकू आले नाही. पुन्हा सांगा किंवा टाइप करा.",
      text: "आवाज स्पष्ट नव्हता. पुन्हा प्रयत्न करा किंवा टाइप करा.",
      actions: ["retry", "type"],
    },
    "ta-IN": {
      spoken: "சத்தத்தால் தெளிவாகக் கேட்கவில்லை. மீண்டும் சொல்லவும் அல்லது டைப் செய்யவும்.",
      text: "பின்னணி சத்தத்தால் தெளிவாக இல்லை. மீண்டும் முயற்சிக்கவும் அல்லது டைப் செய்யவும்.",
      actions: ["retry", "type"],
    },
    "bn-IN": {
      spoken: "শব্দের কারণে পরিষ্কার শোনা যায়নি। আবার বলুন বা টাইপ করুন।",
      text: "পরিষ্কার বোঝা যায়নি। আবার চেষ্টা করুন বা টাইপ করুন।",
      actions: ["retry", "type"],
    },
  },
  story_too_long: {
    "en-IN": {
      spoken: "Your story reached the length limit. Check what was captured and continue.",
      text: "Story reached the 4,000-character limit. You can review and edit it now.",
      actions: ["continue", "type"],
    },
    "hi-IN": {
      spoken: "कहानी की सीमा पूरी हो गई है। कृपया विवरण जांचें और आगे बढ़ें।",
      text: "विवरण 4,000 अक्षरों की सीमा तक पहुंच गया। आप इसे जांच कर आगे बढ़ सकते हैं।",
      actions: ["continue", "type"],
    },
    "mr-IN": {
      spoken: "मजकूर मर्यादा पूर्ण झाली. तपशील तपासा आणि पुढे जा.",
      text: "मजकूर 4,000 अक्षरांच्या मर्यादेपर्यंत पोहोचला आहे. तुम्ही आता तपासू शकता.",
      actions: ["continue", "type"],
    },
    "ta-IN": {
      spoken: "விவரம் வரம்பை எட்டிவிட்டது. விவரங்களைச் சரிபார்த்துத் தொடரவும்.",
      text: "விவரம் 4,000 எழுத்து வரம்பை எட்டியது. இப்போது சரிபார்த்துத் தொடரலாம்.",
      actions: ["continue", "type"],
    },
    "bn-IN": {
      spoken: "বিবরণের সীমা পূর্ণ হয়েছে। অনুগ্রহ করে তথ্য যাচাই করে এগিয়ে যান।",
      text: "বিবরণ 4,000 অক্ষরের সীমায় পৌঁছেছে। এখন যাচাই করে এগিয়ে যান।",
      actions: ["continue", "type"],
    },
  },
  stt_failed: {
    "en-IN": {
      spoken: "I could not hear you clearly. You can type instead.",
      text: "I could not hear you clearly. You can type instead — your progress is safe.",
      actions: ["type", "retry"],
    },
    "hi-IN": {
      spoken: "मैं आपकी बात साफ नहीं सुन पाया। आप टाइप कर सकते हैं।",
      text: "आवाज़ पहचान में समस्या आई। आप टाइप कर सकते हैं — आपका डेटा सुरक्षित है।",
      actions: ["type", "retry"],
    },
    "mr-IN": {
      spoken: "मला स्पष्ट ऐकू आले नाही. तुम्ही टाइप करू शकता.",
      text: "आवाज ओळखता आला नाही. तुम्ही टाइप करू शकता — तुमची माहिती सुरक्षित आहे.",
      actions: ["type", "retry"],
    },
    "ta-IN": {
      spoken: "தெளிவாகக் கேட்க முடியவில்லை. நீங்கள் டைப் செய்யலாம்.",
      text: "குரல் அடையாளம் தோல்வியடைந்தது. நீங்கள் டைப் செய்யலாம் — உங்கள் விவரங்கள் பாதுகாப்பாக உள்ளன.",
      actions: ["type", "retry"],
    },
    "bn-IN": {
      spoken: "আমি আপনার কথা পরিষ্কার শুনতে পাইনি। আপনি টাইপ করতে পারেন।",
      text: "ভয়েস শনাক্ত করা যায়নি। আপনি টাইপ করতে পারেন — আপনার তথ্য নিরাপদ আছে।",
      actions: ["type", "retry"],
    },
  },
  tts_blocked: {
    "en-IN": {
      spoken: "",
      text: "Audio playback was blocked by the browser. Read on screen or tap Hear.",
      actions: ["hear", "continue"],
    },
    "hi-IN": {
      spoken: "",
      text: "ब्राउज़र ने आवाज़ रोक दी। स्क्रीन पर पढ़ें या सुनने के लिए टैप करें।",
      actions: ["hear", "continue"],
    },
    "mr-IN": {
      spoken: "",
      text: "ब्राउझरने आवाज थांबवली. स्क्रीनवर वाचा किंवा ऐकण्यासाठी टॅप करा.",
      actions: ["hear", "continue"],
    },
    "ta-IN": {
      spoken: "",
      text: "உலாவி ஒலியைத் தடுத்தது. திரையில் படிக்கவும் அல்லது கேட்கத் தட்டவும்.",
      actions: ["hear", "continue"],
    },
    "bn-IN": {
      spoken: "",
      text: "ব্রাউজার অডিও আটকে দিয়েছে। স্ক্রিনে পড়ুন অথবা শুনতে ট্যাপ করুন।",
      actions: ["hear", "continue"],
    },
  },
  ai_failed: {
    "en-IN": {
      spoken: "AI analysis could not finish. You can try again or continue with the basics.",
      text: "AI analysis failed or timed out. Your story is safe — try again or continue with the basics.",
      actions: ["retry", "basics"],
    },
    "hi-IN": {
      spoken: "एआई विश्लेषण पूरा नहीं हो सका। आप फिर कोशिश करें या बेसिक विवरण के साथ आगे बढ़ें।",
      text: "एआई विश्लेषण विफल रहा। आपकी कहानी सुरक्षित है — पुनः प्रयास करें या बेसिक विवरण के साथ आगे बढ़ें।",
      actions: ["retry", "basics"],
    },
    "mr-IN": {
      spoken: "एआय विश्लेषण पूर्ण झाले नाही. पुन्हा प्रयत्न करा किंवा मूलभूत तपशीलासह पुढे जा.",
      text: "एआय विश्लेषण अयशस्वी झाले. तुमची माहिती सुरक्षित आहे — पुन्हा प्रयत्न करा किंवा पुढे जा.",
      actions: ["retry", "basics"],
    },
    "ta-IN": {
      spoken: "ஏஐ பகுப்பாய்வு முடியவில்லை. மீண்டும் முயற்சிக்கவும் அல்லது அடிப்படை விவரங்களுடன் தொடரவும்.",
      text: "ஏஐ பகுப்பாய்வு தோல்வியடைந்தது. உங்கள் விவரங்கள் பாதுகாப்பாக உள்ளன — மீண்டும் முயற்சிக்கவும் அல்லது தொடரவும்.",
      actions: ["retry", "basics"],
    },
    "bn-IN": {
      spoken: "এআই বিশ্লেষণ শেষ হয়নি। আবার চেষ্টা করুন বা প্রাথমিক তথ্য নিয়ে এগিয়ে যান।",
      text: "এআই বিশ্লেষণ ব্যর্থ হয়েছে। আপনার বিবরণ নিরাপদ — আবার চেষ্টা করুন বা এগিয়ে যান।",
      actions: ["retry", "basics"],
    },
  },
  offline: {
    "en-IN": {
      spoken: "The connection dropped. Your answers are safe on this screen. I will try again when you are back online.",
      text: "You are offline. Your answers are safe on this screen. Retrying automatically when back online.",
      actions: ["retry", "basics"],
    },
    "hi-IN": {
      spoken: "इंटरनेट कनेक्शन टूट गया है। आपके जवाब सुरक्षित हैं। ऑनलाइन आते ही मैं फिर कोशिश करूंगा।",
      text: "कनेक्शन टूट गया। आपके जवाब सुरक्षित हैं। ऑनलाइन आने पर स्वतः पुनः प्रयास होगा।",
      actions: ["retry", "basics"],
    },
    "mr-IN": {
      spoken: "कनेक्शन तुटले आहे. तुमची उत्तरे सुरक्षित आहेत. ऑनलाइन आल्यावर पुन्हा प्रयत्न करू.",
      text: "इंटरनेट बंद आहे. तुमची उत्तरे सुरक्षित आहेत. ऑनलाइन आल्यावर पुन्हा प्रयत्न होईल.",
      actions: ["retry", "basics"],
    },
    "ta-IN": {
      spoken: "இணைய இணைப்பு துண்டிக்கப்பட்டது. உங்கள் பதில்கள் பாதுகாப்பாக உள்ளன. இணைப்பு வந்ததும் மீண்டும் முயற்சிப்பேன்.",
      text: "இணையம் இல்லை. உங்கள் பதில்கள் பாதுகாப்பாக உள்ளன. ஆன்லைனுக்கு வந்ததும் தானாக முயற்சிக்கும்.",
      actions: ["retry", "basics"],
    },
    "bn-IN": {
      spoken: "সংযোগ বিচ্ছিন্ন হয়েছে। আপনার উত্তরগুলো নিরাপদ আছে। অনলাইনে ফিরলে আমি আবার চেষ্টা করব।",
      text: "ইন্টারনেট সংযোগ নেই। আপনার উত্তর নিরাপদ। অনলাইন হলে স্বয়ংক্রিয়ভাবে আবার চেষ্টা করা হবে।",
      actions: ["retry", "basics"],
    },
  },
  back_online: {
    "en-IN": {
      spoken: "You're back online. Shall I continue?",
      text: "You're back online. Tap Continue to resume.",
      actions: ["continue", "retry"],
    },
    "hi-IN": {
      spoken: "आप वापस ऑनलाइन हैं। क्या मैं आगे बढ़ूँ?",
      text: "आप वापस ऑनलाइन हैं। आगे बढ़ने के लिए जारी रखें दबाएं।",
      actions: ["continue", "retry"],
    },
    "mr-IN": {
      spoken: "तुम्ही पुन्हा ऑनलाइन आहात. पुढे जायचे का?",
      text: "तुम्ही पुन्हा ऑनलाइन आहात. पुढे जाण्यासाठी टॅप करा.",
      actions: ["continue", "retry"],
    },
    "ta-IN": {
      spoken: "மீண்டும் ஆன்லைனுக்கு வந்துவிட்டீர்கள். தொடரலாமா?",
      text: "மீண்டும் ஆன்லைனுக்கு வந்துவிட்டீர்கள். தொடர தட்டவும்.",
      actions: ["continue", "retry"],
    },
    "bn-IN": {
      spoken: "আপনি আবার অনলাইনে ফিরেছেন। আমি কি এগিয়ে যাব?",
      text: "আপনি আবার অনলাইনে আছেন। চালিয়ে যেতে ট্যাপ করুন।",
      actions: ["continue", "retry"],
    },
  },
  rate_limited: {
    "en-IN": {
      spoken: "Many people are using KYR right now. Please wait a moment and try again.",
      text: "Many people are using KYR right now. Please wait a moment and try again.",
      actions: ["retry", "basics"],
    },
    "hi-IN": {
      spoken: "अभी बहुत लोग KYR उपयोग कर रहे हैं। कृपया कुछ सेकंड रुककर फिर कोशिश करें।",
      text: "अभी सेवा व्यस्त है। कृपया कुछ देर प्रतीक्षा करें और पुनः प्रयास करें।",
      actions: ["retry", "basics"],
    },
    "mr-IN": {
      spoken: "सध्या बरेच लोक KYR वापरत आहेत. कृपया थोडे थांबून पुन्हा प्रयत्न करा.",
      text: "सेवा सध्या व्यस्त आहे. कृपया थोड्या वेळाने पुन्हा प्रयत्न करा.",
      actions: ["retry", "basics"],
    },
    "ta-IN": {
      spoken: "தற்போது பலர் KYR ஐப் பயன்படுத்துகிறார்கள். சற்றுப் பொறுத்து மீண்டும் முயற்சிக்கவும்.",
      text: "சேவை தற்போது பிஸியாக உள்ளது. சற்று நேரம் கழித்து மீண்டும் முயற்சிக்கவும்.",
      actions: ["retry", "basics"],
    },
    "bn-IN": {
      spoken: "এই মুহূর্তে অনেকে KYR ব্যবহার করছেন। অনুগ্রহ করে একটু অপেক্ষা করে আবার চেষ্টা করুন।",
      text: "সেবা এখন ব্যস্ত আছে। একটু অপেক্ষা করে আবার চেষ্টা করুন।",
      actions: ["retry", "basics"],
    },
  },
  language_switched: {
    "en-IN": {
      spoken: "Language updated. Keeping your details.",
      text: "Language updated. Your details are preserved.",
      actions: ["continue"],
    },
    "hi-IN": {
      spoken: "भाषा बदल गई है। आपके विवरण सुरक्षित हैं।",
      text: "भाषा अपडेट हो गई। आपके विवरण सुरक्षित रखे गए हैं।",
      actions: ["continue"],
    },
    "mr-IN": {
      spoken: "भाषा बदलली आहे. तुमचा तपशील सुरक्षित आहे.",
      text: "भाषा बदलली. तुमची माहिती सुरक्षित आहे.",
      actions: ["continue"],
    },
    "ta-IN": {
      spoken: "மொழி மாற்றப்பட்டது. உங்கள் விவரங்கள் பாதுகாப்பாக உள்ளன.",
      text: "மொழி மாற்றப்பட்டது. உங்கள் விவரங்கள் தக்கவைக்கப்பட்டுள்ளன.",
      actions: ["continue"],
    },
    "bn-IN": {
      spoken: "ভাষা পরিবর্তন হয়েছে। আপনার তথ্য নিরাপদ আছে।",
      text: "ভাষা আপডেট হয়েছে। আপনার তথ্য সংরক্ষিত আছে।",
      actions: ["continue"],
    },
  },
  otp_spoken: {
    "en-IN": {
      spoken: "Never share an OTP, PIN, password or full card number. I removed it.",
      text: "Never share an OTP, PIN, password, CVV or full card number. KYR removed it.",
      actions: ["continue"],
    },
    "hi-IN": {
      spoken: "अपना ओटीपी, पिन, पासवर्ड या पूरा कार्ड नंबर कभी न बताएं। मैंने इसे हटा दिया है।",
      text: "ओटीपी, पिन, पासवर्ड, सीवीवी या कार्ड नंबर न बताएं। KYR ने इसे हटा दिया।",
      actions: ["continue"],
    },
    "mr-IN": {
      spoken: "ओटीपी, पिन, पासवर्ड किंवा पूर्ण कार्ड नंबर कधीही सांगू नका. मी ते काढले आहे.",
      text: "ओटीपी, पिन, पासवर्ड किंवा कार्ड नंबर सांगू नका. KYR ने ते काढले.",
      actions: ["continue"],
    },
    "ta-IN": {
      spoken: "ஓடிபி, பின், கடவுச்சொல் அல்லது கார்டு எண்ணைப் பகிர வேண்டாம். அதை நீக்கிவிட்டேன்.",
      text: "ஓடிபி, பின், கடவுச்சொல் அல்லது கார்டு எண்ணைப் பகிர வேண்டாம். KYR அதை நீக்கியது.",
      actions: ["continue"],
    },
    "bn-IN": {
      spoken: "কখনো ওটিপি, পিন, পাসওয়ার্ড বা কার্ড নম্বর বলবেন না। আমি এটি মুছে দিয়েছি।",
      text: "ওটিপি, পিন, পাসওয়ার্ড বা কার্ড নম্বর শেয়ার করবেন না। KYR এটি মুছে দিয়েছে।",
      actions: ["continue"],
    },
  },
  safety_paused: {
    "en-IN": {
      spoken: "Please pause. If you feel unsafe, call 112 or 15100 right now.",
      text: "Safety notice shown. Call 112 or 15100 if you need urgent help.",
      actions: ["call_1930", "continue"],
    },
    "hi-IN": {
      spoken: "कृपया रुकें। अगर आप असुरक्षित महसूस कर रहे हैं तो अभी 112 या 15100 पर कॉल करें।",
      text: "सुरक्षा चेतावनी। तुरंत मदद के लिए 112 या 15100 पर कॉल करें।",
      actions: ["call_1930", "continue"],
    },
    "mr-IN": {
      spoken: "कृपया थांबा. असुरक्षित वाटल्यास आत्ता 112 किंवा 15100 वर कॉल करा.",
      text: "सुरक्षा सूचना. तातडीच्या मदतीसाठी 112 किंवा 15100 वर कॉल करा.",
      actions: ["call_1930", "continue"],
    },
    "ta-IN": {
      spoken: "தயவுசெய்து நிறுத்துங்கள். பாதுகாப்பற்றதாக உணர்ந்தால் உடனே 112 அல்லது 15100 ஐ அழையுங்கள்.",
      text: "பாதுகாப்பு அறிவிப்பு. அவசர உதவிக்கு 112 அல்லது 15100 ஐ அழையுங்கள்.",
      actions: ["call_1930", "continue"],
    },
    "bn-IN": {
      spoken: "অনুগ্রহ করে থামুন। অনিরাপদ বোধ করলে এখনই 112 বা 15100 নম্বরে কল করুন।",
      text: "নিরাপত্তা বার্তা। জরুরি সাহায্যের জন্য 112 বা 15100 নম্বরে কল করুন।",
      actions: ["call_1930", "continue"],
    },
  },
  unknown_command: {
    "en-IN": {
      spoken: "Sorry, I did not catch that. You can say next, back, read, or help.",
      text: "Sorry, I did not catch that. You can say: next, back, read, or help.",
      actions: ["retry", "continue"],
    },
    "hi-IN": {
      spoken: "क्षमा करें, मैं समझ नहीं पाया। आप आगे, पीछे, पढ़ें, या मदद बोल सकते हैं।",
      text: "क्षमा करें, समझ नहीं आया। बोलें: आगे, पीछे, पढ़ें, या मदद।",
      actions: ["retry", "continue"],
    },
    "mr-IN": {
      spoken: "माफ करा, समजले नाही. तुम्ही पुढे, मागे, वाचा, किंवा मदत म्हणू शकता.",
      text: "माफ करा, समजले नाही. म्हणा: पुढे, मागे, वाचा, किंवा मदत.",
      actions: ["retry", "continue"],
    },
    "ta-IN": {
      spoken: "மன்னிக்கவும், புரியவில்லை. அடுத்து, பின், படி, அல்லது உதவி என்று சொல்லலாம்.",
      text: "மன்னிக்கவும், புரியவில்லை. சொல்லலாம்: அடுத்து, பின், படி, அல்லது உதவி.",
      actions: ["retry", "continue"],
    },
    "bn-IN": {
      spoken: "দুঃখিত, বুঝতে পারিনি। আপনি পরের ধাপ, আগে, পড়ুন, বা সাহায্য বলতে পারেন।",
      text: "দুঃখিত, বুঝতে পারিনি। বলুন: পরের ধাপ, আগে, পড়ুন, বা সাহায্য।",
      actions: ["retry", "continue"],
    },
  },
  tab_paused: {
    "en-IN": {
      spoken: "Paused. Tap Resume to continue.",
      text: "Paused. Tap Resume to continue.",
      actions: ["resume", "type"],
    },
    "hi-IN": {
      spoken: "रुका हुआ है। जारी रखने के लिए टैप करें।",
      text: "रुका हुआ है। जारी रखने के लिए टैप करें।",
      actions: ["resume", "type"],
    },
    "mr-IN": {
      spoken: "थांबवले आहे. पुढे जाण्यासाठी टॅप करा.",
      text: "थांबवले आहे. पुढे जाण्यासाठी टॅप करा.",
      actions: ["resume", "type"],
    },
    "ta-IN": {
      spoken: "நிறுத்தப்பட்டுள்ளது. தொடர தட்டவும்.",
      text: "நிறுத்தப்பட்டுள்ளது. தொடர தட்டவும்.",
      actions: ["resume", "type"],
    },
    "bn-IN": {
      spoken: "বিরতি দেওয়া হয়েছে। চালিয়ে যেতে ট্যাপ করুন।",
      text: "বিরতি দেওয়া হয়েছে। চালিয়ে যেতে ট্যাপ করুন।",
      actions: ["resume", "type"],
    },
  },
  idle_prompt: {
    "en-IN": {
      spoken: "I'm still listening. Take your time, or say help.",
      text: "I'm still listening. Take your time, or say help.",
      actions: ["type", "call_1930"],
    },
    "hi-IN": {
      spoken: "मैं अभी भी सुन रहा हूँ। आराम से बोलें, या मदद कहें।",
      text: "मैं अभी भी सुन रहा हूँ। आराम से बोलें, या मदद कहें।",
      actions: ["type", "call_1930"],
    },
    "mr-IN": {
      spoken: "मी अजूनही ऐकत आहे. सावकाश बोला, किंवा मदत म्हणा.",
      text: "मी अजूनही ऐकत आहे. सावकाश बोला, किंवा मदत म्हणा.",
      actions: ["type", "call_1930"],
    },
    "ta-IN": {
      spoken: "நான் இன்னும் கேட்டுக்கொண்டிருக்கிறேன். பொறுமையாகப் பேசுங்கள், அல்லது உதவி என்று சொல்லுங்கள்.",
      text: "நான் இன்னும் கேட்டுக்கொண்டிருக்கிறேன். பொறுமையாகப் பேசுங்கள்.",
      actions: ["type", "call_1930"],
    },
    "bn-IN": {
      spoken: "আমি এখনো শুনছি। সময় নিয়ে বলুন, অথবা সাহায্য বলুন।",
      text: "আমি এখনো শুনছি। সময় নিয়ে বলুন, অথবা সাহায্য বলুন।",
      actions: ["type", "call_1930"],
    },
  },
  timeout: {
    "en-IN": {
      spoken: "That took too long. Let's try again or type instead.",
      text: "The request timed out. Your details are safe — try again or type instead.",
      actions: ["retry", "type"],
    },
    "hi-IN": {
      spoken: "इसमें बहुत समय लग गया। फिर कोशिश करें या टाइप करें।",
      text: "समय समाप्त हो गया। आपके विवरण सुरक्षित हैं — पुनः प्रयास करें या टाइप करें।",
      actions: ["retry", "type"],
    },
    "mr-IN": {
      spoken: "याला खूप वेळ लागला. पुन्हा प्रयत्न करा किंवा टाइप करा.",
      text: "वेळ संपली. तुमची माहिती सुरक्षित आहे — पुन्हा प्रयत्न करा किंवा टाइप करा.",
      actions: ["retry", "type"],
    },
    "ta-IN": {
      spoken: "அதிக நேரம் எடுத்தது. மீண்டும் முயற்சிக்கவும் அல்லது டைப் செய்யவும்.",
      text: "நேரம் முடிந்தது. உங்கள் விவரங்கள் பாதுகாப்பாக உள்ளன — மீண்டும் முயற்சிக்கவும்.",
      actions: ["retry", "type"],
    },
    "bn-IN": {
      spoken: "অনেক সময় লেগে গেছে। আবার চেষ্টা করুন বা টাইপ করুন।",
      text: "সময় শেষ হয়েছে। আপনার তথ্য নিরাপদ — আবার চেষ্টা করুন বা টাইপ করুন।",
      actions: ["retry", "type"],
    },
  },
};

export function getCyberResponse(
  cause: CyberFlowCause,
  lang: LanguageCode
): CyberResponseEntry {
  return CYBER_RESPONSE_TABLE[cause]?.[lang] ?? CYBER_RESPONSE_TABLE[cause]["en-IN"];
}
