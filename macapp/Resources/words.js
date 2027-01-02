/* The words of the local pages (setup, offline) in English and Hindi. Simple words, the same as in the panel (panel/mac.js). */
(function () {
  'use strict';
  var gb = function (n) { return (Math.round(n * 10) / 10) + ' GB'; };
  window.cvrWords = {
    en: {
      other: 'हिन्दी', checking: 'The app looks at this Mac…', openPanel: 'Open the panel', again: 'Try again', now: 'Try now', on: 'Continue',
      keep: 'Keep this Mac on and its lid open.', sleep: 'Is the Mac off, or does it sleep? Then your reels wait. Open its lid, and they continue by themselves.',
      cH: 'This Mac connects now', cP: 'You do nothing. You do not sign in here.',
      gH: 'This Mac gets its tools', gP: 'You do nothing now. One step comes after this: your Claude sign-in on this Mac.',
      l0: 'Connect to your phone', l1: 'Connected to your phone', l2: 'Tools and free voice', l3: 'Sign in to Claude',
      total: 'About 1.9 GB in total', of: function (a, b) { return a + ' of ' + b; }, left: function (a) { return 'about ' + a + ' left'; },
      eta: function (m) { return m < 1 ? 'less than 1 minute' : m === 1 ? 'about 1 minute' : 'about ' + m + ' minutes'; },
      aH: 'One more thing: Claude', aP: 'Claude writes your reels. You need your own Claude account with the Pro or Max plan. A free Claude account does not work.',
      aB: 'Sign in to Claude', aS: 'Your browser opens. We do not see your password.', aPhone: 'Or do it on your phone: open Settings, then Your Macs.',
      wH: 'Click “Allow” in your browser', wP: 'Claude asks if this Mac can use your account. You are not signed in there? Then sign in first.', wB: 'Open the browser again',
      qH: 'The app asks Claude one question', qP: 'The app says “ready” only after a real answer of Claude.',
      dH: 'You can go back to your phone', dP: 'Your Mac is ready. A reel that waits starts by itself.', dClaude: 'Claude is ready', dTools: 'Tools are here', dTools2: 'Tools and free voice are here',
      dVoice: 'The free voice is not on this Mac. Your other voices work.', dVoiceB: 'Add the free voice', dVoiceN: function (p) { return 'The free voice comes: ' + p + '%'; }, dOpen: 'Open Create Viral Reels here',
      linkH: 'This link does not work now', linkP: 'A link works one time, for 30 minutes. Make a new link on your phone, then use its line in Terminal.', linkB: 'Sign in here', linkS: 'No new link? Then sign in here with your email and password.',
      netH: 'No internet on this Mac', netP: function (p) { return (p > 0 ? p + '% is on this Mac. ' : '') + 'We try again by ourselves.'; }, netS: 'Look at the Wi-Fi at the top right.',
      stopH: 'The download stopped', stopP: function (p) { return (p > 0 ? p + '% is on this Mac. ' : '') + 'It continues by itself in some seconds.'; },
      badH: 'The setup stopped', badS: 'What is there already stays on this Mac.',
      diskH: function (n) { return 'This Mac needs ' + n + ' GB more'; }, diskP: function (f, n) { return gb(f) + ' are free. The tools and one reel need about ' + gb(n) + '.'; },
      diskV: function (f, n) { return gb(f) + ' are free. The free voice needs about ' + gb(n) + '.'; }, diskB: 'Show what I can remove', diskS: 'We remove nothing. When there is space, we continue by ourselves.', diskSkip: 'Continue without the free voice',
      agH: 'Connect this Mac again', agP: 'The server does not know this Mac now, so your reels wait. Your tools, your voice and your Claude sign-in stay here.',
      rmH: 'This Mac was removed', rmP: 'You removed it in Your Macs. Connect it again to make reels here.',
      outH: 'Sign in to Claude again', outP: 'This Mac is not signed in to Claude now. Your reels wait. You need your own Claude account with the Pro or Max plan.',
      k: { claudeSignin: 'The Claude sign-in did not finish. Try again.', claudeLimit: 'Your Claude account is at its limit now. Try again later.', claudeQuiet: 'Claude did not answer. Look at your internet, then try again.' },
      noLoadH: 'The page did not load', noLoadP: 'Look at your internet. We try again by ourselves.', srvH: 'The server did not answer', srvP: 'Create Viral Reels has a problem now. Wait a minute, then try again.', noLoadS: 'This Mac continues its work when this window has no internet.', setupB: 'Setup of this Mac',
      parts: {}
    },
    hi: {
      other: 'English', checking: 'ऐप इस Mac को देख रहा है…', openPanel: 'पैनल खोलें', again: 'फिर कोशिश करें', now: 'अभी कोशिश करें', on: 'आगे बढ़ें',
      keep: 'यह Mac चालू रखें और ढक्कन खुला रखें।', sleep: 'Mac बंद है या स्लीप में है? तब आपकी रील रुकती हैं। ढक्कन खोलें, वे खुद आगे बढ़ेंगी।',
      cH: 'यह Mac अभी जुड़ रहा है', cP: 'आपको कुछ नहीं करना है। यहाँ साइन इन नहीं करना है।',
      gH: 'इस Mac पर टूल आ रहे हैं', gP: 'अभी कुछ नहीं करना है। इसके बाद एक काम है: इसी Mac पर Claude में साइन इन।',
      l0: 'आपके फ़ोन से जोड़ना', l1: 'आपके फ़ोन से जुड़ गया', l2: 'टूल और मुफ़्त आवाज़', l3: 'Claude में साइन इन',
      total: 'कुल लगभग 1.9 GB', of: function (a, b) { return b + ' में से ' + a; }, left: function (a) { return 'लगभग ' + a + ' बाकी'; },
      eta: function (m) { return m < 1 ? '1 मिनट से कम' : 'लगभग ' + m + ' मिनट'; },
      aH: 'बस एक काम और: Claude', aP: 'Claude आपकी रील लिखता है। आपका अपना Claude अकाउंट चाहिए, Pro या Max प्लान के साथ। मुफ़्त Claude अकाउंट से काम नहीं होता।',
      aB: 'Claude में साइन इन करें', aS: 'आपका ब्राउज़र खुलेगा। हम आपका पासवर्ड नहीं देखते।', aPhone: 'या फ़ोन पर करें: सेटिंग्स खोलें, फिर आपके Mac।',
      wH: 'ब्राउज़र में “Allow” पर क्लिक करें', wP: 'Claude पूछता है कि यह Mac आपका अकाउंट इस्तेमाल करे या नहीं। वहाँ साइन इन नहीं है? पहले साइन इन करें।', wB: 'ब्राउज़र फिर खोलें',
      qH: 'ऐप Claude से एक सवाल पूछ रहा है', qP: 'Claude के असली जवाब के बाद ही ऐप “तैयार” कहता है।',
      dH: 'अब आप फ़ोन पर वापस जा सकते हैं', dP: 'आपका Mac तैयार है। रुकी हुई रील खुद शुरू होगी।', dClaude: 'Claude तैयार है', dTools: 'टूल आ गए', dTools2: 'टूल और मुफ़्त आवाज़ आ गई',
      dVoice: 'मुफ़्त आवाज़ इस Mac पर नहीं है। आपकी दूसरी आवाज़ें चलती हैं।', dVoiceB: 'मुफ़्त आवाज़ जोड़ें', dVoiceN: function (p) { return 'मुफ़्त आवाज़ आ रही है: ' + p + '%'; }, dOpen: 'Create Viral Reels यहाँ खोलें',
      linkH: 'यह लिंक अब नहीं चलता', linkP: 'लिंक एक बार चलता है, 30 मिनट तक। फ़ोन पर नया लिंक बनाएँ, फिर उसकी लाइन Terminal में चलाएँ।', linkB: 'यहाँ साइन इन करें', linkS: 'नया लिंक नहीं है? अपने ईमेल और पासवर्ड से यहाँ साइन इन करें।',
      netH: 'इस Mac पर इंटरनेट नहीं है', netP: function (p) { return (p > 0 ? p + '% इस Mac पर आ गया है। ' : '') + 'हम खुद फिर कोशिश करेंगे।'; }, netS: 'ऊपर दाईं ओर Wi-Fi देखें।',
      stopH: 'डाउनलोड रुक गया', stopP: function (p) { return (p > 0 ? p + '% इस Mac पर आ गया है। ' : '') + 'यह कुछ सेकंड में खुद आगे बढ़ेगा।'; },
      badH: 'सेटअप रुक गया', badS: 'जो आ गया है वह इस Mac पर रहेगा।', badP: 'यह हिस्सा रुक गया। फिर कोशिश करें।',
      diskH: function (n) { return 'इस Mac पर ' + n + ' GB और जगह चाहिए'; }, diskP: function (f, n) { return gb(f) + ' खाली है। टूल और एक रील के लिए लगभग ' + gb(n) + ' चाहिए।'; },
      diskV: function (f, n) { return gb(f) + ' खाली है। मुफ़्त आवाज़ के लिए लगभग ' + gb(n) + ' चाहिए।'; }, diskB: 'दिखाएँ कि क्या हटा सकते हैं', diskS: 'हम कुछ नहीं हटाते। जगह होते ही हम खुद आगे बढ़ेंगे।', diskSkip: 'मुफ़्त आवाज़ के बिना आगे बढ़ें',
      agH: 'यह Mac फिर से जोड़ें', agP: 'सर्वर अभी इस Mac को नहीं पहचानता, इसलिए आपकी रील रुकी हैं। आपके टूल, आवाज़ और Claude का साइन इन यहीं रहेंगे।', agD: 'एक क्लिक से यह Mac फिर जुड़ जाएगा। आपके टूल और आवाज़ रहेंगे। ऐप पहले अपनी नई फ़ाइलें ले सकता है, लगभग 190 MB।',
      rmH: 'यह Mac हटाया गया है', rmP: 'आपने इसे “आपके Mac” में हटाया। यहाँ रील बनाने के लिए इसे फिर जोड़ें।',
      outH: 'Claude में फिर साइन इन करें', outP: 'यह Mac अभी Claude में साइन इन नहीं है। आपकी रील रुकी हैं। आपका अपना Claude अकाउंट चाहिए, Pro या Max प्लान के साथ।',
      k: { claudeSignin: 'Claude का साइन इन पूरा नहीं हुआ। फिर कोशिश करें।', claudeLimit: 'आपके Claude अकाउंट की सीमा अभी पूरी हो गई है। बाद में कोशिश करें।', claudeQuiet: 'Claude ने जवाब नहीं दिया। इंटरनेट देखें, फिर कोशिश करें।',
        link: 'यह लिंक अब नहीं चलता। फ़ोन पर नया लिंक बनाएँ, या यहाँ साइन इन करें।', net: 'इंटरनेट नहीं है। इंटरनेट देखें, फिर कोशिश करें।', stopped: 'डाउनलोड रुक गया। इंटरनेट देखें, फिर कोशिश करें।', disk: 'इस Mac पर जगह कम है। कुछ फ़ाइलें हटाएँ, फिर कोशिश करें।', other: 'यह हिस्सा रुक गया। फिर कोशिश करें।' },
      noLoadH: 'पेज नहीं खुला', noLoadP: 'इंटरनेट देखें। हम खुद फिर कोशिश करेंगे।', srvH: 'सर्वर ने जवाब नहीं दिया', srvP: 'Create Viral Reels में अभी दिक्कत है। एक मिनट रुकें, फिर कोशिश करें।', noLoadS: 'इस विंडो में इंटरनेट न हो तब भी यह Mac अपना काम करता है।', setupB: 'इस Mac का सेटअप',
      parts: { 'Checking the server': 'सर्वर देख रहे हैं', 'The reel maker': 'रील बनाने वाला', 'First tools': 'पहले टूल', 'Video tools': 'वीडियो टूल', 'Video tools, part 2': 'वीडियो टूल, भाग 2', 'Claude': 'Claude', 'Reel maker': 'रील बनाने वाला', 'Reel maker, part 2': 'रील बनाने वाला, भाग 2', 'Templates': 'टेम्पलेट', 'Picture tools': 'तस्वीर टूल', 'Motion tools': 'मोशन टूल', 'Motion tools, part 2': 'मोशन टूल, भाग 2', 'Speech tools': 'बोली के टूल', 'Finishing': 'आख़िरी काम', 'Your Mac and your account': 'आपका Mac और अकाउंट', 'Waiting for your approval': 'आपकी मंज़ूरी का इंतज़ार', 'Connecting': 'जुड़ रहा है', 'Last parts': 'आख़िरी हिस्से', 'Check of the tools': 'टूल की जाँच', 'Start': 'शुरुआत', 'Free voice': 'मुफ़्त आवाज़' },
      /* the page with all steps (sign-in by hand) */
      head: { ready: ['यह Mac तैयार है', 'यह आपकी रील बनाता है। आप फ़ोन पर वापस जा सकते हैं।'], conn: ['यह Mac जुड़ा है', 'आपकी रील इसी Mac पर बनती हैं।'], off: ['यह Mac ऑफ़लाइन है', 'आपकी रील रुकी हैं। इस Mac का इंटरनेट देखें।'], first: ['इस Mac को तैयार करें', 'आपकी रील आपके अपने Mac पर बनती हैं। ऐप टूल लाता है और Mac को आपके अकाउंट से जोड़ता है।'] },
      badge: { pending: 'शुरू नहीं हुआ', running: 'चल रहा है', done: 'हो गया', failed: 'रुक गया', skipped: 'छोड़ा गया' }, opt: 'ज़रूरी नहीं',
      title: { signin: 'साइन इन करें', connect: 'यह Mac जोड़ें', tools: 'टूल लें', voice: 'मुफ़्त आवाज़ जोड़ें', claude: 'Claude में साइन इन करें', ready: 'तैयार' },
      detail: { signin: ['अपने Create Viral Reels अकाउंट में साइन इन करें।', 'आप साइन इन हैं।'], connect: ['एक क्लिक से यह Mac आपके अकाउंट से जुड़ जाता है।', 'यह Mac जुड़ा है।'], tools: ['यह Mac इन टूल से आपकी रील बनाता है।', 'टूल इस Mac पर हैं।'], voice: ['एक मुफ़्त आवाज़ जो इसी Mac पर चलती है, बिना अकाउंट के।', 'मुफ़्त आवाज़ इस Mac पर है।'], claude: ['Claude आपकी रील लिखता है। आपका अपना Claude अकाउंट चाहिए, Pro या Max प्लान के साथ। साइन इन ब्राउज़र में खुलता है।', 'Claude इस Mac पर जवाब देता है।'], ready: ['', 'यह Mac आपकी रील बनाता है। आप यह विंडो बंद कर सकते हैं।'] },
      get: 'डाउनलोड करें', approve: 'पैनल में मंज़ूरी दें', approveP: 'यह Mac जुड़ना चाहता है। देखें कि पैनल में यही कोड है, फिर मंज़ूरी दें।', skip: 'छोड़ें', allDone: 'सब हो गया', next: 'अगला काम: ', busy: 'तब तक आप Mac इस्तेमाल कर सकते हैं।', offline: 'ऑफ़लाइन', works: 'यह Mac अभी काम कर रहा है',
      upH: 'इस Mac के लिए अपडेट है', upP: 'ऐप नए टूल लाएगा। Mac जुड़ा रहेगा। चल रही रील अपडेट के बाद फिर शुरू होगी।', upBad: 'अपडेट पूरा नहीं हुआ। ', upB: 'अभी अपडेट करें', later: 'बाद में'
    }
  };
})();
