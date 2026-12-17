// Chat Story kit. import * as ch from '/blz/styles/chat-story/kit.js'
//   const P = ch.phone(s, { name: 'Mom', avatar: 'M', status: 'online' })
//   ch.typing(s, P, 0.4, 0.8); ch.say(s, P, 1.2, 'Beta, did you eat?'); ch.say(s, P, 2.4, 'Yes maa', { from: 'me', read: 3.0 })
import { h, md } from '/blz/engine/dom.js';
import { icon } from '/blz/engine/icons.js';

export const ORANGE = '#FF7A45', NAVY = '#1F2A44', BLUE = '#3D8BFF', GREEN = '#3ECF8E';
const AV = ['#FF7A45', '#3D8BFF', '#8E5CF7', '#3ECF8E', '#F25C8E', '#F2A33A'];

// the phone with a chat open (placed). o: {name, avatar (initials or emoji), color, status, x, y, scale, input}
export function phone(s, o = {}) {
  const status = h('span', { class: o.status === 'online' || !o.status ? 'on' : '', text: o.status ?? 'online' });
  const list = h('div', { class: 'chs-list' });
  const screen = h('div', { class: 'chs-screen' },
    h('div', { class: 'chs-head' }, h('div', { class: 'back', text: '‹' }), h('div', { class: 'chs-av', text: o.avatar ?? (o.name ?? 'A')[0], style: { background: o.color ?? AV[(o.name ?? 'A').length % AV.length] } }), h('div', {}, h('b', { text: o.name ?? 'Arjun' }), status),
      h('div', { style: { marginLeft: 'auto', display: 'flex', gap: '26px', opacity: '.85' } }, icon('video', { size: 40, stroke: 2.2 }), icon('phone', { size: 38, stroke: 2.2 }))),
    list, h('div', { class: 'chs-input' }, h('div', { class: 'box', text: o.input ?? 'Message' }), h('div', { class: 'send' }, icon('mic', { size: 38, stroke: 2.4 }))));
  const el = h('div', { class: 'chs-phone' }, h('div', { class: 'chs-notch' }), screen);
  const node = s.add(el, { x: o.x ?? 540, y: o.y ?? 870, anchor: 'c' });   // 220-1520: inside the app's safe area if (o.scale) node.base({ scale: o.scale });
  return { node, el, list, status, screen };
}
const show = (s, el, at, kind = 'block', o = {}) => { const n = s.add(el, { parent: o.parent }); n.set(at, { display: kind }); n.in(at, o.anim ?? 'msg-in'); return n; };
// a message. o: {from: 'them'|'me', time, read (time the ticks turn blue), react (emoji), sfx}
export function say(s, P, at, text, o = {}) {
  const me = o.from === 'me', t = s.at(at), ticks = h('span', { class: 'chs-ticks', text: '✓✓' });
  const el = h('div', { class: 'chs-msg ' + (me ? 'me' : 'them') }, h('div', { html: md(text) }), h('div', { class: 'chs-meta' }, h('span', { text: o.time ?? '9:4' + (Math.round(t) % 10) }), ticks), o.react ? h('span', { class: 'chs-react', text: o.react }) : null);
  const n = show(s, el, t, 'block', { parent: P.list });
  if (o.read != null) s.node(ticks).on(o.read, 'read');
  if (o.sfx !== false) s.sfx(t, me ? 'swipe' : 'bubble', { gain: 0.45 });
  return n;
}
// the bouncing typing dots between `at` and `at + dur` (+ header says "typing…")
export function typing(s, P, at, dur = 0.9, o = {}) {
  const t = s.at(at), dots = [h('i'), h('i'), h('i')], el = h('div', { class: 'chs-typing' }, ...dots);
  const n = s.add(el, { parent: P.list }); n.set(t, { display: 'flex' }).set(t + dur, { display: 'none' });
  s.every((tt) => { dots.forEach((d, i) => { const k = Math.max(0, Math.sin((tt - t) * 9 - i * 0.9)); d.style.transform = `translateY(${(-k * 10).toFixed(1)}px)`; d.style.opacity = (0.45 + k * 0.55).toFixed(2); }); });
  if (o.status !== false) s.node(P.status).set(t, { text: 'typing…' }).set(t + dur, { text: 'online' });
  return n;
}
// a voice note. o: {from, dur (label), bars}
export function voice(s, P, at, o = {}) {
  const me = o.from === 'me', t = s.at(at), n0 = o.bars ?? 26, bars = Array.from({ length: n0 }, (_, i) => h('i', { style: { height: `${20 + Math.round(Math.abs(Math.sin(i * 1.7) * 70 + Math.sin(i * 0.6) * 18))}%` } }));
  const el = h('div', { class: 'chs-msg ' + (me ? 'me' : 'them') }, h('div', { class: 'chs-voice' }, h('div', { class: 'play' }, icon('mic', { size: 30, stroke: 2.6 })), h('div', { class: 'bars' }, ...bars), h('b', { text: o.dur ?? '0:12', style: { font: "700 24px 'Inter'", opacity: '.75' } })));
  const n = show(s, el, t, 'block', { parent: P.list });
  s.every((tt) => { const u = Math.max(0, Math.min(1, (tt - t - 0.3) / (o.play ?? 2))); bars.forEach((b, i) => { b.style.opacity = i / n0 < u ? '1' : '.5'; }); });
  s.sfx(t, me ? 'swipe' : 'bubble', { gain: 0.45 }); return n;
}
// a photo message (no real photos needed): a gradient card with a big icon. o: {from, icon, color, color2, caption}
export function photo(s, P, at, o = {}) {
  const me = o.from === 'me', t = s.at(at);
  const pic = h('div', { class: 'chs-photo', style: { background: `linear-gradient(150deg, ${o.color ?? '#FFB088'}, ${o.color2 ?? '#FF7A45'})` } }, o.src ? h('img', { src: o.src, style: { width: '100%', height: '100%', objectFit: 'cover' } }) : icon(o.icon ?? 'image', { size: 150, stroke: 1.8, color: '#fff' }));
  const el = h('div', { class: 'chs-msg ' + (me ? 'me' : 'them') }, pic, o.caption ? h('div', { html: md(o.caption) }) : null);
  const n = show(s, el, t, 'block', { parent: P.list }); s.sfx(t, 'bubble', { gain: 0.45 }); return n;
}
export const day = (s, P, at, text = 'Today') => show(s, h('div', { class: 'chs-day', text }), at, 'block', { parent: P.list, anim: 'fade' });
export const status = (s, P, at, text) => s.node(P.status).set(at, { text });
// a notification that drops in from the top of the frame (placed). o: {app, title, text, time, y, icon, until}
export function banner(s, at, o = {}) {
  const el = h('div', { class: 'chs-banner' }, h('div', { class: 'ic' }, icon(o.icon ?? 'chat', { size: 44, stroke: 2.4 })), h('div', {}, h('b', { text: o.title ?? 'Mom' }), h('span', { html: md(o.text ?? 'Call me when you are free') })), h('small', { text: o.time ?? 'now' }));
  const n = s.add(el, { x: 540, y: o.y ?? 236, anchor: 'tc', z: 20 }); n.in(at, 'drop', { dist: 260 }); s.sfx(at, 'ding', { gain: 0.55 });
  if (o.until) n.out(o.until, 'fly-up'); return n;
}
export const title = (text) => h('div', { class: 'chs-title', html: md(text) });

export function install(E) {
  E.registerIn('msg-in', (n, at, o = {}) => { n.from(at, { y: 34, scale: 0.92 }, { dur: o.dur ?? 0.38, ease: 'spring(0.45)' }); n.from(at, { opacity: 0 }, { dur: 0.12, ease: 'linear' }); });
}
