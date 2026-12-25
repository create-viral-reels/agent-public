// The CVR Studio feature wiring (saas docs/STUDIO-FEATURES-PLAN.md): phone copy, voice cost, free draft voice, offline
// word times, dialogue voices, template settings (cvr-animation stage), core audio on the classic paths, approval stops.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  studioArgs, studioPrompt, voicePlan, cleanVoiceOptions, cleanRecording, offlineVoiceError, voiceSummary, cleanStyleSettings,
  applyStyleSettings, phoneCopyPath, cleanStops, readStops, stopStills, waitStopAnswer, runStops, stopChangePrompt, MODEL_SIZE,
  appleSilicon, blenderStatus, NO_3D_INTEL,
} from '../lib/jobs/studio_render.mjs';
import { engineInfo } from '../lib/caps.mjs';
import { makeArgs, OUTPUTS, finish } from '../lib/jobs/render.mjs';
import { coreAudio, coreAudioArgs, CLASSIC_MOOD, MUSIC_MOODS, parseSpeakers, applyDialogueToReel } from '../lib/jobs/modules.mjs';
import { NARRATOR_TEMPLATES } from '../lib/jobs/kit.mjs';
import { buildArgs } from '../lib/claude.mjs';

// The engine of the saas repository. Two layouts: the agent folder inside saas (CI), or the two repositories side by side.
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ENGINE = ['../../../engine', '../../../saas/engine'].map((p) => path.resolve(HERE, p)).find((p) => fs.existsSync(path.join(p, 'studio'))) || '';
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'rc-wire-'));
const proj = (reel = {}) => { const d = tmp(); fs.mkdirSync(path.join(d, 'build'), { recursive: true }); fs.writeFileSync(path.join(d, 'reel.json'), JSON.stringify(reel)); return d; };
const readReel = (d) => JSON.parse(fs.readFileSync(path.join(d, 'reel.json'), 'utf8'));
const core = (mood, level, fx) => [{ id: 'music', settings: { mood, level }, core: true }, { id: 'sound_effects', settings: { level: fx }, core: true }];

// ── Track 2: phone copy ─────────────────────────────────────────────────────────────────────────────────────────
test('phone copy: out/export.json phone → its path; null phone, a bad name or a missing file → null', () => {
  const out = tmp();
  assert.equal(phoneCopyPath(out), null);
  fs.writeFileSync(path.join(out, 'export.json'), JSON.stringify({ video: 'reel.mp4', phone: null }));
  assert.equal(phoneCopyPath(out), null);
  fs.writeFileSync(path.join(out, 'export.json'), JSON.stringify({ video: 'reel.mp4', phone: 'reel-phone.mp4' }));
  assert.equal(phoneCopyPath(out), null, 'the file is missing');
  fs.writeFileSync(path.join(out, 'reel-phone.mp4'), 'x');
  assert.equal(phoneCopyPath(out), path.join(out, 'reel-phone.mp4'));
  fs.writeFileSync(path.join(out, 'export.json'), JSON.stringify({ phone: '../x-phone.mp4' }));
  assert.equal(phoneCopyPath(out), null);
});

test('phone copy: OUTPUTS uploads phone.mp4 as kind phone; finish sends the voice summary', async () => {
  assert.deepEqual(OUTPUTS.find((o) => o[0] === 'phone'), ['phone', 'phone.mp4', 'video/mp4']);
  const dir = tmp();
  for (const f of ['video.mp4', 'phone.mp4']) fs.writeFileSync(path.join(dir, f), 'x');
  let up = null, done = null;
  const ctx = { dir, id: 'j1', P: { root: dir }, setStatus() {}, progress() {}, upload: async (f) => { up = f; }, complete: async (r) => { done = r; }, removeWorkDir() {} };
  await finish(ctx, { durationSec: 30, sizeBytes: 1, width: 1080, height: 1920, voice: { credits: 312, creditsLeft: 9688, draft: false, provider: 'elevenlabs' } });
  assert.deepEqual(up.map((f) => [f.kind, f.name]), [['video', 'video.mp4'], ['phone', 'phone.mp4']]);
  assert.deepEqual(done.voice, { credits: 312, creditsLeft: 9688, draft: false, provider: 'elevenlabs' });
});

// ── Track 2: voice cost ─────────────────────────────────────────────────────────────────────────────────────────
test('voice cost: build/credits.json run.credits and credits_left → the result; draft from voice.json', () => {
  const d = proj();
  assert.equal(voiceSummary(d, null), null);
  fs.writeFileSync(path.join(d, 'build', 'credits.json'), JSON.stringify({ provider: 'elevenlabs', run: { id: 'r', calls: 1, chars: 312, credits: 312 }, total: { credits: 900 }, credits_left: 9688 }));
  fs.writeFileSync(path.join(d, 'build', 'voice.json'), JSON.stringify({ provider: 'elevenlabs', draft: false }));
  assert.deepEqual(voiceSummary(d, { kind: 'elevenlabs' }), { credits: 312, creditsLeft: 9688, draft: false, provider: 'elevenlabs' });
  fs.writeFileSync(path.join(d, 'build', 'credits.json'), JSON.stringify({ run: { credits: null }, credits_left: null }));
  fs.writeFileSync(path.join(d, 'build', 'voice.json'), JSON.stringify({ provider: 'system', draft: true }));
  assert.deepEqual(voiceSummary(d, { kind: 'system', draft: true }), { credits: null, creditsLeft: null, draft: true, provider: 'system' });
});

// ── Track 2: free draft voice, offline word times ──────────────────────────────────────────────────────────────
test('voice plan: a draft with "Free draft voice" uses the Mac voice; a final reel always ElevenLabs', () => {
  const draft = studioArgs({ style: 's', voiceId: 'abc', draft: true, lang: 'en' });
  const final = studioArgs({ style: 's', voiceId: 'abc', lang: 'hinglish' });
  const on = cleanVoiceOptions({ draftFree: true });
  assert.deepEqual(voicePlan(draft, { key: 'k', options: on }).args, ['voice', 'reel', '--provider', 'system', '--lang', 'en']);
  assert.equal(voicePlan(draft, { key: '', options: on }).draft, true, 'no key needed');
  assert.equal(voicePlan(final, { key: 'k', options: on }).kind, 'elevenlabs');
  assert.equal(voicePlan(final, { key: '', options: on }), null, 'a final reel never gets the free voice');
  assert.equal(voicePlan(draft, { key: 'k', options: cleanVoiceOptions({}) }).kind, 'elevenlabs', 'option off: ElevenLabs');
  assert.equal(voicePlan(studioArgs({ style: 's', draft: true }), { options: on }), null, 'no voice asked');
});

test('voice plan: own recording without a key → --stt local, --allow-download only with the option', () => {
  const a = studioArgs({ style: 's', lang: 'hi' });
  const rec = cleanRecording({ url: 'https://x/take.m4a', ext: 'm4a' });
  const off = voicePlan(a, { key: '', options: cleanVoiceOptions({}), recording: rec, audioFile: '/w/take.m4a' });
  assert.deepEqual(off.args, ['voice', 'reel', '--provider', 'file', '--audio', '/w/take.m4a', '--stt', 'local', '--lang', 'hi']);
  const on = voicePlan(a, { key: '', options: cleanVoiceOptions({ offlineDownload: true }), recording: rec, audioFile: '/w/take.m4a' });
  assert.ok(on.args.includes('--allow-download') && on.offline);
  const keyed = voicePlan(a, { key: 'k', options: cleanVoiceOptions({ offlineDownload: true }), recording: rec, audioFile: '/w/take.m4a' });
  assert.ok(!keyed.args.includes('--stt') && keyed.env.ELEVENLABS_API_KEY === 'k');
  assert.throws(() => cleanRecording({ url: 'https://x', ext: 'exe' }), /ext/);
  assert.equal(cleanRecording(null), null);
});

test('offline word times: the engine stop becomes the panel text with the size and the setting', () => {
  const e = offlineVoiceError(new Error('voice failed: offline word timing needs the speech model (about 470 MB, downloaded once to X). Nothing was downloaded.'));
  assert.equal(e.type, 'unavailable');
  assert.match(e.message, new RegExp(MODEL_SIZE));
  assert.match(e.message, /Allow offline speech model download \(about 470 MB\)/);
  const other = new Error('voice failed: other');
  assert.equal(offlineVoiceError(other), other);
});

// ── Track 2: dialogue ──────────────────────────────────────────────────────────────────────────────────────────
test('dialogue: the characters "voices" setting → reel.json voice.speakers', () => {
  assert.deepEqual(parseSpeakers('Riya=abc123, Ravi: def456; bad=x-y, [A]=zz, riya=qq'),
    { Riya: { voice_id: 'abc123', name: 'Riya' }, Ravi: { voice_id: 'def456', name: 'Ravi' } });
  const d = proj({ voice: { voice_id: 'narr' } });
  const mods = { mode: 'modules', on: [{ id: 'characters', settings: { voices: 'Riya=abc123' } }], off: [], core: [] };
  assert.deepEqual(applyDialogueToReel(d, mods), ['Riya']);
  assert.deepEqual(readReel(d).voice, { voice_id: 'narr', speakers: { Riya: { voice_id: 'abc123', name: 'Riya' } } });
  assert.deepEqual(applyDialogueToReel(d, { mode: 'modules', on: [], off: [], core: [] }), [], 'module off: nothing');
});

// ── Track 3: template settings, CVR Animation ───────────────────────────────────────────────────────────────────
test('template settings: only the style.json choices reach reel.json (cvr-animation "stage")', { skip: !ENGINE && 'the engine of the saas repository is not on this Mac' }, () => {
  const st = JSON.parse(fs.readFileSync(path.join(ENGINE, 'studio/styles/cvr-animation/style.json'), 'utf8'));
  assert.deepEqual(cleanStyleSettings({ stage: 'harbor', other: 'x' }, st), { stage: 'harbor' });
  assert.deepEqual(cleanStyleSettings({ stage: 'moon' }, st), {});
  const d = proj({ style: 'cvr-animation' });
  assert.deepEqual(applyStyleSettings(d, { stage: 'workshop' }), ['stage']);
  assert.equal(readReel(d).stage, 'workshop');
});

test('cvr-animation: the prompt names faces and stage; the host look is a narrator template', () => {
  const p = studioPrompt(studioArgs({ style: 'cvr-animation' }), { voiced: true });
  assert.match(p, /studio\.mjs animation faces videos\/reel/);
  assert.match(p, /studio\.mjs animation stage "<topic>"/);
  assert.match(p, /agent already ran/);
  assert.ok(NARRATOR_TEMPLATES['cvr-animation']);
});

test('studio preset: animation faces/stage and blender stage/kits allowed; never stop, no film while 3D is off', () => {
  const args = buildArgs({ preset: 'studio', prompt: 'p', system: 's', timeoutSec: 60 }, { jobDir: '/tmp/ws' });
  const at = args.indexOf('--allowedTools');
  const allowed = args.slice(at + 1, args.findIndex((x, i) => i > at && x.startsWith('--')) >>> 0);
  for (const c of ['animation faces', 'animation stage', 'blender stage', 'blender kits', 'blender check']) assert.ok(allowed.includes(`Bash(node studio/tools/studio.mjs ${c}:*)`), c);
  assert.ok(!allowed.some((x) => / stop[:\s]/.test(x)), 'no stop command');
  assert.ok(!allowed.some((x) => /studio\.mjs film/.test(x)), 'no film while STUDIO_3D_ENABLED is false');
});

test('icons: studio, studio_edit and template may run the read-only icon search; no other preset may', () => {
  const rule = 'Bash(node studio/tools/studio.mjs icons:*)';
  const argsOf = (preset) => buildArgs({ preset, prompt: 'p', system: 's', model: 'opus', styleId: 'c-abcd2345', timeoutSec: 60 }, { jobDir: '/tmp/ws' });
  for (const p of ['studio', 'studio_edit', 'template']) {
    const icons = argsOf(p).filter((x) => /icons/.test(x));
    assert.deepEqual(icons, [rule], p);   // exactly this command: not icons-import, not a wider rule
  }
  for (const p of ['ask', 'repair', 'inspire', 'research', 'hf_edit']) assert.ok(!argsOf(p).some((x) => /icons|Bash/.test(x)), p);
});

// ── Track 1: core audio on the classic and HyperFrames paths ───────────────────────────────────────────────────
test('core audio: mood and levels → cvr-reel make flags; the reel\'s own mood wins', () => {
  for (const m of MUSIC_MOODS) assert.ok(/^[a-z]+$/.test(CLASSIC_MOOD[m]), m);
  assert.deepEqual(coreAudio({ modules: core('cinematic', 'soft', 'loud') }), { mood: 'cinematic', musicLevel: 'soft', sfxLevel: 'loud' });
  assert.deepEqual(coreAudioArgs({ modules: core('cinematic', 'soft', 'loud') }), ['--music', 'epic', '--music-level', 'soft', '--sfx-level', 'loud']);
  assert.deepEqual(coreAudioArgs({ music: 'calm', modules: core('cinematic', 'normal', 'normal') }), []);
  assert.deepEqual(coreAudioArgs({ modules: core('auto', 'loud', 'bad') }), ['--music-level', 'loud']);
  assert.deepEqual(coreAudioArgs({}), []);
  const args = makeArgs({ style: 'paisa-ledger', modules: core('lofi', 'loud', 'soft') }, { scriptFile: 's', projDir: 'p' });
  assert.deepEqual(args.slice(args.indexOf('--music'), args.indexOf('--music') + 6), ['--music', 'lofi', '--music-level', 'loud', '--sfx-level', 'soft']);
});

// ── Approval stops (3d-story, cvr-film) ─────────────────────────────────────────────────────────────────────────
test('stops: lease value → the stops in order; stills only inside the project', () => {
  assert.deepEqual(cleanStops(undefined), ['look', 'stills', 'draft']);
  assert.deepEqual(cleanStops('draft,look'), ['look', 'draft']);
  assert.deepEqual(cleanStops([]), []);
  const d = proj();
  fs.mkdirSync(path.join(d, 'stills', 'stop-look'), { recursive: true });
  fs.writeFileSync(path.join(d, 'stills', 'stop-look', 'a.jpg'), 'x');
  const st = { stage: 'look', status: 'waiting', stills: ['stills/stop-look/a.jpg', '../outside.jpg', 'stills/missing.jpg'] };
  assert.deepEqual(stopStills(d, st).map((f) => [f.name, f.kind]), [['stop-look-1.jpg', 'frame']]);
  assert.match(stopChangePrompt('look', 'warmer "light"', 'blender'), /warmer 'light'/);
});

test('stops: waitStopAnswer sends stops_waiting, polls, returns the answer; a server fail throws', async () => {
  const sent = [];
  const replies = [{ wait: true }, { wait: true }, { stopAnswer: { answer: 'change', note: 'closer camera' } }];
  const ctx = { step: async (s, d) => { sent.push([s, d]); return replies.shift(); }, sleep: async () => {} };
  assert.deepEqual(await waitStopAnswer(ctx, { stage: 'stills', stills: ['stop-stills-1.jpg'] }), { answer: 'change', note: 'closer camera' });
  assert.deepEqual(sent.map((x) => x[0]), ['stops_waiting', 'stops_poll', 'stops_poll']);
  await assert.rejects(waitStopAnswer({ step: async () => ({ fail: { type: 'canceled', message: 'no' } }), sleep: async () => {} }, { stage: 'look' }), /no/);
});

test('stops: runStops runs stage → waits → continue / change (Claude) → stage → done', async () => {
  const d = proj();
  const states = [{ stage: 'look', status: 'waiting', stills: [] }, { stage: 'look', status: 'waiting', stills: [] }, { stage: 'final', status: 'done' }];
  const answers = [{ stopAnswer: { answer: 'change', note: 'warmer' } }, { stopAnswer: { answer: 'continue' } }];
  const calls = [], prompts = [];
  const ctx = { progress() {}, upload: async () => {}, step: async (s) => (s === 'stops_waiting' ? answers.shift() : { wait: true }), sleep: async () => {} };
  await runStops(ctx, d, 'blender', ['look'], {
    log() {},
    studio: async (args) => { calls.push(args.join(' ')); if (args[1] === 'stage') fs.writeFileSync(path.join(d, 'build', 'stops.json'), JSON.stringify(states.shift())); },
    claude: async (p) => { prompts.push(p); },
  });
  assert.deepEqual(calls, ['blender stage reel --stops look', 'blender stop reel change --note warmer', 'blender stage reel --stops look',
    'blender stop reel continue', 'blender stage reel --stops look']);
  assert.equal(prompts.length, 1);
  assert.equal(readStops(d).status, 'done');
});

// ── No 3D on Intel Macs (Blender 5 has no Intel Mac build) ──────────────────────────────────────────────────────
test('Intel Mac: no 3D; Rosetta on Apple Silicon: the real CPU counts', () => {
  const intel = { platform: 'darwin', arch: 'x64', sysctl: () => '0' };
  const intelOld = { platform: 'darwin', arch: 'x64', sysctl: () => null };   // older macOS: no such key
  const rosetta = { platform: 'darwin', arch: 'x64', sysctl: (k) => (k === 'hw.optional.arm64' ? '1' : null) };
  assert.equal(appleSilicon(intel), false);
  assert.equal(appleSilicon(intelOld), false);
  assert.equal(appleSilicon(rosetta), true);
  assert.equal(appleSilicon({ platform: 'darwin', arch: 'arm64' }), true);
  assert.equal(appleSilicon({ platform: 'linux', arch: 'arm64' }), false);
  const b = blenderStatus({ home: tmp(), cpu: intel });
  assert.equal(b.ok, false);
  assert.equal(b.why, NO_3D_INTEL);
  assert.equal(NO_3D_INTEL, '3D styles need a Mac with Apple Silicon (M1 or newer).');
  assert.notEqual(blenderStatus({ home: tmp(), cpu: rosetta }).why, NO_3D_INTEL, 'Rosetta: the normal Blender checks');
});

test('Intel Mac: engineInfo hides 3d-story and cvr-film, keeps the 2D templates', () => {
  const e = tmp();
  for (const [id, st] of [['paper-2d', {}], ['3d-story', { requires: { blender: true } }], ['cvr-film', { requires: { blender: true } }]]) {
    fs.mkdirSync(path.join(e, 'studio', 'styles', id), { recursive: true });
    fs.writeFileSync(path.join(e, 'studio', 'styles', id, 'style.json'), JSON.stringify(st));
  }
  fs.mkdirSync(path.join(e, 'studio', 'node_modules', 'playwright'), { recursive: true });
  fs.writeFileSync(path.join(e, 'studio', 'node_modules', 'playwright', 'package.json'), '{}');
  const P = { engineDir: e, cvrReel: '/nonexistent' };
  const intel = { platform: 'darwin', arch: 'x64', sysctl: () => '0' };
  // the default rule: 3D only when switched on AND appleSilicon(); on an Intel Mac blender3d is false
  assert.deepEqual(engineInfo(P, { blender3d: () => appleSilicon(intel) && blenderStatus({ cpu: intel }).ok }).styles, ['paper-2d']);
  assert.deepEqual(engineInfo(P, { blender3d: () => true }).styles, ['3d-story', 'cvr-film', 'paper-2d']);
});
