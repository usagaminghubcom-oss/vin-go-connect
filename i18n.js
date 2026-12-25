/* VIN GO strings — मराठी / हिंदी / English */
(function (global) {
  'use strict';
  var STR = {
    'nav.home': { mr: 'होम', hi: 'होम', en: 'Home' },
    'nav.chat': { mr: 'चॅट', hi: 'चैट', en: 'Chat' },
    'nav.explore': { mr: 'एक्सप्लोर', hi: 'एक्सप्लोर', en: 'Explore' },
    'nav.profile': { mr: 'प्रोफाइल', hi: 'प्रोफ़ाइल', en: 'Profile' },
    'nav.post': { mr: 'पोस्ट', hi: 'पोस्ट', en: 'Post' },

    'tag': { mr: 'एडिटर आणि क्लायंट एकाच ठिकाणी', hi: 'एडिटर और क्लाइंट एक ही जगह', en: 'Editors and clients, one place' },
    'tag.sub': { mr: 'रील्स, YouTube, शादी-कार्यक्रम किंवा जाहिरात — काम पोस्ट करा किंवा एडिटरशी थेट चॅट करा', hi: 'रील्स, YouTube, शादी-समारोह या विज्ञापन — काम पोस्ट करें या एडिटर से सीधे चैट करें', en: 'Reels, YouTube, weddings or ads — post a job or chat directly with an editor' },

    'role.client.title': { mr: 'मला एडिटर हवा', hi: 'मुझे एडिटर चाहिए', en: 'I need an editor' },
    'role.client.desc': { mr: 'काम पोस्ट करा, एडिटरशी चॅट करा', hi: 'काम पोस्ट करें, एडिटर से चैट करें', en: 'Post a job and chat with editors' },
    'role.editor.title': { mr: 'मला काम हवा', hi: 'मुझे काम चाहिए', en: 'I am an editor' },
    'role.editor.desc': { mr: 'प्रोफाइल बनवा, काम मिळवा', hi: 'प्रोफ़ाइल बनाएं, काम पाएं', en: 'Build a profile, get work' },
    'role.badge.client': { mr: 'क्लायंट', hi: 'क्लाइंट', en: 'Client' },
    'role.badge.editor': { mr: 'एडिटर', hi: 'एडिटर', en: 'Editor' },
    'role.hintClient': { mr: 'खाली एका ओळीत काम लिहा आणि + दाबा', hi: 'नीचे एक लाइन में काम लिखें और + दबाएं', en: 'Write your job in one line below and tap +' },
    'role.hintEditor': { mr: 'प्रोफाइल भरा — नाव, शहर, कौशल्यं, दर आणि तुमचे व्हिडिओ', hi: 'प्रोफ़ाइल भरें — नाम, शहर, स्किल, रेट और अपने वीडियो', en: 'Fill your profile — name, city, skills, rate and your videos' },

    'quick.placeholder': { mr: 'एका ओळीत लिहा: मला रील एडिटर हवा…', hi: 'एक लाइन में लिखें: मुझे रील एडिटर चाहिए…', en: 'Write in one line: I need a reels editor…' },
    'quick.send': { mr: 'पोस्ट करा', hi: 'पोस्ट करें', en: 'Post' },
    'quick.posted': { mr: 'पोस्ट झालं!', hi: 'पोस्ट हो गया!', en: 'Posted!' },
    'quick.empty': { mr: 'आधी एक ओळ लिहा', hi: 'पहले एक लाइन लिखें', en: 'Write a line first' },

    'feed.title': { mr: 'नवीन पोस्ट', hi: 'नई पोस्ट', en: 'New posts' },
    'feed.empty.title': { mr: 'अजून एकही पोस्ट नाही', hi: 'अभी कोई पोस्ट नहीं', en: 'No posts yet' },
    'feed.empty.sub': { mr: 'पहिली पोस्ट तुम्ही करा — वरच्या बॉक्समध्ये एक ओळ लिहा', hi: 'पहली पोस्ट आप करें — ऊपर बॉक्स में एक लाइन लिखें', en: 'Be the first — write one line in the box above' },

    'post.chat': { mr: 'चॅट करा', hi: 'चैट करें', en: 'Chat' },
    'post.profile': { mr: 'प्रोफाइल', hi: 'प्रोफ़ाइल', en: 'Profile' },
    'post.delete': { mr: 'काढा', hi: 'हटाएं', en: 'Delete' },
    'post.delete.confirm': { mr: 'ही पोस्ट काढायची?', hi: 'यह पोस्ट हटाएं?', en: 'Delete this post?' },
    'post.delete.yes': { mr: 'हो, काढा', hi: 'हाँ, हटाएं', en: 'Yes, delete' },
    'post.deleted': { mr: 'काढली', hi: 'हटा दी', en: 'Deleted' },
    'post.job.tag': { mr: 'एडिटर हवा', hi: 'एडिटर चाहिए', en: 'Editor needed' },
    'post.showcase.tag': { mr: 'काम', hi: 'काम', en: 'Work' },

    'sheet.name.title': { mr: 'तुमचं नाव', hi: 'आपका नाम', en: 'Your name' },
    'sheet.name.sub': { mr: 'लोकांना तुम्ही याच नावाने दिसाल', hi: 'लोग आपको इसी नाम से देखेंगे', en: 'People will see you by this name' },
    'sheet.name.continue': { mr: 'पुढे', hi: 'आगे', en: 'Continue' },
    'sheet.cancel': { mr: 'रद्द', hi: 'रद्द', en: 'Cancel' },
    'sheet.ok': { mr: 'हो', hi: 'हाँ', en: 'Yes' },

    'composer.title': { mr: 'नवीन पोस्ट', hi: 'नई पोस्ट', en: 'New post' },
    'composer.tab.job': { mr: 'एडिटर हवा', hi: 'एडिटर चाहिए', en: 'Need an editor' },
    'composer.tab.showcase': { mr: 'माझं काम', hi: 'मेरा काम', en: 'My work' },
    'composer.text.job.ph': { mr: 'काय काम हवंय? उदा. 30 सेकंदाची रील, शादीचा हायलाइट…', hi: 'क्या काम है? जैसे 30 सेकंड की रील, शादी का हाइलाइट…', en: 'What do you need? e.g. a 30-second reel, wedding highlight…' },
    'composer.text.showcase.ph': { mr: 'तुमच्या कामाबद्दल एक ओळ…', hi: 'अपने काम के बारे में एक लाइन…', en: 'One line about your work…' },
    'composer.budget': { mr: 'बजेट ₹ (ऐच्छिक)', hi: 'बजट ₹ (ऐच्छिक)', en: 'Budget ₹ (optional)' },
    'composer.city': { mr: 'शहर (ऐच्छिक)', hi: 'शहर (ऐच्छिक)', en: 'City (optional)' },
    'composer.publish': { mr: 'पोस्ट करा', hi: 'पोस्ट करें', en: 'Publish' },
    'composer.needText': { mr: 'आधी काहीतरी लिहा', hi: 'पहले कुछ लिखें', en: 'Write something first' },

    'chat.title': { mr: 'चॅट', hi: 'चैट', en: 'Chats' },
    'chat.empty': { mr: "अजून चॅट नाही — कोणाची पोस्ट किंवा प्रोफाइल उघडून 'चॅट करा' दाबा", hi: "अभी चैट नहीं — किसी पोस्ट या प्रोफ़ाइल से 'चैट करें' दबाएं", en: 'No chats yet — open a post or profile and tap Chat' },
    'chat.input': { mr: 'मेसेज लिहा…', hi: 'मैसेज लिखें…', en: 'Write a message…' },
    'chat.send': { mr: 'पाठवा', hi: 'भेजें', en: 'Send' },
    'chat.online': { mr: 'ऑनलाइन', hi: 'ऑनलाइन', en: 'Online' },
    'chat.offline': { mr: 'ऑफलाइन', hi: 'ऑफ़लाइन', en: 'Offline' },
    'chat.startHint': { mr: 'पहिला मेसेज पाठवा', hi: 'पहला मैसेज भेजें', en: 'Send the first message' },
    'chat.sayHi': { mr: 'नमस्कार! मला तुमच्या कामात इंटरेस्ट आहे.', hi: 'नमस्ते! मुझे आपके काम में इंटरेस्ट है.', en: "Hi! I'm interested in your work." },
    'chat.tplClient': { mr: 'मला एडिटर हवा आहे — व्हिडिओ पाठवतो, दर सांगा.', hi: 'मुझे एडिटर चाहिए — वीडियो भेजता हूँ, रेट बताएं.', en: "I need an editor — I'll send the video, tell me your rate." },
    'chat.tplEditor': { mr: 'मी एडिटर आहे — तुमचं काम काय आहे?', hi: 'मैं एडिटर हूँ — आपका काम क्या है?', en: "I'm an editor — what's your job?" },
    'chat.aboutJob': { mr: 'या कामाबद्दल विचारतोय:', hi: 'इस काम के बारे में पूछ रहा हूँ:', en: 'Asking about this job:' },
    'chat.noName': { mr: 'वापरकर्ता', hi: 'यूज़र', en: 'User' },
    'chat.me': { mr: 'तुम्ही', hi: 'आप', en: 'You' },

    'explore.title': { mr: 'एक्सप्लोर', hi: 'एक्सप्लोर', en: 'Explore' },
    'explore.tab.editors': { mr: 'एडिटर्स', hi: 'एडिटर्स', en: 'Editors' },
    'explore.tab.jobs': { mr: 'कामं', hi: 'काम', en: 'Jobs' },
    'explore.noEditors': { mr: 'अजून कोणी एडिटर प्रोफाइल बनवली नाही', hi: 'अभी कोई एडिटर प्रोफ़ाइल नहीं बनाया गया', en: 'No editor profiles yet' },
    'explore.noEditors.sub': { mr: "'मला काम हवा' दाबून पहिलं प्रोफाइल बनवा", hi: "'मुझे काम चाहिए' दबाकर पहला प्रोफ़ाइल बनाएं", en: 'Tap “I am an editor” to create the first profile' },
    'explore.noJobs': { mr: 'अजून एकही काम पोस्ट नाही', hi: 'अभी कोई काम पोस्ट नहीं', en: 'No jobs posted yet' },
    'explore.noJobs.sub': { mr: 'होमवर एका ओळीत काम लिहा', hi: 'होम पर एक लाइन में काम लिखें', en: 'Write a job in one line on Home' },

    'profile.title': { mr: 'माझं प्रोफाइल', hi: 'मेरा प्रोफ़ाइल', en: 'My profile' },
    'profile.new': { mr: 'तुमचं प्रोफाइल बनवा', hi: 'अपना प्रोफ़ाइल बनाएं', en: 'Create your profile' },
    'profile.new.sub': { mr: 'नाव द्या, मग एडिटर म्हणून कौशल्यं, दर आणि व्हिडिओ टाका', hi: 'नाम दें, फिर एडिटर के रूप में स्किल, रेट और वीडियो डालें', en: 'Add your name, then skills, rate and videos as an editor' },
    'profile.new.btn': { mr: 'सुरू करा', hi: 'शुरू करें', en: 'Start' },
    'profile.name': { mr: 'नाव', hi: 'नाम', en: 'Name' },
    'profile.name.ph': { mr: 'तुमचं नाव', hi: 'आपका नाम', en: 'Your name' },
    'profile.city': { mr: 'शहर', hi: 'शहर', en: 'City' },
    'profile.city.ph': { mr: 'उदा. वाशिम', hi: 'जैसे वाशिम', en: 'e.g. Washim' },
    'profile.role': { mr: 'तुम्ही काय आहात?', hi: 'आप क्या हैं?', en: 'Who are you?' },
    'profile.skills': { mr: 'कौशल्यं', hi: 'स्किल', en: 'Skills' },
    'profile.skills.hint': { mr: 'जे लागू ते निवडा', hi: 'जो लागू हो वह चुनें', en: 'Pick what fits you' },
    'profile.rate': { mr: 'दर (₹)', hi: 'रेट (₹)', en: 'Rate (₹)' },
    'profile.rate.ph': { mr: '₹', hi: '₹', en: '₹' },
    'profile.unit.video': { mr: 'प्रति व्हिडिओ', hi: 'प्रति वीडियो', en: 'per video' },
    'profile.unit.reel': { mr: 'प्रति रील', hi: 'प्रति रील', en: 'per reel' },
    'profile.unit.day': { mr: 'प्रति दिवस', hi: 'प्रति दिन', en: 'per day' },
    'profile.bio': { mr: 'तुमच्याबद्दल', hi: 'आपके बारे में', en: 'About you' },
    'profile.bio.ph': { mr: 'उदा. रील्स, शादीचे व्हिडिओ, YouTube shorts…', hi: 'जैसे रील्स, शादी के वीडियो, YouTube shorts…', en: 'e.g. reels, wedding videos, YouTube shorts…' },
    'profile.portfolio': { mr: 'पोर्टफोलिओ (तुमचे व्हिडिओ)', hi: 'पोर्टफोलियो (आपके वीडियो)', en: 'Portfolio (your videos)' },
    'profile.portfolio.linkPh': { mr: 'येथे लिंक टाका — YouTube / Insta / व्हिडिओ URL', hi: 'यहाँ लिंक डालें — YouTube / Insta / वीडियो URL', en: 'Paste a link — YouTube / Insta / video URL' },
    'profile.portfolio.upload': { mr: 'व्हिडिओ अपलोड करा', hi: 'वीडियो अपलोड करें', en: 'Upload video' },
    'profile.portfolio.uploading': { mr: 'अपलोड होतंय…', hi: 'अपलोड हो रहा है…', en: 'Uploading…' },
    'profile.portfolio.uploaded': { mr: 'अपलोड झालं', hi: 'अपलोड हो गया', en: 'Uploaded' },
    'profile.portfolio.localNote': { mr: 'फ्री होस्टने घेतलं नाही — व्हिडिओ फक्त तुमच्या फोनवर सेव्ह झाला, इतरांना दिसणार नाही', hi: 'फ्री होस्ट ने नहीं लिया — वीडियो सिर्फ आपके फ़ोन में सेव है, दूसरों को नहीं दिखेगा', en: "The free host didn't take it — saved on your phone only, others won't see it" },
    'profile.portfolio.tooBig': { mr: 'व्हिडिओ खूप मोठा आहे (60MB पर्यंत)', hi: 'वीडियो बहुत बड़ा है (60MB तक)', en: 'Video is too big (up to 60MB)' },
    'profile.portfolio.failed': { mr: 'अपलोड अडलं', hi: 'अपलोड नहीं हुआ', en: 'Upload failed' },
    'profile.portfolio.localOnly': { mr: 'फोनवर', hi: 'फ़ोन में', en: 'on phone' },
    'profile.portfolio.otherLocal': { mr: 'हा व्हिडिओ फक्त अपलोड करणाऱ्याच्या फोनवर आहे', hi: 'यह वीडियो सिर्फ अपलोडर के फ़ोन में है', en: "This video is on the uploader's phone only" },
    'profile.portfolio.empty': { mr: 'अजून काही नाही — लिंक टाका किंवा व्हिडिओ अपलोड करा', hi: 'अभी कुछ नहीं — लिंक डालें या वीडियो अपलोड करें', en: 'Nothing yet — add a link or upload a video' },
    'profile.portfolio.invalidLink': { mr: 'लिंक बरोबर नाही', hi: 'लिंक सही नहीं है', en: "That link isn't valid" },
    'profile.portfolio.max': { mr: 'जास्तीत जास्त 12 व्हिडिओ', hi: 'ज़्यादा से ज़्यादा 12 वीडियो', en: 'Up to 12 videos' },
    'profile.portfolio.hint': { mr: 'YouTube/Insta लिंक सगळ्यांना दिसते. अपलोड फक्त तेव्हा दिसतो जेव्हा फ्री होस्ट घेतो.', hi: 'YouTube/Insta लिंक सबको दिखता है. अपलोड तभी दिखता है जब फ्री होस्ट लेता है.', en: 'A YouTube/Insta link shows for everyone. An upload shows only if the free host accepts it.' },
    'profile.save': { mr: 'सेव्ह करा', hi: 'सेव करें', en: 'Save' },
    'profile.saved': { mr: 'सेव्ह झालं', hi: 'सेव हो गया', en: 'Saved' },
    'profile.needName': { mr: 'आधी नाव द्या', hi: 'पहले नाम दें', en: 'Add your name first' },
    'profile.myPosts': { mr: 'माझ्या पोस्ट', hi: 'मेरी पोस्ट', en: 'My posts' },
    'profile.noPosts': { mr: 'अजून काही पोस्ट केलं नाही', hi: 'अभी कोई पोस्ट नहीं की', en: 'No posts yet' },
    'profile.share': { mr: 'प्रोफाइल लिंक कॉपी करा', hi: 'प्रोफ़ाइल लिंक कॉपी करें', en: 'Copy profile link' },
    'profile.shared': { mr: 'लिंक कॉपी झाली', hi: 'लिंक कॉपी हो गई', en: 'Link copied' },
    'profile.views': { mr: 'व्हिडिओ', hi: 'वीडियो', en: 'videos' },
    'profile.notFound': { mr: 'प्रोफाइल सापडलं नाही', hi: 'प्रोफ़ाइल नहीं मिला', en: 'Profile not found' },
    'profile.chatbtn': { mr: 'चॅट करा', hi: 'चैट करें', en: 'Chat' },

    'settings.lang': { mr: 'भाषा', hi: 'भाषा', en: 'Language' },
    'settings.id': { mr: 'माझी ओळख', hi: 'मेरी पहचान', en: 'My ID' },
    'settings.copy': { mr: 'कॉपी', hi: 'कॉपी', en: 'Copy' },
    'settings.copied': { mr: 'कॉपी झालं', hi: 'कॉपी हो गया', en: 'Copied' },
    'settings.clear': { mr: 'फोनवरचा डेटा साफ करा', hi: 'फ़ोन का डेटा साफ करें', en: 'Clear data on this phone' },
    'settings.clear.confirm': { mr: 'फोनवर सेव्ह केलेलं सगळं साफ करायचं? (ब्रोकरवरच्या पोस्ट राहतील)', hi: 'फ़ोन में सेव सब साफ करें? (ब्रोकर की पोस्ट रहेंगी)', en: 'Clear everything saved on this phone? (Posts on the broker stay)' },
    'settings.cleared': { mr: 'साफ झालं', hi: 'साफ हो गया', en: 'Cleared' },

    'about.btn': { mr: 'ॲप कसं चालतं', hi: 'ऐप कैसे चलता है', en: 'How this app works' },
    'about.close': { mr: 'बंद करा', hi: 'बंद करें', en: 'Close' },
    'about.b1': {
      mr: 'हे ॲप कुठलाही सर्व्हर, लॉगिन किंवा पासवर्ड न वापरता चालतं. तुमच्या पोस्ट, प्रोफाइल आणि चॅट एका मोफत सार्वजनिक MQTT ब्रोकरवरून जातात आणि तुमच्या फोनमध्ये सेव्ह राहतात.',
      hi: 'यह ऐप बिना किसी सर्वर, लॉगिन या पासवर्ड के चलता है. आपकी पोस्ट, प्रोफ़ाइल और चैट एक मुफ़्त सार्वजनिक MQTT ब्रोकर से जाते हैं और आपके फ़ोन में सेव रहते हैं.',
      en: 'This app runs with no server, login or password. Your posts, profile and chat travel through a free public MQTT broker and stay saved on your phone.'
    },
    'about.b2': {
      mr: 'खातं नाही — फोनवरची ओळख (ID) वापरली जाते. दुसरा फोन किंवा दुसरा ब्राउझर = वेगळी ओळख.',
      hi: 'खाता नहीं — फ़ोन की पहचान (ID) इस्तेमाल होती है. दूसरा फ़ोन या दूसरा ब्राउज़र = अलग पहचान.',
      en: 'No account — the phone gets an ID. Another phone or browser is a separate identity.'
    },
    'about.b3': {
      mr: 'मर्यादा: ब्रोकरवरचा डेटा सार्वजनिक असतो (ॲपची लिंक असलेला कोणीही वाचू शकतो). पासवर्ड, OTP, बँक किंवा पैशांची माहिती कधीही पोस्ट किंवा चॅटमध्ये टाकू नका.',
      hi: 'सीमा: ब्रोकर का डेटा सार्वजनिक होता है (ऐप की लिंक वाला कोई भी पढ़ सकता है). पासवर्ड, OTP, बैंक या पैसे की जानकारी कभी पोस्ट या चैट में न डालें.',
      en: 'Limit: data on the broker is public (anyone with the app link can read it). Never put passwords, OTPs, bank or money details in a post or chat.'
    },
    'about.b4': {
      mr: 'ब्रोकर टेस्टिंगसाठी आहे — कधी रीस्टार्ट झाला तर जुना डेटा जाऊ शकतो. दोघांचं ॲप उघडं असेल तर चॅट लगेच दिसतो; नाही तर पुढच्या वेळी ॲप उघडल्यावर.',
      hi: 'ब्रोकर टेस्टिंग के लिए है — कभी रीस्टार्ट हो तो पुराना डेटा जा सकता है. दोनों का ऐप खुला हो तो चैट तुरंत दिखता है, वरना अगली बार ऐप खोलने पर.',
      en: 'The broker is meant for testing — a restart can lose old data. Chat shows instantly when both have the app open; otherwise next time the app opens.'
    },
    'about.b5': {
      mr: 'व्हिडिओ: YouTube/Insta लिंक सगळ्यांना दिसते. छोटा व्हिडिओ अपलोड केला तर एका मोफत फाइल होस्टवर जातो; तिथे अडलं तर व्हिडिओ फक्त तुमच्या फोनवर राहतो.',
      hi: 'वीडियो: YouTube/Insta लिंक सबको दिखता है. छोटा वीडियो अपलोड हो तो एक मुफ़्त फ़ाइल होस्ट पर जाता है; वहाँ न हुआ तो वीडियो सिर्फ आपके फ़ोन में रहता है.',
      en: 'Video: a YouTube/Insta link shows for everyone. A small upload goes to a free file host; if that fails, the video stays on your phone only.'
    },
    'about.b6': {
      mr: 'हे सर्व्हरशिवाय चालणारी पहिली आवृत्ती आहे. कायमचं, खासगी आणि मोठं प्रोडक्ट हवं असेल तर स्वतःचा डेटाबेस (उदा. Supabase / Firebase) लागेल.',
      hi: 'यह बिना सर्वर की पहली वर्ज़न है. पक्का, निजी और बड़ा प्रोडक्ट चाहिए तो अपना डेटाबेस (जैसे Supabase / Firebase) लगेगा.',
      en: 'This is the first server-free version. A lasting, private, larger product will need its own database (e.g. Supabase / Firebase).'
    },

    'status.live': { mr: 'लाइव्ह', hi: 'लाइव', en: 'Live' },
    'status.connecting': { mr: 'जोडत आहे', hi: 'कनेक्ट हो रहा', en: 'Connecting' },
    'status.offline': { mr: 'ऑफलाइन', hi: 'ऑफ़लाइन', en: 'Offline' },
    'offline.banner': { mr: 'ऑफलाइन — सगळं फोनवर सेव्ह होतंय, जोडलं की आपोआप पाठवलं जाईल', hi: 'ऑफ़लाइन — सब फ़ोन में सेव है, कनेक्ट होते ही अपने आप भेज दिया जाएगा', en: 'Offline — saving on your phone, will send once connected' },
    'toast.queued': { mr: 'ऑफलाइन — जोडल्यावर पाठवू', hi: 'ऑफ़लाइन — कनेक्ट होने पर भेजूँगा', en: 'Offline — will send once connected' },

    'time.now': { mr: 'आत्ताच', hi: 'अभी', en: 'now' },
    'time.min': { mr: 'मि', hi: 'मि', en: 'm' },
    'time.hour': { mr: 'ता', hi: 'घं', en: 'h' },
    'time.day': { mr: 'दि', hi: 'दिन', en: 'd' },
    'time.yesterday': { mr: 'काल', hi: 'कल', en: 'yesterday' },

    'media.video': { mr: 'व्हिडिओ', hi: 'वीडियो', en: 'Video' },
    'media.open': { mr: 'उघडा', hi: 'खोलें', en: 'Open' },

    'skill.video': { mr: 'व्हिडिओ एडिटिंग', hi: 'वीडियो एडिटिंग', en: 'Video editing' },
    'skill.reels': { mr: 'रील्स / शॉर्ट्स', hi: 'रील्स / शॉर्ट्स', en: 'Reels / Shorts' },
    'skill.color': { mr: 'कलर ग्रेडिंग', hi: 'कलर ग्रेडिंग', en: 'Color grading' },
    'skill.motion': { mr: 'मोशन ग्राफिक्स', hi: 'मोशन ग्राफ़िक्स', en: 'Motion graphics' },
    'skill.camera': { mr: 'कॅमेरामॅन', hi: 'कैमरामैन', en: 'Cameraman' },
    'skill.drone': { mr: 'ड्रोन शूट', hi: 'ड्रोन शूट', en: 'Drone' },
    'skill.thumb': { mr: 'थंबनेल', hi: 'थंबनेल', en: 'Thumbnails' },
    'skill.photo': { mr: 'फोटो एडिटिंग', hi: 'फोटो एडिटिंग', en: 'Photo editing' },
    'skill.yt': { mr: 'YouTube व्हिडिओ', hi: 'YouTube वीडियो', en: 'YouTube videos' },
    'skill.anim': { mr: 'ॲनिमेशन', hi: 'एनिमेशन', en: 'Animation' }
  };

  global.VG_STR = STR;
  if (typeof module !== 'undefined' && module.exports) module.exports = STR;
})(typeof window !== 'undefined' ? window : globalThis);
