// Fake `studio/tools/studio.mjs` for the face, Change style and quality tests: it writes small files in the places of the
// real engine and makes no picture. FAKE_DIR/studio.json steers it:
//   {checks: [{score, items}] (one for each check run, the last one again), repairs: [{fixed, layoutChanged, voice}],
//    fail: {"face face": {code, type, message}}, hang: "face words", exports: [{frames, lufs, tp, silent}], doctor: {}}
// A step has the name "<command>", "face <sub>", or for `face prepare` "face <step>". Each call goes to studio-calls.jsonl.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const DIR = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fake-dir'), 'utf8').trim();
const { segsOf, framesOf } = await import('../engine/face-time.js');
const read = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const cfg = read(path.join(DIR, 'studio.json'), {}), args = process.argv.slice(2), flag = (k) => { const i = args.indexOf('--' + k); return i < 0 ? null : args[i + 1]; };
const calls = () => { try { return fs.readFileSync(path.join(DIR, 'studio-calls.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
const step = args[0] !== 'face' ? args[0] : args[1] === 'prepare' ? `face ${flag('steps')}` : `face ${args[1]}`;
const nth = calls().filter((c) => c.step === step).length;
fs.appendFileSync(path.join(DIR, 'studio-calls.jsonl'), JSON.stringify({ step, args, key: process.env.ELEVENLABS_API_KEY || null, whisper: process.env.STUDIO_WHISPER_BIN || null, ffmpeg: process.env.STUDIO_FFMPEG || null }) + '\n');
const say = (e) => console.log(JSON.stringify(e)), done = (o) => { say({ event: 'done', ...o }); process.exit(0); };
const pick = (list) => (list || [])[Math.min(nth, (list || []).length - 1)];
const put = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof v === 'string' || Buffer.isBuffer(v) ? v : JSON.stringify(v)); };
if (cfg.hang === step) { fs.writeFileSync(path.join(DIR, 'hanging'), step); await new Promise(() => setInterval(() => {}, 1000)); }
const f = cfg.fail && cfg.fail[step];
if (f) { if (args[0] === 'face') say({ event: 'error', type: f.type || 'error', message: f.message || 'broken' }); else console.error(f.message || 'broken'); process.exit(f.code ?? 1); }

const proj = path.join(process.env.STUDIO_WORKSPACE || process.cwd(), 'videos', 'reel'), P = (x) => path.join(proj, x);
const words = cfg.words || ['In', 'matlab', 'you', 'like', 'code', 'and', 'ship', 'it', 'धीरे', 'धीरे'].map((w, i) => ({ i, w, s: +(0.1 + i * 0.25).toFixed(2), e: +(0.3 + i * 0.25).toFixed(2), p: i === 1 ? 0.3 : 0.9 }));
const sum = (x) => crypto.createHash('sha256').update(fs.readFileSync(x)).digest('hex');
const save = (dir, d) => { put(path.join(dir, 'face-data.json'), d); put(path.join(dir, 'face-data.json.gz'), zlib.gzipSync(JSON.stringify(d))); };
const writeCut = (data, tag = 'voice') => { const segs = segsOf(data.cuts, data.clip.dur), n = framesOf(segs); put(P('cut.mp4'), { frames: n }); put(P('audio/vo.mp3'), `${tag} ${JSON.stringify(segs)}`); put(P('build/face-cut.json'), { v: 1, clip: flag('clip'), segs, frames: n, dur: n / 30 }); };
const lock = () => put(P('build/face-lock.json'), Object.fromEntries(['index.html', 'scenes/face.js', 'layout.json', 'cut.mp4', 'audio/vo.mp3', 'build/words.json', 'build/face-data.json'].map((x) => [x, sum(P(x))])));
const check = () => { const c = pick(cfg.checks) || { score: 97, items: [] }; if (c.crash) process.exit(1); const errors = c.items.filter((i) => i.level === 'error').length; const passed = c.score >= 85 && !errors; put(P('build/check.json'), { v: 1, score: c.score, errors, warnings: c.items.length - errors, passed, items: c.items }); return passed; };

switch (step) {
  case 'face doctor': done({ v: 1, installed: true, faces: 'vision', hands: true, stt: { offline: false, program: true, model: null }, ...(cfg.doctor || {}) }); break;
  case 'face normalize': { const o = flag('out'); put(path.join(o, 'clip.mp4'), { frames: 90, clip: true }); put(path.join(o, 'before.mp4'), { frames: 90, before: true }); put(path.join(o, 'state.json'), { source: args[2], probe: { lang: cfg.lang || 'en' } }); done({}); break; }
  case 'face sound': put(path.join(flag('out'), 'clean.wav'), 'RIFF'); done({}); break;
  case 'face words': {
    const o = flag('out'), g = flag('words') && read(flag('words'));
    const W = g ? g.words.filter((w) => w.type === 'word').map((w, i) => ({ i, w: w.text, s: w.start, e: w.end, p: w.logprob == null ? null : +Math.exp(w.logprob).toFixed(3) })) : words;
    save(o, { v: 1, clip: { w: 1920, h: 1080, fps: 30, frames: 90, dur: 3 }, words: W, silences: [], cuts: [], scenes: [], track: null }); done({ words: W.length }); break;
  }
  case 'face face': { const o = flag('out'), d = read(path.join(o, 'face-data.json')); save(o, { ...d, track: { by: 'vision', fps: 10, handsFps: 4, people: [{ id: 'p1', score: 0.9, share: 0.95, cx: 0.5 }], faces: [[0, 'p1', 0.4, 0.2, 0.1, 0.2, 0.9]], hands: [] } }); done({}); break; }
  case 'face cuts': { const o = flag('out'), d = read(path.join(o, 'face-data.json')), cuts = [{ id: 'c1', s: 2.7, e: 2.9, why: 'end', on: true }]; save(o, { ...d, cuts, ...(cfg.takes ? { takes: cfg.takes } : {}) }); put(path.join(o, 'probe.json'), { dur: 3, w: 1920, h: 1080, fps: 29.97, rotation: 0, hdr: false, lufs: -30.8, lang: 'en' }); fs.rmSync(path.join(o, 'clean.wav')); done({ warnings: ['low_sound'], cuts: 1 }); break; }
  case 'face cut': writeCut(read(P('build/face-data.json'))); done({}); break;
  case 'face build': {
    const d = read(P('build/face-data.json')), c = read(P('build/face-cut.json')), segs = segsOf(d.cuts, d.clip.dur);
    if (!c || JSON.stringify(c.segs) !== JSON.stringify(segs) || !fs.existsSync(P('cut.mp4'))) { console.error('no cut'); process.exit(1); }
    put(P('footage/face/00001.jpg'), 'jpg'); put(P('footage/index.json'), { face: { frames: c.frames } });
    put(P('build/words.json'), d.words); put(P('build/word_index.txt'), 'x'); put(P('build/voice.json'), { provider: 'file' }); put(P('script.txt'), d.words.map((w) => w.w).join(' '));
    put(P('layout.json'), { shots: [{ id: 's1', s: 0, e: 1.4, layout: 'full' }, { id: 's2', s: 1.4, e: c.dur, layout: flag('layout') }] });
    put(P('scenes/face.js'), '// face'); put(P('index.html'), '<html>'); if (!fs.existsSync(P('scenes/index.js')) || read(P('reel.json')).fresh) put(P('scenes/index.js'), '// skeleton');
    put(P('reel.json'), { ...read(P('reel.json'), {}), fresh: undefined, duration: c.dur, fps: 30, face: { v: 1, layout: flag('layout'), person: flag('person') } });
    lock(); done({ dur: c.dur, frames: c.frames, shots: 2, layouts: ['full', flag('layout')], words: d.words.length, warnings: [] }); break;
  }
  case 'face check': { const ok = check(), c = read(P('build/check.json')); say({ event: 'done', ...c }); process.exit(ok ? 0 : 4); break; }
  case 'face repair': { const r = pick(cfg.repairs) || { fixed: [] }; if (r.voice) { put(P('audio/vo.mp3'), r.voice); lock(); } if (r.cutsOff) { const d = read(P('build/face-data.json')); d.cuts = d.cuts.map((c) => ({ ...c, on: false })); put(P('build/face-data.json'), d); writeCut(d); lock(); } put(P('build/face-repair.json'), { v: 1, fixed: r.fixed, left: [], layoutChanged: !!r.layoutChanged }); done({ fixed: r.fixed.length }); break; }
  case 'check': check(); break;
  case 'new': put(P('reel.json'), { name: 'reel', style: flag('style'), language: flag('lang'), fresh: true }); put(P('scenes/01-hook.js'), 'hook'); put(P('scenes/index.js'), 'starter'); break;
  case 'voice': if (cfg.narration) {   // the narration job (test/narration.test.mjs): vo_raw/ as the real engine, --reuse makes no new voice
    if (!args.includes('--reuse')) { put(P('vo_raw/raw.mp3'), `raw ${nth} ${'x'.repeat(600)}`); put(P('vo_raw/words_raw.json'), [{ w: 'a', s: 0, e: 0.4 }]); put(P('vo_raw/alignment_raw.json'), { characters: ['a'], character_start_times_seconds: [0], character_end_times_seconds: [0.4] }); put(P('vo_raw/meta.json'), { provider: cfg.narration, source: cfg.narration, draft: cfg.narration === 'system' }); if (cfg.narration === 'elevenlabs') put(P('build/credits.jsonl'), JSON.stringify({ kind: 'tts', chars: 12, credits: 12 }) + '\n'); if (cfg.finishFails) { console.error('ffmpeg: broken'); process.exit(1); } }
    const v = read(P('reel.json')).voice || {}; put(P('audio/vo.mp3'), `sound ${v.speed} ${v.maxGap} ${fs.readFileSync(P('vo_raw/raw.mp3'), 'utf8')}${cfg.otherFfmpeg && args.includes('--reuse') ? cfg.otherFfmpeg : ''}`); put(P('build/words.json'), read(P('vo_raw/words_raw.json'))); put(P('build/voice.json'), { provider: read(P('vo_raw/meta.json')).provider, draft: false, seconds: 0.4, words: 1 }); put(P('build/word_index.txt'), '0 a'); put(P('reel.json'), { ...read(P('reel.json')), duration: 3 }); break;
  }
    put(P('audio/vo.mp3'), `spoken ${nth}`); put(P('build/words.json'), [{ w: 'a', s: 0, e: 0.4 }]); put(P('build/voice.json'), { provider: 'elevenlabs' }); put(P('build/word_index.txt'), '0 a'); put(P('reel.json'), { ...read(P('reel.json')), duration: 3 }); break;
  case 'stills': put(P('stills/sheet.jpg'), 'sheet'); break;
  case 'scenes': put(P('strip/s1.jpg'), 'strip'); console.log(JSON.stringify({ duration: 3, scenes: [{ n: 1, id: 's1', t0: 0, t1: 3, t: 1, still: 'strip/s1.jpg', text: '', said: '', sig: 'AAAA' }] })); break;
  case 'render': put(P('build/video.mp4'), { final: args.includes('--final') }); break;
  case 'export': { const d = read(P('reel.json')).duration || 3; put(P('out/reel.mp4'), JSON.stringify({ frames: Math.round(d * 30), scene: fs.readFileSync(P('scenes/index.js'), 'utf8').slice(0, 40), ...(pick(cfg.exports) || {}) }).padEnd(400)); put(P('out/reel.srt'), '1'); put(P('out/reel-cover.jpg'), 'cover'); put(P('out/export.json'), { phone: null }); break; }
  default: console.error(`fake-studio: unknown step ${step}`); process.exit(2);
}
