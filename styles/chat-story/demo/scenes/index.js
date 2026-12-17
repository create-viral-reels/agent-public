// Chat Story demo: a Hinglish chat with Maa (no voice; times in seconds)
import { scene } from '/blz/engine/index.js';
import * as ch from '/blz/styles/chat-story/kit.js';

export default [scene('chat', { from: 0 }, (s) => {
  const P = ch.phone(s, { name: 'Maa', avatar: 'M', status: 'online' });
  P.node.in(0.05, 'rise', { dist: 120, dur: 0.5 });
  ch.day(s, P, 0.25, 'Today');
  ch.typing(s, P, 0.45, 0.75);
  ch.say(s, P, 1.25, 'Beta, khana khaya? 🍛', { time: '8:41' });
  ch.say(s, P, 2.2, 'Haan maa, abhi *₹499* ka order kiya', { from: 'me', time: '8:42', read: 2.9 });
  ch.typing(s, P, 3.0, 0.8);
  ch.voice(s, P, 3.85, { dur: '0:08', play: 1.6 });
  ch.say(s, P, 5.25, '₹499?! Ghar aa jao, *dal chawal* bana diya', { time: '8:43', react: '😂' });
  ch.banner(s, 6.35, { title: 'Maa', text: 'sent a photo 📷', time: 'now', icon: 'image', until: 7.6 });
  ch.photo(s, P, 6.9, { icon: 'coffee', color: '#FFD08A', color2: '#F29A4A', caption: 'Garam garam ready hai 🍲' });
  ch.say(s, P, 8.1, 'Aa raha hoon! ❤️', { from: 'me', time: '8:44', read: 8.7 });
})];