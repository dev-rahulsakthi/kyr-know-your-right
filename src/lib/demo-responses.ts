import { CaseRecord, LanguageCode } from "./types";

type ScenarioKey = "unpaid_wages" | "consumer_refund" | "fir_process";

const DEMO_SCENARIOS: Record<ScenarioKey, Record<LanguageCode, string>> = {
  unpaid_wages: {
    "mr-IN":
      "[DEMO MODE] वेतन प्रदान कायद्यानुसार (Payment of Wages Act) तुम्हाला तुमचा पगार वेळेत आणि पूर्ण मिळण्याचा हक्क आहे. १,००० पेक्षा कमी कामगार असल्यास महिन्याच्या ७ तारखेपर्यंत पगार मिळाला पाहिजे. तुम्ही कामाचा पुरावा (आयडी कार्ड, हजेरी, बँक स्टेटमेंट किंवा मेसेज) जपून ठेवा. प्रथम मालकाला लेखी मागणी पाठवा, नंतर जिल्हा कामगार आयुक्तांकडे (Labour Department) किंवा समाधान पोर्टलवर तक्रार करू शकता. मोफत कायदेशीर मदतीसाठी NALSA हेल्पलाइन 15100 वर कॉल करा किंवा वकिलाचा सल्ला घ्या.",
    "hi-IN":
      "[DEMO MODE] वेतन भुगतान अधिनियम (Payment of Wages Act) के तहत आपको समय पर पूरा वेतन पाने का अधिकार है। यदि 1,000 से कम कर्मचारी हैं, तो महीने की 7 तारीख तक वेतन मिलना चाहिए। अपने काम के सबूत (आईडी कार्ड, हाजिरी, बैंक स्टेटमेंट या मैसेज) संभाल कर रखें। पहले नियोक्ता को लिखित में कहें, फिर श्रम विभाग (Labour Commissioner) या समाधान पोर्टल पर शिकायत कर सकते हैं। मुफ्त कानूनी सहायता के लिए NALSA हेल्पलाइन 15100 पर कॉल करें या वकील से बात करें।",
    "ta-IN":
      "[DEMO MODE] ஊதியம் வழங்கல் சட்டத்தின் (Payment of Wages Act) கீழ், உங்கள் சம்பளத்தை சரியான நேரத்தில் முழுமையாகப் பெற உங்களுக்கு உரிமை உள்ளது. 1,000-க்கும் குறைவான ஊழியர்கள் இருந்தால் மாதத்தின் 7-ஆம் தேதிக்குள் சம்பளம் வழங்கப்பட வேண்டும். வேலைக்கான ஆதாரங்களை (அடையாள அட்டை, வருகைப் பதிவு, வங்கி அறிக்கை) சேமித்து வையுங்கள். முதலில் முதலாளிக்கு எழுத்துப்பூர்வமாகக் கேளுங்கள்; பின்னர் தொழிலாளர் நலத் துறையில் (Labour Department) புகார் அளிக்கலாம். இலவச சட்ட உதவிக்கு NALSA 15100 எண்ணை அழைக்கவும் அல்லது வழக்கறிஞரை அணுகவும்.",
    "bn-IN":
      "[DEMO MODE] বেতন প্রদান আইন (Payment of Wages Act) অনুযায়ী সময়মতো সম্পূর্ণ বেতন পাওয়ার অধিকার আপনার আছে। কর্মী ১,০০০-এর কম হলে মাসের ৭ তারিখের মধ্যে বেতন দেওয়া উচিত। কাজের প্রমাণ (আইডি কার্ড, হাজিরা, ব্যাংক স্টেটমেন্ট বা মেসেজ) সংরক্ষণ করুন। প্রথমে নিয়োগকর্তাকে লিখিতভাবে জানান, তারপর শ্রম দপ্তর (Labour Department) বা সমাধান পোর্টালে অভিযোগ করতে পারেন। বিনামূল্যে আইনি সহায়তার জন্য NALSA 15100-এ কল করুন বা আইনজীবীর পরামর্শ নিন।",
    "en-IN":
      "[DEMO MODE] Under the Payment of Wages Act, you have the right to receive your full wages on time—by the 7th of the next month if there are fewer than 1,000 workers. Keep proof of work such as your ID card, attendance records, bank statements, or messages. You can first send a written request to your employer and then approach the District Labour Commissioner or the Samadhan portal. For free legal aid, call NALSA helpline 15100 or consult a lawyer.",
  },
  consumer_refund: {
    "mr-IN":
      "[DEMO MODE] ग्राहक संरक्षण कायदा २०१९ (Consumer Protection Act 2019) अंतर्गत खराब वस्तू किंवा सदोष सेवेसाठी तुम्हाला बदली, दुरुस्ती किंवा पैसे परत (रिफंड) मागण्याचा हक्क आहे. खरेदीचे बिल, वॉरंटी कार्ड आणि विक्रेत्याशी झालेले संभाषण जपून ठेवा. प्रथम विक्रेत्याला लेखी तक्रार द्या, त्यानंतर राष्ट्रीय ग्राहक हेल्पलाइन 1915 वर कॉल करा किंवा edaakhil.nic.in वर तक्रार नोंदवू शकता. मोफत कायदेशीर मदतीसाठी NALSA 15100 वर संपर्क साधा किंवा वकिलाचा सल्ला घ्या.",
    "hi-IN":
      "[DEMO MODE] उपभोक्ता संरक्षण अधिनियम 2019 के तहत खराब सामान या सेवा के लिए आपको रिफंड, मरम्मत या बदलाव मांगने का अधिकार है। खरीदारी का बिल, वारंटी कार्ड और विक्रेता से हुई बातचीत संभाल कर रखें। पहले विक्रेता को लिखित शिकायत दें, फिर राष्ट्रीय उपभोक्ता हेल्पलाइन 1915 पर कॉल करें या edaakhil.nic.in पर शिकायत दर्ज करें। मुफ्त कानूनी सहायता के लिए NALSA 15100 पर कॉल करें या वकील से सलाह लें।",
    "ta-IN":
      "[DEMO MODE] நுகர்வோர் பாதுகாப்புச் சட்டம் 2019-ன் கீழ், பழுதான பொருள் அல்லது குறைபாடுள்ள சேவைக்குப் பணத்தைத் திரும்பப் பெற (refund) அல்லது மாற்றிக்கொள்ள உங்களுக்கு உரிமை உள்ளது. ரசீது, வாரண்டி அட்டை மற்றும் விற்பனையாளருடனான தகவல்களை வைத்திருங்கள். முதலில் விற்பனையாளரிடம் எழுத்துப்பூர்வமாகப் புகார் அளிக்கவும்; பின்னர் தேசிய நுகர்வோர் உதவி எண் 1915-ஐ அழைக்கலாம் அல்லது edaakhil.nic.in-ல் புகார் செய்யலாம். இலவச சட்ட உதவிக்கு NALSA 15100-ஐ அழைக்கவும்.",
    "bn-IN":
      "[DEMO MODE] ভোক্তা সুরক্ষা আইন ২০১৯ অনুযায়ী ত্রুটিপূর্ণ পণ্য বা সেবার জন্য আপনি রিফান্ড, মেরামত বা বদলি দাবি করতে পারেন। কেনার বিল, ওয়ারেন্টি কার্ড এবং বিক্রেতার সাথে কথোপকথন সংরক্ষণ করুন। প্রথমে বিক্রেতাকে লিখিত অভিযোগ দিন, এরপর জাতীয় ভোক্তা হেল্পলাইন 1915-এ কল করুন বা edaakhil.nic.in-এ অভিযোগ দায়ের করুন। বিনামূল্যে আইনি সহায়তার জন্য NALSA 15100-এ কল করুন বা আইনজীবীর পরামর্শ নিন।",
    "en-IN":
      "[DEMO MODE] Under the Consumer Protection Act 2019, you have the right to seek a refund, repair, or replacement for defective goods or deficient services. Keep your bill, warranty card, and chats with the seller. Send a written complaint to the seller first, then call the National Consumer Helpline at 1915 or file online at edaakhil.nic.in. For free legal aid, call NALSA at 15100 or speak to a lawyer.",
  },
  fir_process: {
    "mr-IN":
      "[DEMO MODE] BNSS (कलम १७३) नुसार गंभीर गुन्ह्याची तक्रार कोणत्याही पोलीस ठाण्यात (Zero FIR) नोंदवण्याचा तुम्हाला हक्क आहे. तुम्ही तोंडी किंवा लेखी तक्रार देऊ शकता आणि पोलीस तुम्हाला ती वाचून दाखवतील. एफआयआरची प्रत मोफत मिळणे हा तुमचा हक्क आहे. पोलिसांनी नकार दिल्यास तुम्ही पोलीस अधीक्षक (SP/DCP) यांना नोंदणीकृत पत्राने तक्रार पाठवू शकता. आपत्कालीन मदतीसाठी 112 आणि मोफत कायदेशीर मदतीसाठी NALSA 15100 वर कॉल करा.",
    "hi-IN":
      "[DEMO MODE] BNSS (धारा 173) के तहत आप किसी भी पुलिस स्टेशन में गंभीर अपराध की FIR (Zero FIR) दर्ज करा सकते हैं। आप मौखिक या लिखित शिकायत दे सकते हैं और पुलिस को FIR की एक कॉपी मुफ्त देनी होती है। यदि पुलिस FIR लिखने से मना करे, तो आप SP या DCP को लिखित शिकायत भेज सकते हैं या मजिस्ट्रेट के पास जा सकते हैं। आपातकाल में 112 और मुफ्त कानूनी सहायता के लिए NALSA 15100 पर कॉल करें।",
    "ta-IN":
      "[DEMO MODE] BNSS (பிரிவு 173) கீழ், எந்த காவல் நிலையத்திலும் (Zero FIR) புகார் பதிவு செய்ய உங்களுக்கு உரிமை உள்ளது. வாய்மொழியாகவோ எழுத்துப்பூர்வமாகவோ புகார் அளிக்கலாம்; FIR நகலை இலவசமாகப் பெற உங்களுக்கு உரிமை உண்டு. காவல்துறை மறுத்தால், SP/DCP-க்கு எழுத்துப்பூர்வமாகப் புகார் அனுப்பலாம். அவசர உதவிக்கு 112 மற்றும் இலவச சட்ட உதவிக்கு NALSA 15100-ஐ அழைக்கவும்.",
    "bn-IN":
      "[DEMO MODE] BNSS (ধারা ১৭৩) অনুযায়ী যেকোনো থানায় জিরো এফআইআর (Zero FIR) করার অধিকার আপনার আছে। আপনি মৌখিক বা লিখিতভাবে অভিযোগ জানাতে পারেন এবং পুলিশ বিনামূল্যে এফআইআর-এর কপি দিতে বাধ্য। পুলিশ না নিলে SP বা DCP-কে লিখিত অভিযোগ পাঠাতে পারেন। জরুরি প্রয়োজনে 112 এবং বিনামূল্যে আইনি সহায়তার জন্য NALSA 15100-এ কল করুন।",
    "en-IN":
      "[DEMO MODE] Under BNSS (Section 173), you can file an FIR at any police station (Zero FIR) for a serious offence. You can report orally or in writing, and you have the right to get a free copy of the FIR. If police refuse, you can send the complaint in writing to the SP/DCP or approach a Magistrate. For emergencies call 112, and for free legal aid call NALSA at 15100.",
  },
};

function detectScenario(text: string): ScenarioKey | null {
  const q = text.toLowerCase();
  if (
    q.includes("wage") ||
    q.includes("salary") ||
    q.includes("pay") ||
    q.includes("पगार") ||
    q.includes("वेतन") ||
    q.includes("सैलरी") ||
    q.includes("சம்பளம்") ||
    q.includes("বেতন")
  ) {
    return "unpaid_wages";
  }
  if (
    q.includes("consumer") ||
    q.includes("refund") ||
    q.includes("defect") ||
    q.includes("product") ||
    q.includes("रिफंड") ||
    q.includes("ग्राहक") ||
    q.includes("उपभोक्ता") ||
    q.includes("நுகர்வோர்") ||
    q.includes("রিফান্ড")
  ) {
    return "consumer_refund";
  }
  if (
    q.includes("fir") ||
    q.includes("police") ||
    q.includes("complaint") ||
    q.includes("एफआयआर") ||
    q.includes("पोलीस") ||
    q.includes("पुलिस") ||
    q.includes("காவல்") ||
    q.includes("থানা")
  ) {
    return "fir_process";
  }
  return null;
}

export function getDemoResponse(
  message: string,
  languageCode: LanguageCode,
  caseContext?: CaseRecord | null
): string {
  const q = message.toLowerCase();

  if (
    q.includes("win my case") ||
    q.includes("will i win") ||
    q.includes("outcome") ||
    q.includes("draft") ||
    q.includes("legal notice") ||
    q.includes("file my case")
  ) {
    return "[DEMO MODE] I cannot predict case outcomes, give legal advice, or draft/file legal documents. Please consult a qualified lawyer or call NALSA free legal aid at 15100 for help with your specific situation.";
  }

  // Case-aware demo responses when a case is loaded
  if (caseContext) {
    if (
      q.includes("stage") ||
      q.includes("mean") ||
      q.includes("टप्पा") ||
      q.includes("अर्थ") ||
      q.includes("चरण") ||
      q.includes("நிலை") ||
      q.includes("পর্যায়")
    ) {
      const stageMap: Record<LanguageCode, string> = {
        "mr-IN": `[DEMO MODE] तुमच्या केसचा (CNR: ${caseContext.cnr}) सध्याचा टप्पा "${caseContext.stage}" आहे. याचा अर्थ न्यायालयाने समोरच्या पक्षाला नोटीस देऊन त्यांचे लेखी म्हणणे आणि कागदपत्रे सादर करण्यास सांगितले आहे. पुढील सुनावणी ${caseContext.next_hearing} रोजी आहे. अधिक माहितीसाठी तुमच्या वकिलाशी बोला किंवा मोफत कायदेशीर मदतीसाठी NALSA 15100 वर कॉल करा.`,
        "hi-IN": `[DEMO MODE] आपके केस (CNR: ${caseContext.cnr}) का वर्तमान चरण "${caseContext.stage}" है। इसका मतलब है कि अदालत ने दूसरे पक्ष को नोटिस देकर उनका लिखित जवाब और दस्तावेज़ जमा करने को कहा है। अगली सुनवाई ${caseContext.next_hearing} को है। अधिक जानकारी के लिए अपने वकील से बात करें या मुफ्त सहायता के लिए NALSA 15100 पर कॉल करें।`,
        "ta-IN": `[DEMO MODE] உங்கள் வழக்கின் (CNR: ${caseContext.cnr}) தற்போதைய நிலை "${caseContext.stage}" ஆகும். எதிர் தரப்பினருக்கு நோட்டீஸ் அனுப்பப்பட்டு, அவர்களின் எழுத்துப்பூர்வ பதிலை நீதிமன்றம் கேட்டுள்ளது என்று அர்த்தம். அடுத்த விசாரணை ${caseContext.next_hearing}. மேலும் விவரங்களுக்கு வழக்கறிஞரை அல்லது NALSA 15100-ஐ அணுகவும்.`,
        "bn-IN": `[DEMO MODE] আপনার মামলার (CNR: ${caseContext.cnr}) বর্তমান পর্যায় "${caseContext.stage}"। এর অর্থ আদালত অপর পক্ষকে নোটিশ দিয়ে তাদের লিখিত বক্তব্য ও নথি জমা দিতে বলেছেন। পরবর্তী শুনানি ${caseContext.next_hearing}। আরও জানতে আপনার আইনজীবীর সাথে কথা বলুন বা NALSA 15100-এ কল করুন।`,
        "en-IN": `[DEMO MODE] Your case (CNR: ${caseContext.cnr}) is currently at the "${caseContext.stage}" stage. This generally means the court is waiting for the other side's written reply or next procedural step as noted in the last order: "${caseContext.last_order}". Your next hearing is on ${caseContext.next_hearing}. For guidance on your specific case, consult a lawyer or call NALSA at 15100.`,
      };
      return stageMap[languageCode];
    }

    if (
      q.includes("next") ||
      q.includes("document") ||
      q.includes("ready") ||
      q.includes("पुढे") ||
      q.includes("कागदपत्रे") ||
      q.includes("दस्तावेज़")
    ) {
      const nextMap: Record<LanguageCode, string> = {
        "mr-IN": `[DEMO MODE] केस ${caseContext.cnr} ची पुढील सुनावणी ${caseContext.next_hearing} रोजी ${caseContext.court} येथे आहे. मागील आदेशानुसार (${caseContext.last_order}), तुम्ही तुमचे ओळखपत्र, केसशी संबंधित बिले/पावत्या, हजेरी किंवा पगाराचे पुरावे आणि मागील आदेशाची प्रत सोबत ठेवावी. मोफत कायदेशीर मदतीसाठी NALSA 15100 वर संपर्क साधा.`,
        "hi-IN": `[DEMO MODE] केस ${caseContext.cnr} की अगली सुनवाई ${caseContext.next_hearing} को ${caseContext.court} में है। अपने पहचान पत्र, केस से जुड़े सभी मूल दस्तावेज़ (जैसे बिल, वेतन पर्ची या बैंक स्टेटमेंट) और पिछले आदेश की कॉपी तैयार रखें। मुफ्त कानूनी सहायता के लिए NALSA 15100 पर कॉल करें।`,
        "ta-IN": `[DEMO MODE] வழக்கு ${caseContext.cnr}-ன் அடுத்த விசாரணை ${caseContext.next_hearing} அன்று ${caseContext.court}-ல் உள்ளது. உங்கள் அடையாள அட்டை, வழக்கு தொடர்பான ரசீதுகள்/ஆவணங்கள் மற்றும் முந்தைய உத்தரவின் நகலைத் தயாராக வைத்திருக்கவும். இலவச சட்ட உதவிக்கு NALSA 15100-ஐ அழைக்கவும்.`,
        "bn-IN": `[DEMO MODE] মামলা ${caseContext.cnr}-এর পরবর্তী শুনানি ${caseContext.next_hearing} তারিখে ${caseContext.court}-এ। আপনার পরিচয়পত্র, মামলার সাথে সম্পর্কিত মূল নথি ও আগের আদেশের কপি প্রস্তুত রাখুন। বিনামূল্যে আইনি সহায়তার জন্য NALSA 15100-এ কল করুন।`,
        "en-IN": `[DEMO MODE] For case ${caseContext.cnr} at ${caseContext.court}, the next hearing is on ${caseContext.next_hearing}. People usually keep their ID proof, copies of previous court orders, and original supporting documents (such as wage/bank records, invoices, or notices) ready. Please consult a lawyer or call NALSA 15100 for free legal aid.`,
      };
      return nextMap[languageCode];
    }
  }

  const scenario = detectScenario(message);
  if (scenario) {
    return DEMO_SCENARIOS[scenario][languageCode];
  }

  // Fallback demo message
  const fallbackMap: Record<LanguageCode, string> = {
    "mr-IN":
      "[DEMO MODE] सध्या डेमो मोड सुरू आहे (ANTHROPIC_API_KEY सेट केलेला नाही). डेमोमध्ये तुम्ही थकीत पगार (unpaid wages), ग्राहक रिफंड (consumer refund), किंवा एफआयआर प्रक्रिया (FIR process) याबद्दल विचारू शकता. मोफत कायदेशीर मदतीसाठी NALSA हेल्पलाइन 15100 वर कॉल करा.",
    "hi-IN":
      "[DEMO MODE] अभी डेमो मोड चल रहा है (ANTHROPIC_API_KEY सेट नहीं है)। डेमो में आप बकाया वेतन (unpaid wages), उपभोक्ता रिफंड (consumer refund), या FIR प्रक्रिया के बारे में पूछ सकते हैं। मुफ्त कानूनी सहायता के लिए NALSA हेल्पलाइन 15100 पर कॉल करें।",
    "ta-IN":
      "[DEMO MODE] தற்போது டெமோ பயன்முறை இயங்குகிறது (ANTHROPIC_API_KEY அமைக்கப்படவில்லை). டெமோவில் நிலுவைச் சம்பளம் (unpaid wages), நுகர்வோர் பணம் திரும்பப் பெறுதல் (consumer refund), அல்லது FIR செயல்முறை பற்றி கேட்கலாம். இலவச சட்ட உதவிக்கு NALSA 15100-ஐ அழைக்கவும்.",
    "bn-IN":
      "[DEMO MODE] বর্তমানে ডেমো মোড চলছে (ANTHROPIC_API_KEY সেট করা নেই)। ডেমোতে আপনি বকেয়া বেতন (unpaid wages), ভোক্তা রিফান্ড (consumer refund), বা FIR প্রক্রিয়া সম্পর্কে জিজ্ঞাসা করতে পারেন। বিনামূল্যে আইনি সহায়তার জন্য NALSA 15100-এ কল করুন।",
    "en-IN":
      "[DEMO MODE] Running in Demo Mode because ANTHROPIC_API_KEY is not set. Try asking about unpaid wages, a consumer refund, or the FIR process (or load a sample case and ask about its stage). For free legal aid, call NALSA at 15100.",
  };

  return fallbackMap[languageCode];
}
