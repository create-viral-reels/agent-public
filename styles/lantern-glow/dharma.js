// Dharma kit for The Dharma Gyan reels (user's custom add-on to Lantern Glow).
// Original flat drawings: Narad Muni (host), gods (respectful, haloed, calm), temples, dharma symbols,
// and Hindi info cards (belief/fact/myth badge, shloka card, temple map, term pop-up, do/don't, recap, teaser, poll).
// Rules: gods never speak casually, never appear next to a myth/cross mark; only Narad narrates in bubbles.
import { h, ui } from '/blz/engine/index.js';

let N = 0;
const uid = () => 'dk' + (N++);
// wrap an SVG string at a pixel width (keeps aspect ratio); gradient ids made unique per copy
function svgBox(src, w, vw, vh, cls) {
  const id = uid(); const el = h('div', { class: cls || 'dk-art' });
  el.innerHTML = src.replace(/\$ID/g, id);
  const hh = Math.round(w * vh / vw), sv = el.firstElementChild;
  sv.setAttribute('width', w); sv.setAttribute('height', hh);
  el.style.width = w + 'px'; el.style.height = hh + 'px';
  return el;
}
const GOLD = '#E9B85C', CREAM = '#FFF6E6', INK = '#2A1B10';
const HALO = `<circle cx="150" cy="140" r="128" fill="#E9B85C" opacity=".16"/><circle cx="150" cy="140" r="104" fill="none" stroke="#E9B85C" stroke-width="4" opacity=".6"/>
 <g stroke="#E9B85C" stroke-width="3" opacity=".35">${Array.from({ length: 16 }, (_, i) => { const a = i * Math.PI / 8; return `<line x1="${150 + Math.cos(a) * 110}" y1="${140 + Math.sin(a) * 110}" x2="${150 + Math.cos(a) * 126}" y2="${140 + Math.sin(a) * 126}"/>`; }).join('')}</g>`;
const SERENE_EYES = (y = 150, c = '#2B1B14') => `<path d="M112 ${y} q13 -10 26 0 M162 ${y} q13 -10 26 0" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round"/>`;
const SMILE = (y = 186) => `<path d="M136 ${y} q14 12 28 0" fill="none" stroke="#7A3320" stroke-width="4.5" stroke-linecap="round"/>`;
const NECKLACE = `<path d="M96 268 C120 312 180 312 204 268" fill="none" stroke="#E9B85C" stroke-width="7"/><circle cx="150" cy="300" r="9" fill="#D2382B" stroke="#E9B85C" stroke-width="3"/>`;
const MUKUT = (c = '#E9B85C') => `<path d="M100 92 L106 40 L124 64 L138 22 L150 50 L162 22 L176 64 L194 40 L200 92 Z" fill="${c}" stroke="#8A5A1E" stroke-width="3"/>
 <rect x="98" y="86" width="104" height="16" rx="6" fill="${c}" stroke="#8A5A1E" stroke-width="3"/><circle cx="150" cy="70" r="8" fill="#D2382B"/><circle cx="124" cy="80" r="5" fill="#3F8F5A"/><circle cx="176" cy="80" r="5" fill="#3F8F5A"/>`;
const VTILAK = (y = 104) => `<path d="M141 ${y} L144 ${y + 28} M159 ${y} L156 ${y + 28}" stroke="#FFF6E6" stroke-width="4.5" stroke-linecap="round"/><path d="M150 ${y + 6} L150 ${y + 30}" stroke="#D2382B" stroke-width="4.5" stroke-linecap="round"/>`;

const GODS = {
  vishnu: `<svg viewBox="0 0 300 360" xmlns="http://www.w3.org/2000/svg">${HALO}
   <g transform="translate(250 92)"><circle r="26" fill="none" stroke="#E9B85C" stroke-width="7"/><g stroke="#E9B85C" stroke-width="4">${Array.from({ length: 8 }, (_, i) => `<line x1="0" y1="0" x2="${Math.cos(i * Math.PI / 4) * 24}" y2="${Math.sin(i * Math.PI / 4) * 24}"/>`).join('')}</g></g>
   <path d="M30 360 C38 296 80 262 130 256 L170 256 C220 262 262 296 270 360 Z" fill="#F2C230" stroke="#8A5A1E" stroke-width="3"/>
   <path d="M86 270 C130 300 176 330 214 360 L254 360 C214 320 170 288 120 262 Z" fill="#E07A2E" opacity=".9"/>
   <rect x="128" y="214" width="44" height="50" rx="14" fill="#4A7BC8"/>
   <circle cx="150" cy="156" r="58" fill="#5288D6"/><ellipse cx="92" cy="162" rx="9" ry="13" fill="#4A7BC8"/><ellipse cx="208" cy="162" rx="9" ry="13" fill="#4A7BC8"/>
   <circle cx="92" cy="178" r="6" fill="#E9B85C"/><circle cx="208" cy="178" r="6" fill="#E9B85C"/>
   <path d="M94 150 C94 116 118 102 150 102 C182 102 206 116 206 150 C196 128 178 120 150 120 C122 120 104 128 94 150 Z" fill="#1E1A2E"/>
   ${MUKUT()}${VTILAK(118)}${SERENE_EYES(162, '#1E1A2E')}${SMILE(192)}${NECKLACE}</svg>`,
  shiva: `<svg viewBox="0 0 300 360" xmlns="http://www.w3.org/2000/svg">${HALO}
   <g transform="rotate(14 240 200)"><rect x="236" y="40" width="9" height="320" rx="4" fill="#8A8F98"/><path d="M240 40 L222 74 L228 74 L228 96 L252 96 L252 74 L258 74 Z M218 48 C214 70 222 86 236 90 M262 48 C266 70 258 86 244 90" fill="#C9CDD4" stroke="#6B7078" stroke-width="3"/></g>
   <path d="M30 360 C38 296 80 262 130 256 L170 256 C220 262 262 296 270 360 Z" fill="#8FB3D6" stroke="#4E6B8A" stroke-width="3"/>
   <path d="M60 330 C100 300 200 300 240 330 L250 360 L50 360 Z" fill="#B9884A" opacity=".85"/><g fill="#3A2A18" opacity=".6"><ellipse cx="90" cy="342" rx="10" ry="5"/><ellipse cx="150" cy="336" rx="12" ry="5"/><ellipse cx="210" cy="344" rx="10" ry="5"/></g>
   <rect x="128" y="214" width="44" height="50" rx="14" fill="#86AACC"/>
   <path d="M108 262 C120 290 180 290 192 262" fill="none" stroke="#3F8F5A" stroke-width="10" stroke-linecap="round"/><circle cx="196" cy="256" r="9" fill="#3F8F5A"/>
   <circle cx="150" cy="156" r="58" fill="#94B8DA"/><ellipse cx="92" cy="162" rx="9" ry="13" fill="#86AACC"/><ellipse cx="208" cy="162" rx="9" ry="13" fill="#86AACC"/>
   <path d="M92 156 C88 100 120 92 150 92 C180 92 212 100 208 156 C200 124 182 112 150 112 C118 112 100 124 92 156 Z" fill="#3B2616"/>
   <path d="M118 96 C112 50 132 26 150 24 C168 26 188 50 182 96 Z" fill="#3B2616"/><path d="M130 60 C140 52 160 52 170 60 M126 78 C140 70 160 70 174 78" stroke="#5A3B22" stroke-width="4" fill="none"/>
   <path d="M164 40 A16 16 0 1 0 178 62 A12 12 0 1 1 164 40 Z" fill="#FFF6E6"/>
   <path d="M126 122 H174 M128 130 H172 M130 138 H170" stroke="#FFF6E6" stroke-width="3.5" stroke-linecap="round"/><ellipse cx="150" cy="124" rx="4" ry="7" fill="#D2382B"/>
   ${SERENE_EYES(162, '#1E1A2E')}${SMILE(192)}
   <path d="M112 300 C130 322 170 322 188 300" fill="none" stroke="#6B3A1E" stroke-width="7" stroke-dasharray="1 11" stroke-linecap="round"/></svg>`,
  ganesh: `<svg viewBox="0 0 300 360" xmlns="http://www.w3.org/2000/svg">${HALO}
   <path d="M30 360 C38 296 80 262 130 256 L170 256 C220 262 262 296 270 360 Z" fill="#D2382B" stroke="#7A1E14" stroke-width="3"/>
   <path d="M86 270 C130 300 176 330 214 360 L254 360 C214 320 170 288 120 262 Z" fill="#F2C230" opacity=".9"/>
   <ellipse cx="78" cy="160" rx="46" ry="58" fill="#F0A06A" stroke="#C47A44" stroke-width="3"/><ellipse cx="222" cy="160" rx="46" ry="58" fill="#F0A06A" stroke="#C47A44" stroke-width="3"/>
   <ellipse cx="80" cy="160" rx="30" ry="40" fill="#E58A6B" opacity=".45"/><ellipse cx="220" cy="160" rx="30" ry="40" fill="#E58A6B" opacity=".45"/>
   <ellipse cx="150" cy="150" rx="66" ry="64" fill="#F5AE78"/>
   <path d="M150 176 C146 214 146 240 126 260 C114 272 98 268 98 256 C98 246 110 244 114 252" fill="none" stroke="#C47A44" stroke-width="30" stroke-linecap="round"/>
   <path d="M150 176 C146 214 146 240 126 260 C114 272 98 268 98 256 C98 246 110 244 114 252" fill="none" stroke="#F5AE78" stroke-width="24" stroke-linecap="round"/>
   <g stroke="#C47A44" stroke-width="2.5" opacity=".7"><path d="M138 206 H158 M138 222 H156 M134 238 H152"/></g>
   <path d="M170 194 C182 200 188 210 188 222" fill="none" stroke="#FFF6E6" stroke-width="9" stroke-linecap="round"/>
   <circle cx="232" cy="304" r="20" fill="#FFF6E6" stroke="#E9B85C" stroke-width="3"/><path d="M216 300 Q232 284 248 300" fill="none" stroke="#E9B85C" stroke-width="3"/>
   <path d="M110 150 q12 -10 24 0 M166 150 q12 -10 24 0" fill="none" stroke="#2B1B14" stroke-width="5" stroke-linecap="round"/>
   ${MUKUT()}<path d="M150 104 L150 134" stroke="#D2382B" stroke-width="6" stroke-linecap="round"/><path d="M138 112 H162" stroke="#FFF6E6" stroke-width="4" stroke-linecap="round"/>
   ${NECKLACE}</svg>`,
  krishna: `<svg viewBox="0 0 300 360" xmlns="http://www.w3.org/2000/svg">${HALO}
   <path d="M30 360 C38 296 80 262 130 256 L170 256 C220 262 262 296 270 360 Z" fill="#F2C230" stroke="#8A5A1E" stroke-width="3"/>
   <path d="M86 270 C130 300 176 330 214 360 L254 360 C214 320 170 288 120 262 Z" fill="#3F8F5A" opacity=".85"/>
   <rect x="128" y="214" width="44" height="50" rx="14" fill="#3F6FB8"/>
   <circle cx="150" cy="156" r="58" fill="#4A7BC8"/><ellipse cx="92" cy="162" rx="9" ry="13" fill="#3F6FB8"/><ellipse cx="208" cy="162" rx="9" ry="13" fill="#3F6FB8"/>
   <circle cx="92" cy="178" r="6" fill="#E9B85C"/><circle cx="208" cy="178" r="6" fill="#E9B85C"/>
   <path d="M90 160 C86 110 116 96 150 96 C184 96 214 110 210 160 C200 126 180 114 150 114 C120 114 100 126 90 160 Z" fill="#1E1A2E"/>
   <path d="M108 104 C110 80 130 70 150 70 C170 70 190 80 192 104 Z" fill="#E9B85C" stroke="#8A5A1E" stroke-width="3"/><circle cx="150" cy="90" r="7" fill="#D2382B"/>
   <g transform="translate(176 72) rotate(20)"><path d="M0 0 C-10 -30 -4 -62 10 -78 C24 -62 26 -30 0 0 Z" fill="#3F8F5A"/><ellipse cx="10" cy="-56" rx="10" ry="13" fill="#2F6FB8"/><ellipse cx="10" cy="-56" rx="5" ry="7" fill="#1E1A2E"/><ellipse cx="10" cy="-56" rx="12" ry="15" fill="none" stroke="#E9B85C" stroke-width="2"/></g>
   ${VTILAK(116)}${SERENE_EYES(162, '#1E1A2E')}${SMILE(192)}${NECKLACE}
   <rect x="60" y="300" width="190" height="11" rx="5" fill="#8A5A2B" transform="rotate(-12 150 306)"/><g fill="#5A3B22" transform="rotate(-12 150 306)"><circle cx="110" cy="305" r="2.5"/><circle cx="130" cy="305" r="2.5"/><circle cx="150" cy="305" r="2.5"/></g></svg>`,
  hanuman: `<svg viewBox="0 0 300 360" xmlns="http://www.w3.org/2000/svg">${HALO}
   <g transform="rotate(-24 70 220)"><rect x="64" y="150" width="12" height="200" rx="5" fill="#8A5A2B"/><ellipse cx="70" cy="140" rx="34" ry="40" fill="#E9B85C" stroke="#8A5A1E" stroke-width="3"/><path d="M42 132 H98 M44 150 H96" stroke="#B9893C" stroke-width="4"/></g>
   <path d="M30 360 C38 296 80 262 130 256 L170 256 C220 262 262 296 270 360 Z" fill="#E8892B" stroke="#7A3E12" stroke-width="3"/>
   <path d="M86 270 C130 300 176 330 214 360 L254 360 C214 320 170 288 120 262 Z" fill="#D2382B" opacity=".85"/>
   <rect x="128" y="214" width="44" height="50" rx="14" fill="#D9703A"/>
   <ellipse cx="88" cy="162" rx="14" ry="18" fill="#D9703A"/><ellipse cx="212" cy="162" rx="14" ry="18" fill="#D9703A"/>
   <circle cx="150" cy="154" r="60" fill="#E07A3E"/>
   <path d="M108 170 C108 206 128 222 150 222 C172 222 192 206 192 170 C182 158 118 158 108 170 Z" fill="#F4C08E"/>
   <path d="M114 150 C120 130 180 130 186 150 C176 144 124 144 114 150 Z" fill="#F4C08E"/>
   ${MUKUT()}<path d="M150 106 L150 134" stroke="#D2382B" stroke-width="7" stroke-linecap="round"/>
   <ellipse cx="128" cy="156" rx="10" ry="9" fill="#FFF6E6"/><ellipse cx="172" cy="156" rx="10" ry="9" fill="#FFF6E6"/><circle cx="129" cy="157" r="5.5" fill="#2B1B14"/><circle cx="171" cy="157" r="5.5" fill="#2B1B14"/>
   <path d="M136 196 q14 12 28 0" fill="none" stroke="#7A3320" stroke-width="4.5" stroke-linecap="round"/>${NECKLACE}</svg>`,
  lakshmi: `<svg viewBox="0 0 300 360" xmlns="http://www.w3.org/2000/svg">${HALO}
   <path d="M30 360 C38 296 80 262 130 256 L170 256 C220 262 262 296 270 360 Z" fill="#C8202F" stroke="#6E1018" stroke-width="3"/>
   <path d="M50 330 C110 300 190 300 250 330" fill="none" stroke="#E9B85C" stroke-width="8"/>
   <path d="M150 220 C120 230 96 250 86 280" fill="none" stroke="#E9B85C" stroke-width="6"/>
   <g transform="translate(228 300)"><path d="M0 0 C-18 -10 -22 -34 0 -48 C22 -34 18 -10 0 0 Z" fill="#F29BB2" stroke="#C25A78" stroke-width="2"/><path d="M0 0 C-30 -4 -38 -24 -26 -36 C-10 -26 -4 -12 0 0 Z M0 0 C30 -4 38 -24 26 -36 C10 -26 4 -12 0 0 Z" fill="#F7B8C8" stroke="#C25A78" stroke-width="2"/></g>
   <path d="M84 150 C80 230 96 270 120 280 L180 280 C204 270 220 230 216 150 Z" fill="#2B1B14"/>
   <rect x="130" y="210" width="40" height="50" rx="14" fill="#EDB58A"/>
   <circle cx="150" cy="156" r="56" fill="#F1BE94"/>
   <path d="M94 156 C92 112 120 100 150 100 C180 100 208 112 206 156 C198 128 180 118 150 118 C120 118 102 128 94 156 Z" fill="#2B1B14"/>
   ${MUKUT()}<circle cx="150" cy="124" r="6" fill="#D2382B"/><path d="M150 102 L150 116" stroke="#E9B85C" stroke-width="3"/>
   ${SERENE_EYES(158)}${SMILE(188)}<circle cx="168" cy="178" r="5" fill="none" stroke="#E9B85C" stroke-width="2.5"/>
   <circle cx="94" cy="178" r="7" fill="#E9B85C"/><circle cx="206" cy="178" r="7" fill="#E9B85C"/>${NECKLACE}</svg>`,
  durga: `<svg viewBox="0 0 300 360" xmlns="http://www.w3.org/2000/svg">${HALO}
   <g fill="#F1BE94" stroke="#C48A5E" stroke-width="2" opacity=".95"><path d="M70 250 C40 210 30 170 40 140 C50 136 56 140 58 150 C56 180 66 214 90 244 Z"/><path d="M230 250 C260 210 270 170 260 140 C250 136 244 140 242 150 C244 180 234 214 210 244 Z"/></g>
   <g transform="translate(44 128)"><rect x="-4" y="-80" width="8" height="120" rx="3" fill="#8A8F98"/><path d="M0 -84 L-14 -58 L-8 -58 L-8 -44 L8 -44 L8 -58 L14 -58 Z M-18 -76 C-20 -60 -14 -50 -4 -46 M18 -76 C20 -60 14 -50 4 -46" fill="#C9CDD4" stroke="#6B7078" stroke-width="2.5"/></g>
   <g transform="translate(256 126)"><circle r="20" fill="#F29BB2" stroke="#C25A78" stroke-width="2"/><circle r="8" fill="#F7D36B"/></g>
   <path d="M30 360 C38 296 80 262 130 256 L170 256 C220 262 262 296 270 360 Z" fill="#B3121F" stroke="#5E0A10" stroke-width="3"/>
   <path d="M50 330 C110 300 190 300 250 330" fill="none" stroke="#E9B85C" stroke-width="8"/>
   <path d="M84 150 C80 230 96 270 120 280 L180 280 C204 270 220 230 216 150 Z" fill="#2B1B14"/>
   <rect x="130" y="210" width="40" height="50" rx="14" fill="#EDB58A"/>
   <circle cx="150" cy="156" r="56" fill="#F1BE94"/>
   <path d="M94 156 C92 112 120 100 150 100 C180 100 208 112 206 156 C198 128 180 118 150 118 C120 118 102 128 94 156 Z" fill="#2B1B14"/>
   ${MUKUT()}<ellipse cx="150" cy="128" rx="4" ry="9" fill="#D2382B"/>
   <path d="M114 156 q13 -6 26 0 M160 156 q13 -6 26 0" fill="none" stroke="#2B1B14" stroke-width="5" stroke-linecap="round"/><circle cx="127" cy="160" r="4" fill="#2B1B14"/><circle cx="173" cy="160" r="4" fill="#2B1B14"/>
   ${SMILE(190)}<circle cx="94" cy="178" r="7" fill="#E9B85C"/><circle cx="206" cy="178" r="7" fill="#E9B85C"/>${NECKLACE}</svg>`,
};
const GOD_NAMES = { krishna: 'श्रीकृष्ण', vishnu: 'विष्णु', shiva: 'शिव', ganesh: 'गणेश', hanuman: 'हनुमान', lakshmi: 'लक्ष्मी', durga: 'दुर्गा' };
/** god('ganesh'|'shiva'|'vishnu'|'hanuman'|'lakshmi'|'durga', w, {name:true}) : a calm haloed bust, optional name plate */
export function god(name, w = 260, o = {}) {
  const art = svgBox(GODS[name], w, 300, 360, 'dk-god');
  art.style.filter = 'drop-shadow(0 16px 30px rgba(233,184,92,.30))';
  if (!o.name) return art;
  const wrap = h('div', { class: 'dk-godwrap', style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' } }, art,
    h('div', { text: o.label || GOD_NAMES[name], style: { font: `800 ${Math.max(28, Math.round(w / 7.5))}px Nunito, sans-serif`, color: CREAM, background: 'rgba(59,42,69,.85)', border: '2px solid rgba(233,184,92,.6)', padding: '4px 18px', borderRadius: '999px' } }));
  return wrap;
}
export const GOD_LIST = Object.keys(GODS);


// ---- Rakshasa (राक्षस): an original cartoon demon for "bad forces" beats; scary-funny, never gory ----
const RAKSHASA = `<svg viewBox="0 0 300 360" xmlns="http://www.w3.org/2000/svg">
 <circle cx="150" cy="150" r="130" fill="#8A1E2E" opacity=".22"/>
 <path d="M96 92 C74 70 66 40 72 12 C88 38 104 58 120 74 Z" fill="#EDE2C8" stroke="#6B5A3A" stroke-width="3"/>
 <path d="M204 92 C226 70 234 40 228 12 C212 38 196 58 180 74 Z" fill="#EDE2C8" stroke="#6B5A3A" stroke-width="3"/>
 <path d="M60 170 C40 120 70 70 110 64 C120 50 180 50 190 64 C230 70 260 120 240 170 C250 130 220 92 150 90 C80 92 50 130 60 170 Z" fill="#1B1420"/>
 <path d="M30 360 C38 296 80 262 130 256 L170 256 C220 262 262 296 270 360 Z" fill="#3B2A45" stroke="#1B1420" stroke-width="3"/>
 <g fill="#E9B85C"><circle cx="110" cy="300" r="10"/><circle cx="150" cy="310" r="12"/><circle cx="190" cy="300" r="10"/></g>
 <path d="M100 290 C130 312 170 312 200 290" fill="none" stroke="#E9B85C" stroke-width="5"/>
 <rect x="124" y="210" width="52" height="56" rx="16" fill="#3E7A5A"/>
 <ellipse cx="82" cy="160" rx="16" ry="22" fill="#3E7A5A"/><ellipse cx="218" cy="160" rx="16" ry="22" fill="#3E7A5A"/>
 <circle cx="78" cy="184" r="9" fill="none" stroke="#E9B85C" stroke-width="5"/><circle cx="222" cy="184" r="9" fill="none" stroke="#E9B85C" stroke-width="5"/>
 <ellipse cx="150" cy="160" rx="68" ry="66" fill="#4E9470"/>
 <path d="M96 136 L136 150 M204 136 L164 150" stroke="#1B1420" stroke-width="9" stroke-linecap="round"/>
 <ellipse cx="122" cy="160" rx="14" ry="11" fill="#F7D36B"/><ellipse cx="178" cy="160" rx="14" ry="11" fill="#F7D36B"/>
 <circle cx="124" cy="162" r="6" fill="#1B1420"/><circle cx="176" cy="162" r="6" fill="#1B1420"/>
 <path d="M142 178 C146 188 154 188 158 178" fill="none" stroke="#2C5A40" stroke-width="5" stroke-linecap="round"/>
 <path d="M112 200 C130 222 170 222 188 200 C176 212 124 212 112 200 Z" fill="#5A1420"/>
 <path d="M124 204 L130 222 L136 206 Z M176 204 L170 222 L164 206 Z" fill="#FFF6E6"/>
 <path d="M116 112 C130 104 170 104 184 112" fill="none" stroke="#2C5A40" stroke-width="4" opacity=".6"/></svg>`;
/** rakshasa(w) : an original cartoon demon (green skin, horns, fangs, gold earrings) */
export function rakshasa(w = 260, o = {}) {
  const art = svgBox(RAKSHASA, w, 300, 360, 'dk-rakshasa'); art.style.filter = 'drop-shadow(0 16px 30px rgba(138,30,46,.45))';
  if (!o.name) return art;
  return h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' } }, art,
    h('div', { text: o.label || 'राक्षस', style: { font: `800 ${Math.max(28, Math.round(w / 7.5))}px Nunito, sans-serif`, color: CREAM, background: 'rgba(90,20,32,.9)', border: '2px solid rgba(229,72,77,.7)', padding: '4px 18px', borderRadius: '999px' } }));
}
/** flee(s, node, at, {x, dir, dist}) (x = the node's current x) : the demon shudders, then is blown away (sound ripples push him off) */
export function flee(s, node, at, o = {}) {
  const dir = o.dir ?? 1, dist = o.dist ?? 700;
  const sh = o.shake ?? 0.3, mv = o.dur ?? 0.55;
  node.shake(at, { dur: sh, amp: 12 });
  const to = { x: (o.x ?? 540) + dir * dist, rotate: dir * 30, scale: 0.45, opacity: 0, blur: 8 }; if (o.y != null) to.y = o.y - 260;
  node.to(cue(at, sh), to, { dur: mv, ease: 'in-quad' });
  s.sfx(cue(at, sh), 'whoosh', { gain: 0.5 });
  return node;
}

// ---- Narad Muni (host) ----
const NARAD = `<svg viewBox="0 0 360 470" xmlns="http://www.w3.org/2000/svg">
 <circle cx="180" cy="200" r="118" fill="#E9B85C" opacity=".18"/><circle cx="180" cy="200" r="96" fill="none" stroke="#E9B85C" stroke-width="4" opacity=".55"/>
 <g transform="rotate(-28 180 260)"><rect x="172" y="20" width="16" height="470" rx="8" fill="#8A5A2B" stroke="#4A2E18" stroke-width="3"/>
  <circle cx="180" cy="40" r="34" fill="#B8742F" stroke="#4A2E18" stroke-width="3"/><circle cx="180" cy="430" r="58" fill="#B8742F" stroke="#4A2E18" stroke-width="3"/>
  <g stroke="#F1E6CC" stroke-width="1.5" opacity=".8"><line x1="177" y1="60" x2="177" y2="400"/><line x1="183" y1="60" x2="183" y2="400"/></g>
  <g fill="#E9B85C"><rect x="168" y="120" width="24" height="5"/><rect x="168" y="170" width="24" height="5"/><rect x="168" y="220" width="24" height="5"/></g></g>
 <path d="M40 470 C46 390 86 338 150 322 L210 322 C274 338 314 390 320 470 Z" fill="#E8892B" stroke="#7A3E12" stroke-width="3"/>
 <path d="M112 334 C170 380 214 420 252 470 L300 470 C262 410 214 362 160 326 Z" fill="#F1E6CC" opacity=".92"/>
 <rect x="160" y="268" width="40" height="62" rx="14" fill="#E3A97A"/>
 <path d="M126 336 C150 400 210 400 234 336" fill="none" stroke="#6B3A1E" stroke-width="7" stroke-dasharray="1 11" stroke-linecap="round"/>
 <ellipse cx="116" cy="214" rx="11" ry="16" fill="#E3A97A"/><ellipse cx="244" cy="214" rx="11" ry="16" fill="#E3A97A"/>
 <circle cx="180" cy="206" r="64" fill="#EDB58A"/>
 <path d="M118 196 C118 150 146 136 180 136 C214 136 242 150 242 196 C232 170 212 160 180 160 C148 160 128 170 118 196 Z" fill="#2B1B14"/>
 <ellipse cx="180" cy="112" rx="32" ry="28" fill="#2B1B14"/>
 <g fill="#F7D36B" stroke="#C98A1C" stroke-width="1.5"><circle cx="150" cy="122" r="6"/><circle cx="160" cy="136" r="6"/><circle cx="180" cy="141" r="6"/><circle cx="200" cy="136" r="6"/><circle cx="210" cy="122" r="6"/></g>
 <path d="M168 150 L172 182 M192 150 L188 182" stroke="#FFF6E6" stroke-width="5" stroke-linecap="round"/><path d="M180 160 L180 184" stroke="#D2382B" stroke-width="5" stroke-linecap="round"/>
 <path d="M146 208 q12 -10 24 0 M190 208 q12 -10 24 0" fill="none" stroke="#2B1B14" stroke-width="5" stroke-linecap="round"/>
 <circle cx="146" cy="232" r="9" fill="#E58A6B" opacity=".45"/><circle cx="214" cy="232" r="9" fill="#E58A6B" opacity=".45"/>
 <path d="M160 238 q20 18 40 0" fill="none" stroke="#7A3320" stroke-width="5" stroke-linecap="round"/>
 <circle cx="252" cy="356" r="22" fill="#EDB58A" stroke="#B9784C" stroke-width="2"/></svg>`;
export function narad(w = 340) { const el = svgBox(NARAD, w, 360, 470, 'dk-narad'); el.style.filter = 'drop-shadow(0 18px 30px rgba(0,0,0,.45))'; return el; }
/** host(s, says): Narad bottom-left for the whole reel + speech bubbles [[at, until|null, text], ...] */
export function host(s, says = [], o = {}) {
  const n = s.add(narad(o.w ?? 340), { x: o.x ?? 210, y: o.y ?? 1570, z: 9 }).origin('50% 100%').in(o.at ?? 's+0.1', 'rise', { dist: 140, dur: 0.6 }).idle('sway', { angle: 2, period: 3.2 });
  says.forEach(([a, b, txt]) => { const bb = s.add(ui.bubble(txt, { tail: 'left', tone: 'light' }), { x: o.bx ?? 610, y: o.by ?? 1440, z: 9 }).in(a, 'pop', { sfx: 'pop' }); if (b) bb.out(b, 'pop-out'); });
  return n;
}

// ---- temples ----
const NAGARA = `<svg viewBox="0 0 400 420" xmlns="http://www.w3.org/2000/svg">
 <defs><linearGradient id="$IDs" x1="0" x2="1"><stop offset="0" stop-color="#7A4A2A"/><stop offset=".45" stop-color="#C98A4B"/><stop offset="1" stop-color="#6B3F22"/></linearGradient></defs>
 <path d="M196 20 L204 20 L204 6 L232 14 L204 22 Z" fill="#E07A2E"/><line x1="200" y1="6" x2="200" y2="40" stroke="#5A3B22" stroke-width="3"/>
 <path d="M200 40 C188 40 184 52 200 56 C216 52 212 40 200 40 Z" fill="#E9B85C"/><ellipse cx="200" cy="64" rx="34" ry="10" fill="#B9884A" stroke="#6B3F22" stroke-width="3"/>
 <path d="M200 70 C150 70 128 160 118 290 L282 290 C272 160 250 70 200 70 Z" fill="url(#$IDs)" stroke="#5A3420" stroke-width="3"/>
 <g stroke="#5A3420" stroke-width="2.5" opacity=".7" fill="none"><path d="M160 120 C150 180 142 230 138 290"/><path d="M240 120 C250 180 258 230 262 290"/><path d="M140 150 H260 M134 200 H266 M128 250 H272"/></g>
 <path d="M60 290 C60 230 92 206 120 206 L132 290 Z M340 290 C340 230 308 206 280 206 L268 290 Z" fill="#A66E3C" stroke="#5A3420" stroke-width="3"/>
 <rect x="40" y="288" width="320" height="70" fill="#B9844A" stroke="#5A3420" stroke-width="3"/>
 <g fill="#5A3420" opacity=".55"><rect x="70" y="304" width="30" height="40" rx="12"/><rect x="300" y="304" width="30" height="40" rx="12"/></g>
 <path d="M172 358 V312 C172 296 228 296 228 312 V358 Z" fill="#F7C46A"/><path d="M172 358 V312 C172 296 228 296 228 312 V358 Z" fill="#FFE29A" opacity=".55"/>
 <rect x="20" y="356" width="360" height="22" fill="#8A5A2B"/><rect x="0" y="376" width="400" height="22" fill="#6B4630"/></svg>`;
const DRAVIDA = `<svg viewBox="0 0 400 420" xmlns="http://www.w3.org/2000/svg">
 <g stroke="#5A3420" stroke-width="3"><path d="M150 30 H250 C250 30 262 46 262 58 H138 C138 46 150 30 150 30 Z" fill="#C98A4B"/>
 <g fill="#E9B85C"><circle cx="170" cy="24" r="7"/><circle cx="200" cy="20" r="8"/><circle cx="230" cy="24" r="7"/></g>
 <path d="M138 58 H262 L274 110 H126 Z" fill="#B97D44"/><path d="M126 110 H274 L288 168 H112 Z" fill="#C98A4B"/><path d="M112 168 H288 L302 228 H98 Z" fill="#B97D44"/><path d="M98 228 H302 L318 292 H82 Z" fill="#C98A4B"/></g>
 <g fill="#5A3420" opacity=".55">${[[150, 70], [180, 70], [210, 70], [240, 70], [140, 124], [170, 124], [200, 124], [230, 124], [260, 124], [128, 182], [160, 182], [192, 182], [224, 182], [256, 182], [118, 242], [152, 242], [186, 242], [220, 242], [254, 242]].map(([x, y]) => `<rect x="${x - 6}" y="${y}" width="12" height="26" rx="5"/>`).join('')}</g>
 <rect x="60" y="290" width="280" height="70" fill="#B9844A" stroke="#5A3420" stroke-width="3"/>
 <path d="M168 360 V314 C168 296 232 296 232 314 V360 Z" fill="#F7C46A"/><path d="M168 360 V314 C168 296 232 296 232 314 V360 Z" fill="#FFE29A" opacity=".55"/>
 <rect x="20" y="356" width="360" height="22" fill="#8A5A2B"/><rect x="0" y="376" width="400" height="22" fill="#6B4630"/></svg>`;
/** temple('nagara'|'dravida', w) : a warm sandstone temple with a lit doorway */
export function temple(kind = 'nagara', w = 420) { const el = svgBox(kind === 'dravida' ? DRAVIDA : NAGARA, w, 400, 420, 'dk-temple'); el.style.filter = 'drop-shadow(0 0 40px rgba(247,196,106,.25))'; return el; }

// ---- symbols ----
const SYM = {
  om: null,
  swastik: `<svg viewBox="0 0 100 100"><g fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"><path d="M50 14 V86 M14 50 H86 M50 14 H80 M86 50 V80 M50 86 H20 M14 50 V20"/></g><g fill="currentColor"><circle cx="32" cy="32" r="6"/><circle cx="68" cy="32" r="6"/><circle cx="32" cy="68" r="6"/><circle cx="68" cy="68" r="6"/></g></svg>`,
  kalash: `<svg viewBox="0 0 100 100"><g fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"><path d="M30 40 C14 54 18 84 34 90 H66 C82 84 86 54 70 40 Z"/><path d="M34 40 H66 L62 32 H38 Z"/><path d="M36 32 C30 22 38 16 44 24 M64 32 C70 22 62 16 56 24 M50 30 C46 18 54 12 50 8"/><path d="M30 62 H70"/></g><circle cx="50" cy="24" r="8" fill="currentColor"/></svg>`,
  diya: `<svg viewBox="0 0 100 100"><path d="M50 12 C40 30 42 44 50 48 C58 44 60 30 50 12 Z" fill="#F7C46A"/><path d="M50 26 C46 34 47 42 50 44 C53 42 54 34 50 26 Z" fill="#FFF1C9"/><path d="M12 58 C20 78 80 78 88 58 Z" fill="none" stroke="currentColor" stroke-width="6" stroke-linejoin="round"/><path d="M84 58 L96 52" stroke="currentColor" stroke-width="6" stroke-linecap="round"/></svg>`,
  shankh: `<svg viewBox="0 0 100 100"><g fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 70 C14 44 34 18 62 20 C84 22 92 44 80 60 C70 74 46 84 20 70 Z"/><path d="M62 20 C70 32 70 46 60 54 C52 60 40 58 38 48 C36 40 44 34 50 38"/><path d="M20 70 L10 84 M30 76 L26 90"/></g></svg>`,
  kamal: `<svg viewBox="0 0 100 100"><g fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"><path d="M50 18 C38 36 38 58 50 72 C62 58 62 36 50 18 Z"/><path d="M50 72 C34 66 20 50 20 32 C34 36 44 50 50 72 Z M50 72 C66 66 80 50 80 32 C66 36 56 50 50 72 Z"/><path d="M50 72 C30 76 14 70 8 58 M50 72 C70 76 86 70 92 58"/><path d="M26 86 H74"/></g></svg>`,
  trishul: `<svg viewBox="0 0 100 100"><g fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M50 10 V94"/><path d="M50 10 L42 24 H58 Z" fill="currentColor"/><path d="M22 18 C20 40 30 52 50 54 C70 52 80 40 78 18"/><path d="M40 70 H60"/></g></svg>`,
  moon: `<svg viewBox="0 0 100 100"><path d="M66 14 A38 38 0 1 0 86 66 A30 30 0 1 1 66 14 Z" fill="none" stroke="currentColor" stroke-width="6" stroke-linejoin="round"/><g fill="currentColor"><circle cx="72" cy="30" r="3"/><circle cx="84" cy="44" r="2.5"/></g></svg>`,
  tilak: `<svg viewBox="0 0 100 100"><path d="M30 14 L40 74 C42 84 58 84 60 74 L70 14" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><path d="M50 30 L50 70" stroke="#D2382B" stroke-width="9" stroke-linecap="round"/></svg>`,
  lungs: `<svg viewBox="0 0 100 100"><g fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M50 10 V44 M50 44 C46 50 40 52 36 52 M50 44 C54 50 60 52 64 52"/><path d="M38 30 C20 34 12 58 14 80 C16 90 30 92 40 84 C44 72 44 46 38 30 Z"/><path d="M62 30 C80 34 88 58 86 80 C84 90 70 92 60 84 C56 72 56 46 62 30 Z"/></g></svg>`,
  ghanti: `<svg viewBox="0 0 100 100"><g fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"><path d="M50 8 V20"/><path d="M50 20 C34 20 30 34 29 52 C28 66 24 74 16 80 H84 C76 74 72 66 71 52 C70 34 66 20 50 20 Z"/><path d="M50 80 V90"/></g><circle cx="50" cy="92" r="5" fill="currentColor"/></svg>`,
};
/** symbol('om'|'swastik'|'kalash'|'diya'|'shankh'|'kamal'|'trishul'|'ghanti', size, color) */
export function symbol(name, size = 120, color = GOLD) {
  if (name === 'om') return h('div', { text: 'ॐ', style: { font: `700 ${Math.round(size * 0.9)}px "Noto Sans Devanagari", sans-serif`, color, lineHeight: 1, width: size + 'px', textAlign: 'center', textShadow: `0 0 ${Math.round(size / 5)}px rgba(233,184,92,.55)` } });
  const el = h('div', { style: { width: size + 'px', height: size + 'px', color } }); el.innerHTML = SYM[name]; const sv = el.firstElementChild; sv.setAttribute('width', size); sv.setAttribute('height', size); return el;
}
/** symTile(name, label) : a plum tile with a gold symbol and an optional Hindi label */
export function symTile(name, label, o = {}) {
  return h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', padding: '22px 26px', borderRadius: '30px', background: o.bg || 'rgba(59,42,69,.88)', border: '2px solid rgba(233,184,92,.45)', boxShadow: '0 18px 40px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,246,230,.12)' } },
    symbol(name, o.size ?? 110), label && h('div', { text: label, style: { font: '800 34px Nunito, sans-serif', color: CREAM } }));
}
/** pattern(s, names) : faint dharma symbols drifting behind everything (call in an under-layer scene) */
export function pattern(s, names = ['om', 'kalash', 'diya', 'kamal', 'swastik', 'shankh'], o = {}) {
  const spots = [[120, 260], [930, 330], [180, 760], [950, 880], [110, 1300], [960, 1420], [520, 1800], [880, 1760], [300, 1040], [760, 600]];
  spots.forEach(([x, y], i) => { const w = h('div', { style: { opacity: String(o.opacity ?? 0.09) } }, symbol(names[i % names.length], 110, GOLD)); s.add(w, { x, y, z: 0, rotate: (i % 3 - 1) * 8 }).idle('float', { amp: 10, period: 5 + i % 4 }); });
}
/** mandala(size) : a gold mandala (use .rotate tween to spin, draw-in with scale) */
export function mandala(size = 760) {
  const petals = (n, r1, r2, wdt) => Array.from({ length: n }, (_, i) => `<path d="M0 ${-r1} C${wdt} ${-(r1 + r2) / 2} ${wdt} ${-r2} 0 ${-r2} C${-wdt} ${-r2} ${-wdt} ${-(r1 + r2) / 2} 0 ${-r1} Z" transform="rotate(${i * 360 / n})"/>`).join('');
  const el = h('div', { class: 'dk-mandala' });
  el.innerHTML = `<svg viewBox="-200 -200 400 400" width="${size}" height="${size}"><g fill="none" stroke="#E9B85C" stroke-width="2.2" opacity=".9">
   <circle r="190"/><circle r="176" stroke-dasharray="2 8"/><g>${petals(24, 120, 172, 16)}</g><circle r="118"/><g>${petals(16, 70, 116, 18)}</g><circle r="68"/><g>${petals(8, 30, 66, 14)}</g><circle r="28"/></g></svg>`;
  el.style.width = el.style.height = size + 'px'; el.style.filter = 'drop-shadow(0 0 24px rgba(233,184,92,.35))';
  return el;
}

// ---- info cards (Hindi) ----
const card = (kids, o = {}) => h('div', { style: { width: (o.w ?? 860) + 'px', boxSizing: 'border-box', padding: o.pad || '34px 40px', borderRadius: '34px', background: o.bg || 'linear-gradient(180deg,#FFF6E6,#F1E6CC)', color: INK, border: '3px solid ' + (o.border || '#E9B85C'), boxShadow: '0 30px 60px rgba(0,0,0,.40), inset 0 1px 0 #fff', fontFamily: 'Nunito, sans-serif', ...o.style } }, ...kids);
const kicker = (t, c = '#9A5B1E') => h('div', { text: t, style: { font: '900 32px Nunito, sans-serif', color: c, marginBottom: '12px' } });

const BADGE = { belief: ['🙏', 'मान्यता', '#E9B85C', '#3B2A45'], fact: ['✓', 'तथ्य', '#5FBF7A', '#16301F'], myth: ['✗', 'मिथक', '#E5484D', '#3A1416'], tradition: ['ॐ', 'परंपरा', '#E9B85C', '#3B2A45'] };
/** badge('belief'|'fact'|'myth'|'tradition', note) : the channel's honesty badge (मान्यता / तथ्य / मिथक / परंपरा) */
export function badge(kind = 'belief', note) {
  const [ic, t, c, bg] = BADGE[kind];
  return h('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '12px', padding: '10px 24px 10px 12px', borderRadius: '999px', background: bg, border: `3px solid ${c}`, boxShadow: '0 10px 26px rgba(0,0,0,.35)', font: '900 36px Nunito, sans-serif', color: CREAM } },
    h('span', { text: kind === 'belief' ? '' : ic, style: { width: '50px', height: '50px', borderRadius: '50%', background: c, color: bg, display: 'grid', placeItems: 'center', font: '900 32px "Noto Sans Devanagari", Nunito, sans-serif' } }, kind === 'belief' ? symbol('diya', 40, bg) : null),
    h('span', { text: t }), note && h('span', { text: '· ' + note, style: { font: '700 28px Nunito, sans-serif', opacity: .8 } }));
}
/** shloka(lines[], meaning, source) : a sacred-text card. Only name a source that was verified. */
export function shloka(lines, meaning, source, o = {}) {
  return card([kicker(o.title || 'मंत्र', '#B3121F'),
    ...lines.map(l => h('div', { text: l, style: { font: '800 52px "Noto Sans Devanagari", Nunito, sans-serif', lineHeight: 1.35, color: '#5A1E10', textAlign: 'center' } })),
    meaning && h('div', { style: { margin: '20px 0 0', paddingTop: '18px', borderTop: '2px dashed rgba(154,91,30,.45)', font: '700 36px Nunito, sans-serif', lineHeight: 1.35, textAlign: 'center' } }, h('span', { text: 'अर्थ: ', style: { color: '#9A5B1E', fontWeight: 900 } }), meaning),
    source && h('div', { text: 'स्रोत: ' + source, style: { marginTop: '16px', font: '700 26px Nunito, sans-serif', opacity: .65, textAlign: 'center' } })], { border: '#B3121F', ...o });
}
/** term(word, meaning) : a Hindi word pop-up */
export function term(word, meaning) {
  return h('div', { style: { maxWidth: '860px', display: 'inline-flex', flexWrap: 'wrap', justifyContent: 'center', gap: '4px 12px', padding: '14px 28px', borderRadius: '22px', background: 'rgba(59,42,69,.92)', border: '2px solid rgba(233,184,92,.6)', boxShadow: '0 14px 30px rgba(0,0,0,.35)', font: '700 36px Nunito, sans-serif', color: CREAM } },
    h('span', { text: word, style: { color: GOLD, fontWeight: 900 } }), h('span', { text: '= ' + meaning }));
}
/** templeMap(stops) : a top view of a mandir with numbered stops; returns {el, stops:[el...], path} */
export function templeMap(stops = ['प्रवेश', 'घंटी', 'मंडप', 'गर्भगृह']) {
  const W = 760, H = 820; const el = h('div', { style: { position: 'relative', width: W + 'px', height: H + 'px' } });
  const ys = stops.map((_, i) => H - 110 - i * ((H - 220) / (stops.length - 1)));
  const svgEl = h('div', { style: { position: 'absolute', inset: 0 } });
  svgEl.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect x="90" y="40" width="${W - 180}" height="${H - 80}" rx="40" fill="rgba(74,48,32,.55)" stroke="#E9B85C" stroke-width="4" stroke-dasharray="14 10"/>
   <rect x="${W / 2 - 120}" y="70" width="240" height="170" rx="24" fill="rgba(233,184,92,.14)" stroke="#E9B85C" stroke-width="3"/>
   <path class="dk-path" d="M${W / 2} ${ys[0]} L${W / 2} ${ys[ys.length - 1]}" stroke="#F7C46A" stroke-width="8" stroke-linecap="round" stroke-dasharray="2 22" fill="none"/></svg>`;
  el.appendChild(svgEl);
  const stopEls = stops.map((t, i) => { const s = h('div', { style: { position: 'absolute', left: (W / 2 - 34) + 'px', top: (ys[i] - 34) + 'px', display: 'flex', alignItems: 'center', gap: '18px' } },
    h('div', { text: String(i + 1), style: { width: '68px', height: '68px', borderRadius: '50%', display: 'grid', placeItems: 'center', background: '#E9B85C', color: INK, font: '900 36px Nunito, sans-serif', boxShadow: '0 0 0 6px rgba(233,184,92,.25)' } }),
    h('div', { text: t, style: { font: '900 42px Nunito, sans-serif', color: CREAM, textShadow: '0 2px 10px rgba(0,0,0,.6)' } })); el.appendChild(s); return s; });
  return { el, stops: stopEls };
}
/** doDont(dos[], donts[]) : करें / न करें card */
export function doDont(dos = [], donts = []) {
  const col = (title, items, c, ic) => h('div', { style: { flex: 1, display: 'flex', flexDirection: 'column', gap: '14px' } },
    h('div', { text: title, style: { font: '900 40px Nunito, sans-serif', color: c } }),
    ...items.map(t => h('div', { style: { display: 'flex', gap: '12px', alignItems: 'flex-start', font: '700 34px Nunito, sans-serif', lineHeight: 1.3 } }, h('span', { text: ic, style: { color: c, fontWeight: 900 } }), h('span', { text: t }))));
  return card([h('div', { style: { display: 'flex', gap: '30px' } }, col('करें', dos, '#2F8A4E', '✓'), h('div', { style: { width: '2px', background: 'rgba(154,91,30,.3)' } }), col('न करें', donts, '#C2262E', '✗'))], { w: 900 });
}
/** recap(items[]) : याद रखो card */
export function recap(items = [], title = 'याद रखो') {
  return card([kicker(title), ...items.map(t => h('div', { style: { display: 'flex', gap: '14px', alignItems: 'flex-start', font: '800 38px Nunito, sans-serif', lineHeight: 1.3, margin: '10px 0' } },
    h('span', { text: '✓', style: { color: '#2F8A4E', fontWeight: 900 } }), h('span', { text: t })))], { w: 880 });
}
/** teaser(text, sym) : अगले भाग में card */
export function teaser(text, sym = 'shankh', title = 'अगले भाग में') {
  return h('div', { style: { width: '860px', boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: '28px', padding: '32px 36px', borderRadius: '34px', background: 'linear-gradient(180deg,#3B2A45,#2A1F33)', border: '3px solid #E9B85C', boxShadow: '0 30px 60px rgba(0,0,0,.45)' } },
    symbol(sym, 140), h('div', {}, h('div', { text: title, style: { font: '900 32px Nunito, sans-serif', color: GOLD, marginBottom: '8px' } }), h('div', { text, style: { font: '900 48px Nunito, sans-serif', color: CREAM, lineHeight: 1.25 } })));
}
/** poll(question, options[]) : comment-poll card */
export function poll(question, options = ['1', '2', '3', '4']) {
  return h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '18px' } },
    h('div', { text: question, style: { font: '900 44px Nunito, sans-serif', color: CREAM, textAlign: 'center', textShadow: '0 2px 12px rgba(0,0,0,.5)' } }),
    h('div', { style: { display: 'flex', gap: '18px' } }, ...options.map(t => h('div', { text: t, style: { minWidth: '96px', padding: '14px 22px', textAlign: 'center', borderRadius: '22px', background: 'linear-gradient(180deg,#F6C870,#E2A84C)', color: INK, font: '900 44px Nunito, sans-serif', boxShadow: '0 10px 24px rgba(0,0,0,.35)' } }))),
    h('div', { text: 'कमेंट में बताओ 👇', style: { font: '800 32px Nunito, sans-serif', color: GOLD } }));
}


// ---- shankh (hero), ocean waves, research card ----
const CONCH = `<svg viewBox="0 0 240 320" xmlns="http://www.w3.org/2000/svg">
 <defs><linearGradient id="$IDc" x1="0" x2="1"><stop offset="0" stop-color="#D9B48A"/><stop offset=".35" stop-color="#FFF8EC"/><stop offset=".7" stop-color="#F3DFC4"/><stop offset="1" stop-color="#C99A6A"/></linearGradient>
 <linearGradient id="$IDm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F7B9A6"/><stop offset="1" stop-color="#E07A66"/></linearGradient></defs>
 <path d="M120 8 C132 8 140 20 140 30 C156 34 168 48 170 62 C190 70 204 92 206 118 C210 160 196 200 172 236 C156 260 140 284 128 312 C124 318 116 318 114 310 C104 282 86 256 70 232 C44 196 30 160 34 118 C36 92 50 70 70 62 C72 48 84 34 100 30 C100 20 108 8 120 8 Z" fill="url(#$IDc)" stroke="#7A4A26" stroke-width="4" stroke-linejoin="round"/>
 <g fill="none" stroke="#9A6A3E" stroke-width="3.5" stroke-linecap="round"><path d="M100 30 C112 36 128 36 140 30"/><path d="M70 62 C96 74 144 74 170 62"/><path d="M50 92 C90 110 150 110 192 92"/></g>
 <g fill="#9A6A3E"><circle cx="86" cy="50" r="4"/><circle cx="120" cy="44" r="4"/><circle cx="154" cy="50" r="4"/><circle cx="64" cy="80" r="4"/><circle cx="120" cy="80" r="4"/><circle cx="176" cy="80" r="4"/></g>
 <path d="M150 118 C178 128 186 168 172 206 C160 238 142 266 128 300 C128 262 126 214 124 176 C122 144 130 114 150 118 Z" fill="url(#$IDm)" stroke="#B5584A" stroke-width="3"/>
 <path d="M150 118 C138 160 132 210 128 300" fill="none" stroke="#FFF1E6" stroke-width="3" opacity=".7"/>
 <g fill="none" stroke="#B98A5E" stroke-width="2.5" opacity=".7"><path d="M66 130 C70 170 86 210 104 240"/><path d="M90 120 C94 170 104 220 116 270"/></g>
 <path d="M42 150 C80 166 160 168 200 150" fill="none" stroke="#E9B85C" stroke-width="6"/><g fill="#D2382B"><circle cx="80" cy="161" r="5"/><circle cx="120" cy="165" r="5"/><circle cx="160" cy="161" r="5"/></g></svg>`;
/** conch(w) : a detailed cream-and-coral shankh with a gold band */
export function conch(w = 380) { const el = svgBox(CONCH, Math.round(w * 0.75), 240, 320, 'dk-conch'); el.style.filter = 'drop-shadow(0 24px 40px rgba(247,196,106,.35))'; return el; }
/** waves(w) : layered ocean waves (samudra) */
export function waves(w = 1080) {
  const el = h('div', { style: { width: w + 'px', height: Math.round(w * 0.36) + 'px' } });
  el.innerHTML = `<svg viewBox="0 0 1080 390" width="${w}" height="${Math.round(w * 0.36)}"><path d="M0 120 C120 70 240 170 360 120 C480 70 600 170 720 120 C840 70 960 170 1080 120 V390 H0 Z" fill="#2F3B4E" opacity=".9"/>
   <path d="M0 190 C120 140 240 240 360 190 C480 140 600 240 720 190 C840 140 960 240 1080 190 V390 H0 Z" fill="#26476B"/>
   <path d="M0 260 C120 210 240 310 360 260 C480 210 600 310 720 260 C840 210 960 310 1080 260 V390 H0 Z" fill="#1D3550"/>
   <g fill="none" stroke="#E9B85C" stroke-width="3" opacity=".55"><path d="M0 120 C120 70 240 170 360 120 C480 70 600 170 720 120 C840 70 960 170 1080 120"/><path d="M0 190 C120 140 240 240 360 190 C480 140 600 240 720 190 C840 140 960 240 1080 190"/></g></svg>`;
  return el;
}
/** study(title, rows[], source) : a research card (only real, verified numbers) */
export function study(title, rows = [], source, o = {}) {
  return card([kicker(title, '#2F6FB8'),
    ...rows.map(r => h('div', { style: { display: 'flex', alignItems: 'center', gap: '16px', margin: '12px 0', font: '800 38px Nunito, sans-serif', lineHeight: 1.25 } },
      h('span', { text: r[0], style: { minWidth: '120px', textAlign: 'center', padding: '6px 14px', borderRadius: '16px', background: '#2F6FB8', color: '#fff', font: '900 40px Nunito, sans-serif' } }), h('span', { text: r[1] }))),
    source && h('div', { text: 'स्रोत: ' + source, style: { marginTop: '14px', font: '700 28px Nunito, sans-serif', opacity: .65 } })], { border: '#2F6FB8', ...o });
}

// ---- the temple bell (hero object) ----
const BELL = `<svg viewBox="0 0 200 260" xmlns="http://www.w3.org/2000/svg">
 <defs><linearGradient id="$IDa" x1="0" x2="1"><stop offset="0" stop-color="#8A5A1E"/><stop offset=".35" stop-color="#F2C86A"/><stop offset=".6" stop-color="#E9B85C"/><stop offset="1" stop-color="#7A4C18"/></linearGradient>
 <radialGradient id="$IDb" cx=".38" cy=".3" r=".5"><stop offset="0" stop-color="#FFF1C9" stop-opacity=".75"/><stop offset="1" stop-color="#FFF1C9" stop-opacity="0"/></radialGradient></defs>
 <g fill="none" stroke="#C99A48" stroke-width="5"><ellipse cx="100" cy="10" rx="9" ry="8"/><ellipse cx="100" cy="26" rx="9" ry="8"/><ellipse cx="100" cy="42" rx="9" ry="8"/></g>
 <path d="M86 56 h28 l4 14 h-36z" fill="#B9893C"/>
 <path d="M100 64 C66 64 56 96 54 140 C52 180 44 200 24 214 L176 214 C156 200 148 180 146 140 C144 96 134 64 100 64z" fill="url(#$IDa)" stroke="#6B4630" stroke-width="3"/>
 <path d="M100 64 C66 64 56 96 54 140 C52 180 44 200 24 214 L176 214 C156 200 148 180 146 140 C144 96 134 64 100 64z" fill="url(#$IDb)"/>
 <path d="M60 150 H140 M56 176 H144" stroke="#7A4C18" stroke-width="4" opacity=".55"/>
 <rect x="18" y="210" width="164" height="14" rx="7" fill="#C99A48" stroke="#6B4630" stroke-width="3"/>
 <line x1="100" y1="200" x2="100" y2="236" stroke="#8A5A1E" stroke-width="5"/><circle cx="100" cy="244" r="13" fill="#E9B85C" stroke="#6B4630" stroke-width="3"/></svg>`;
export function bell(w = 320) { const el = svgBox(BELL, w, 200, 260, 'dk-bell'); el.style.filter = 'drop-shadow(0 30px 50px rgba(233,184,92,.35))'; return el; }

/** cue arithmetic: cue('w:12+0.2', 0.3) -> 'w:12+0.50' */
export const cue = (at, add) => { const m = String(at).match(/^(w:\d+|we:\d+)(?:\+([\d.]+))?$/); if (!m) return at; return `${m[1]}+${((+(m[2] || 0)) + add).toFixed(2)}`; };
/** sound ripples spreading from a point */
export function ripples(s, x, y, at, n = 3, gap = 0.35) {
  for (let i = 0; i < n; i++) { const t = cue(at, i * gap); s.add(h('div', { style: { width: '200px', height: '200px', borderRadius: '50%', border: '4px solid rgba(233,184,92,.55)', boxShadow: '0 0 30px rgba(233,184,92,.25)' } }), { x, y, z: 1 }).set(t, { scale: 0.4, opacity: 0.9 }).to(t, { scale: 3.2, opacity: 0 }, { dur: 1.6, ease: 'out-cubic' }); }
}
/** a bell that swings in from its top and keeps swaying */
export const hang = (s, x, y, at, w = 320) => s.add(bell(w), { x, y, z: 3 }).origin('50% 0%').in(at, 'swing').idle('sway', { angle: 4, period: 2.4 });
/** Hindi readability fix for Lantern Glow's small caps (call once in an under-layer scene) */
export function hindiCss(s) {
  const st = h('style'); st.textContent = ".lg-tag small{font-size:34px!important;letter-spacing:0!important;text-transform:none!important;opacity:.9!important}.lg-page h4{font-size:40px!important;letter-spacing:0!important;opacity:.85!important}.lg-page .lg-script{font-family:'Nunito',sans-serif!important;font-style:normal!important;font-weight:800!important;font-size:46px!important}.lg-drawers-top{font-size:38px!important;letter-spacing:.04em!important}";
  s.add(st, { x: 0, y: 0 });
}
