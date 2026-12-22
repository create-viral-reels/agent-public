// The quality check of a finished reel (docs/FACE-VIDEO-CONTRACT.md in the SaaS repo, "Check rules" and "Repair limit").
// Each CVR Studio reel and each face reel goes through it, except a draft. The engine does the check:
//   studio check <project>        the usual rules            -> build/check.json {score, errors, warnings, passed, items}
//   studio face check <project>   the same, plus the face rules
// The order: check, the automatic repairs one time, check, Claude for one round, and again. Claude gets 2 rounds at most.
// The best version stays: the fewest errors first, then the best score. Then the agent examines the rendered file.
//
// A result says "passed" only when a check ran on this version and gave a pass. A check that did not run gives the
// item "no-check", and that is an error.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { JobError } from '../claude.mjs';
import { runProcess, wrapperEnv } from '../env.mjs';

export const PASS_SCORE = 85;
export const MAX_ROUNDS = 2;
export const MAX_ITEMS = 30;
const MAX_TEXT = 200;
const NAME = 'reel';
const KIND = /^[a-z0-9][a-z0-9-]{0,39}$/;
const LEVELS = ['error', 'warn', 'fixed'];
// Claude cannot repair these: the words are the user's to check, and the agent makes the sound and the export.
export const NOT_FOR_CLAUDE = new Set(['no-check', 'words', 'loudness', 'peaks', 'export', 'pace', 'dead-air', 'hook', 'length', 'cut-meaning', 'lip-sync', 'frozen-face', 'tail', 'sound-missing', 'frames']);

/** Lease data.qualityGate: off | warn | enforce ("block" is the old name of enforce). A missing value comes from an older
 *  server, which knows no held reel: the check runs, and the reel is not held. */
export function gateMode(v) {
  if (v === 'enforce' || v === 'block') return 'enforce';
  return v === 'off' ? 'off' : 'warn';
}
/** Lease data.qualityRounds → 0..2. */
export const roundsOf = (v) => (Number.isInteger(v) && v >= 0 ? Math.min(MAX_ROUNDS, v) : MAX_ROUNDS);

const line = (v, n = MAX_TEXT) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const time = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 3600 ? Math.round(v * 1000) / 1000 : null);

/** Problems as the server accepts them: known levels, short texts, errors first, 30 at most. */
export function cleanItems(list) {
  const out = [];
  for (const x of Array.isArray(list) ? list : []) {
    if (!x || typeof x !== 'object' || !LEVELS.includes(x.level) || typeof x.kind !== 'string' || !KIND.test(x.kind)) continue;
    const t = time(x.t), end = time(x.end);
    out.push({ kind: x.kind, level: x.level, ...(t != null ? { t } : {}), ...(end != null ? { end } : {}), text: line(x.text), ...(line(x.repair) ? { repair: line(x.repair) } : {}) });
  }
  return out.length <= MAX_ITEMS ? out : out.map((x, i) => [x, i]).sort((a, b) => LEVELS.indexOf(a[0].level) - LEVELS.indexOf(b[0].level) || a[1] - b[1]).slice(0, MAX_ITEMS).map((x) => x[0]);
}

/** build/check.json → {score, errors, warnings, passed, items}, or null when it is not a check result. */
export function readCheck(proj) {
  let j;
  try { j = JSON.parse(fs.readFileSync(path.join(proj, 'build', 'check.json'), 'utf8')); } catch { return null; }
  if (!j || typeof j !== 'object' || !Number.isFinite(j.score) || !Array.isArray(j.items)) return null;
  const items = j.items.filter((x) => x && typeof x === 'object');
  // the count of the list and the count of the engine must agree: the higher one is true
  const errors = Math.max(Number.isInteger(j.errors) ? j.errors : 0, items.filter((x) => x.level === 'error').length);
  return { score: j.score, errors, warnings: items.filter((x) => x.level === 'warn').length, passed: j.passed === true && j.score >= PASS_SCORE && errors === 0, items };
}

/** Is check a better than check b? Fewer errors first, then the higher score. */
export const better = (a, b) => !!a && (!b || a.errors < b.errors || (a.errors === b.errors && a.score > b.score));

/** One check run. The old build/check.json goes away first, so an old pass never counts. Null: the check did not run. */
export async function runCheck(ops, proj, { face = false } = {}) {
  const file = path.join(proj, 'build', 'check.json');
  for (let i = 0; i < 2; i++) {   // a browser that closed on a busy Mac gets one more try
    fs.rmSync(file, { force: true });
    let r;
    try { r = await ops.studio(face ? ['face', 'check', NAME, '--json'] : ['check', NAME]); }
    catch (e) { if (e.type === 'canceled') throw e; ops.log('warn', `Check: ${e.message}`); continue; }
    const c = readCheck(proj);
    if (c && (r.code === 0 || r.code === 4)) return c;
    ops.log('warn', `Check: it gave no result (exit ${r.code})${i ? '' : ', one more try'}`);
  }
  return null;
}

// ── versions ────────────────────────────────────────────────────────────────────────────────────────────────────
// The files that a repair can change. A copy on this disk format shares its data, so it is quick and needs no space.
const VERSION_TOP = ['scenes', 'reel.json', 'layout.json', 'index.html', 'project.css', 'post.json', 'script.txt', 'cut.mp4'];
const VERSION_BUILD = ['words.json', 'word_index.txt', 'alignment.json', 'voice.json', 'face-data.json', 'face-cut.json', 'face-lock.json', 'face-fixes.json'];
const VERSION = [...VERSION_TOP, ...VERSION_BUILD.map((f) => `build/${f}`), 'audio/vo.mp3'];
export const cloneFile = (a, b) => { fs.mkdirSync(path.dirname(b), { recursive: true }); fs.rmSync(b, { force: true }); fs.copyFileSync(a, b, fs.constants.COPYFILE_FICLONE); };
export function cloneTree(a, b) {
  fs.rmSync(b, { recursive: true, force: true });
  if (!fs.existsSync(a)) return false;
  if (fs.statSync(a).isDirectory()) fs.cpSync(a, b, { recursive: true, mode: fs.constants.COPYFILE_FICLONE }); else cloneFile(a, b);
  return true;
}
export function saveVersion(proj, to) {
  fs.rmSync(to, { recursive: true, force: true });
  for (const f of VERSION) cloneTree(path.join(proj, f), path.join(to, f));
  return to;
}
/** The sha256 of a file in small parts (a clip can have some hundred MB), or null when it is not there. */
export function sha256File(f) {
  let fd; try { fd = fs.openSync(f, 'r'); } catch { return null; }
  try {
    const h = crypto.createHash('sha256'), buf = Buffer.allocUnsafe(1 << 20);
    for (let n; (n = fs.readSync(fd, buf, 0, buf.length, null)) > 0;) h.update(buf.subarray(0, n));
    return h.digest('hex');
  } catch { return null; } finally { fs.closeSync(fd); }
}
/** Put a version back. Returns true when its cut clip is another one: the frames of the face clip are then old. */
export function loadVersion(proj, from) {
  const cut = sha256File(path.join(proj, 'build', 'face-cut.json'));
  for (const f of VERSION) cloneTree(path.join(from, f), path.join(proj, f));
  return cut !== sha256File(path.join(proj, 'build', 'face-cut.json'));
}

/** The files that Claude must not change, with their sha256: the list of build/face-lock.json, and the voice files. */
export function guardList(proj) {
  let lock = {};
  try { lock = JSON.parse(fs.readFileSync(path.join(proj, 'build', 'face-lock.json'), 'utf8')) || {}; } catch { /* not a face reel */ }
  const names = [...new Set([...Object.keys(lock).filter((f) => VERSION.includes(f)), 'audio/vo.mp3', 'build/words.json', 'build/voice.json', 'build/face-lock.json'])];
  return Object.fromEntries(names.map((f) => [f, sha256File(path.join(proj, f))]).filter(([, h]) => h));
}
/** Compare with guardList and put back each changed file from the version folder `from`. Returns the names. */
export function restoreGuarded(proj, from, list) {
  const bad = Object.entries(list).filter(([f, h]) => sha256File(path.join(proj, f)) !== h).map(([f]) => f);
  for (const f of bad) cloneFile(path.join(from, f), path.join(proj, f));
  return bad;
}

// ── the repair loop ─────────────────────────────────────────────────────────────────────────────────────────────

/** The problems that Claude gets: errors and warnings it can repair. inScope(item) limits an edit to the picked scenes. */
export const forClaude = (items, inScope = () => true) => items.filter((x) => (x.level === 'error' || x.level === 'warn') && !NOT_FOR_CLAUDE.has(x.kind) && inScope(x));

/**
 * ops: {studio(args) → {code} (no throw for a code), claude(problems, round, {layoutChanged}) → true when it ran, log,
 *       progress(text, share), keepVoice: a repair must not change audio/vo.mp3}
 * o: {face, rounds, force: repair the saved problems although the reel can pass ("Correct it"), inScope, tmp (a folder)}
 * Returns {check (of the version that is now in the project, or null), first, rounds, fixed[]}.
 */
export async function repairLoop(ops, proj, o) {
  const { face = false, rounds: max = MAX_ROUNDS, force = false, inScope, tmp } = o;
  const best = path.join(tmp, 'best'), before = path.join(tmp, 'before');
  let bestCheck = null, current = null, first = null, rounds = 0, fixed = [];
  const look = async () => {
    current = await runCheck(ops, proj, { face });
    if (first == null && current) first = current.score;
    if (current) ops.log(current.passed ? 'info' : 'warn', `Check: ${current.score}/100, ${current.errors} error(s), ${current.warnings} warning(s)`);
    if (better(current, bestCheck)) { bestCheck = { ...current, fixed: [...fixed] }; saveVersion(proj, best); }
    return current;
  };
  const open = () => current.items.some((x) => x.level === 'error' || x.level === 'warn');
  const go = (n) => !!current && (!current.passed || (force && n === 0 && open()));
  ops.progress('Checking the reel', 0);
  await look();
  for (let n = 0; go(n); n++) {
    let layoutChanged = false;
    if (face) {   // all automatic repairs, one time in each round
      saveVersion(proj, before);
      ops.progress('Repairing the reel', 0.1 + 0.4 * n);
      let r = null;
      try { r = await ops.studio(['face', 'repair', NAME, '--json']); } catch (e) { if (e.type === 'canceled') throw e; ops.log('warn', `Repair: ${e.message}`); }
      const voice = sha256File(path.join(before, 'audio/vo.mp3'));
      const j = r && r.code === 0 ? readJson(path.join(proj, 'build', 'face-repair.json')) : null;
      if (!j || (ops.keepVoice && sha256File(path.join(proj, 'audio/vo.mp3')) !== voice)) {
        if (j) ops.log('warn', 'Repair: it changed the voice, so it is not used');
        await putBack(ops, proj, before);
      } else if (Array.isArray(j.fixed) && j.fixed.length) {
        fixed.push(...j.fixed.map((x) => ({ ...x, level: 'fixed' })));
        layoutChanged = j.layoutChanged === true;
        ops.log('info', `Repair: ${j.fixed.length} problem(s) repaired automatically`);
        await look();
        if (!go(n)) break;
      }
    }
    if (rounds >= max) break;
    const list = forClaude(current.items, inScope);
    if (!list.length) { ops.log('info', 'Check: Claude cannot repair the problems that are left'); break; }
    saveVersion(proj, before);
    const guard = guardList(proj), was = new Set(list.map(key));
    ops.progress(`Claude repairs ${list.length} problem(s), round ${rounds + 1} of ${max}`, 0.2 + 0.4 * n);
    rounds++;
    const ran = await ops.claude(list, rounds, { layoutChanged });
    const bad = restoreGuarded(proj, before, guard);
    if (bad.length) ops.log('warn', `Claude changed ${bad.join(', ')}: the agent put the file(s) back`);
    if (!ran) break;
    ops.progress('Checking the reel again', 0.35 + 0.4 * n);
    await look();
    if (current) {
      const now = new Set(current.items.map(key));
      fixed.push(...list.filter((x) => was.has(key(x)) && !now.has(key(x))).map((x) => ({ ...x, level: 'fixed', repair: 'Claude changed the scene' })));
      if (bestCheck && bestCheck.score === current.score && bestCheck.errors === current.errors) bestCheck.fixed = [...fixed];
    }
  }
  if (bestCheck && (!current || better(bestCheck, current))) {
    ops.log('info', `The best version stays: ${bestCheck.score}/100, ${bestCheck.errors} error(s)`);
    await putBack(ops, proj, best);
  }
  fs.rmSync(best, { recursive: true, force: true }); fs.rmSync(before, { recursive: true, force: true });
  return { check: bestCheck, first, rounds, fixed: bestCheck ? bestCheck.fixed : [] };
}
const key = (x) => `${x.kind}|${x.level}|${Math.round((x.t ?? -1) * 2)}`;
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
/** A version back into the project. With another cut clip, the frames of the clip are made again. */
async function putBack(ops, proj, from) {
  if (!loadVersion(proj, from)) return;
  fs.rmSync(path.join(proj, 'footage', 'face', '00001.jpg'), { force: true });
  const r = await ops.studio(['face', 'build', NAME, '--json']);
  if (r.code !== 0) throw new JobError('internal', 'The face clip could not be made again after the repairs.');
}

/** The request to Claude for one repair round. */
export function repairPrompt(list, { face = false, layoutChanged = false, only = null } = {}) {
  const P = `videos/${NAME}`, t = (x) => (typeof x.t === 'number' ? `${x.t.toFixed(2)}${typeof x.end === 'number' ? `-${x.end.toFixed(2)}` : ''} s` : 'the full reel');
  return [
    `The quality check of the reel in ${P}/ found these problems. Repair each one:`,
    ...list.slice(0, MAX_ITEMS).map((x) => `- ${x.level === 'error' ? 'ERROR' : 'warning'} ${x.kind} · ${t(x)} · ${line(x.text, 300)}${x.repair ? ` · ${line(x.repair)}` : ''}`),
    `The scene code is in ${P}/scenes/. Make the smallest change that repairs a problem, and keep all other parts as they are.`,
    only ? `Change only these scenes: ${only}.` : '',
    face ? `The face clip, its position and the captions come from ${P}/layout.json. The agent made these files, and you cannot change them. Do not edit ${P}/scenes/face.js. Keep all graphics in the "graphic" area of each shot in ${P}/layout.json, and out of "keepOut" and "handOut".` : `Do not change the script, the voice or the word times in ${P}/build/.`,
    face && layoutChanged ? `The automatic repairs changed ${P}/layout.json: read it again, and move the graphics of the changed shots into their new areas.` : '',
    `Then run: node studio/tools/studio.mjs stills ${P} <the times of the problems>   and LOOK at ${P}/stills/sheet.jpg.`,
    `Run: node studio/tools/studio.mjs ${face ? 'face check' : 'check'} ${P}   and repair what is left.`,
    'Bash allows only these studio commands, one per call. Do not render, mix or export.',
    'When done, reply with one line: DONE.',
  ].filter(Boolean).join('\n');
}

// ── the finished file ───────────────────────────────────────────────────────────────────────────────────────────

/** The problems of the exported file: [{kind, level, text, sound?}]. want: {dur (s), fps}. */
export async function verifyFile(P, file, want, { signal, onSpawn } = {}) {
  const items = [], add = (level, kind, text, sound = false) => items.push({ level, kind, text, ...(sound ? { sound } : {}) });
  const run = async (bin, args) => {
    const r = await runProcess(bin, args, { env: wrapperEnv(), timeoutMs: 10 * 60_000, signal, onSpawn });
    if (r.aborted) throw new JobError('canceled', 'Canceled.');
    return r;
  };
  let v = null, a = null, dur = null;
  try {
    const j = JSON.parse((await run(P.ffprobe, ['-v', 'error', '-count_packets', '-show_entries', 'format=duration:stream=codec_type,nb_read_packets,avg_frame_rate,duration', '-of', 'json', file])).stdout);
    v = (j.streams || []).find((s) => s.codec_type === 'video'); a = (j.streams || []).find((s) => s.codec_type === 'audio'); dur = +(v?.duration || j.format?.duration);
  } catch (e) { if (e.type === 'canceled') throw e; }
  if (!v || !Number.isFinite(dur)) { add('error', 'no-check', 'The finished video could not be read.'); return items; }
  const frames = +v.nb_read_packets, [n, d] = String(v.avg_frame_rate || '').split('/').map(Number), fps = want.fps || (d ? n / d : 30);
  if (want.dur && Math.abs(dur - want.dur) > 0.15) add('error', 'length', `The video is ${dur.toFixed(2)} s, but the reel is ${want.dur.toFixed(2)} s.`);
  else if (want.dur && Number.isFinite(frames) && Math.abs(frames - want.dur * fps) > 2) add('error', 'frames', `The video has ${frames} frames, but the reel has ${Math.round(want.dur * fps)}.`);
  if (!a) { add('error', 'sound-missing', 'The finished video has no sound.', true); return items; }
  const err = (await run(P.ffmpeg, ['-hide_banner', '-nostats', '-nostdin', '-i', file, '-map', '0:a:0', '-af', 'silencedetect=n=-50dB:d=1.6,loudnorm=print_format=json', '-f', 'null', '-'])).stderr;
  let L = null; try { L = JSON.parse(/\{[^{}]*"input_i"[^{}]*\}/.exec(err)[0]); } catch { /* below */ }
  const i = L ? +L.input_i : NaN, tp = L ? +L.input_tp : NaN;
  if (L && (!Number.isFinite(i) || i < -50)) add('error', 'sound-missing', 'The finished video has no sound that you can hear.', true);
  else if (!L) add('warn', 'loudness', 'The loudness of the finished video could not be measured.');
  else {
    if (Math.abs(i + 14) > 1.5) add('warn', 'loudness', `The loudness is ${i.toFixed(1)} LUFS (-14 is correct).`, true);
    if (tp > -0.5) add('warn', 'peaks', `The true peak is ${tp.toFixed(1)} dBTP (-1.5 is correct).`, true);
  }
  for (const m of err.matchAll(/silence_end: ([\d.]+) \| silence_duration: ([\d.]+)/g)) add('warn', 'dead-air', `${(+m[2]).toFixed(1)} s without sound.`);
  return items;
}

/** The result for the server: {v, passed, score, first, rounds, items}. `file` = the problems of verifyFile, or null when
 *  the finished file was not examined. */
export function qualityResult(loop, file) {
  const c = loop && loop.check;
  const items = [...(c ? c.items : [{ kind: 'no-check', level: 'error', text: 'The check did not run on this Mac, so this reel is not approved.' }])];
  if (file) items.push(...file.filter((x) => !items.some((y) => y.kind === x.kind && y.level === x.level)));
  else if (c) items.push({ kind: 'no-check', level: 'error', text: 'The finished file was not examined.' });
  const added = file || [], e = added.filter((x) => x.level === 'error').length, w = added.filter((x) => x.level === 'warn').length;
  const score = c ? Math.max(0, Math.min(100, Math.round(c.score - 12 * e - 3 * w))) : 0;
  const all = cleanItems([...items, ...((loop && loop.fixed) || [])]);
  return { v: 1, passed: !!c && c.passed && !!file && score >= PASS_SCORE && !items.some((x) => x.level === 'error'), score, first: c && Number.isFinite(loop.first) ? Math.round(loop.first) : null, rounds: (loop && loop.rounds) || 0, items: all };
}
