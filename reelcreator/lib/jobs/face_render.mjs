// The face part of a render job (docs/FACE-VIDEO-CONTRACT.md in the SaaS repo, "Job 2"). studio_render.mjs runs the job;
// this file puts the person into the project and tells Claude what to write.
//   cut    cut.mp4 + audio/vo.mp3: from the cache, from the cut.mp4 of an earlier reel, or new from clip.mp4
//   plan   `studio face build`: the frames, the words, layout.json, the captions, scenes/face.js, index.html
//   claude scenes/index.js (the graphics) and post.json (the caption). It cannot change the face clip.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { JobError } from '../claude.mjs';
import { runProcess, wrapperEnv } from '../env.mjs';
import { fetchCapped } from './reel_edit.mjs';
import { cacheDir, faceTool, freeBytes, fromCache, isDiskFull, keepInCache, needDisk, runFace, stop } from './face_common.mjs';
import { cloneFile, cloneTree } from './quality.mjs';
import { MUSIC_MOODS } from './modules.mjs';
import { noAt } from './render.mjs';

const NAME = 'reel';
const MAX_CLIP = 1024 ** 3;
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const writeJson = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v), { mode: 0o600 }); };

/** Before the work: the engine has the face tool, the disk has space, and the template can hold a face. */
export function checkFace(ctx, st) {
  if (!fs.existsSync(faceTool(ctx.P))) throw stop('agent_update');
  if (st.family === '3d' || st.blender === true || (st.requires && st.requires.blender)) throw new JobError('invalid_request', 'This template cannot show a face. Pick a 2D template.', { retryable: false });
  needDisk(ctx);
}

const frameCount = async (ctx, f) => {
  const r = await runProcess(ctx.P.ffprobe, ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', f], { env: wrapperEnv(), timeoutMs: 120_000, signal: ctx.signal });
  if (r.aborted) throw new JobError('canceled', 'Canceled.');
  return parseInt(r.stdout, 10) || 0;
};
const get = async (ctx, f, dest, label) => {
  try { return await fetchCapped(f.url, dest, { cap: MAX_CLIP, size: f.size, sha256: f.sha256, label, signal: ctx.signal, retryMs: ctx.t.serverRetryMs }); }
  catch (e) { if (isDiskFull(e.message)) throw stop('disk_full'); if (e.type === 'not_found') throw stop('source_deleted', 'The original video is deleted. To change a cut, upload it again.'); throw e; }
};

/**
 * The person into the project: words, cuts, cut clip, voice, frames, layout. `old` = the folder of the saved project
 * when this is a new version of a reel: its words, cuts and voice file stay exactly as they are.
 * env: the environment of the engine commands. Returns the answer of `studio face build`.
 */
export async function placeFace(ctx, ws, proj, face, { old = null, env, timeoutMs }) {
  const { P } = ctx, B = (f) => path.join(proj, 'build', f), cutFile = path.join(proj, 'cut.mp4'), vo = path.join(proj, 'audio', 'vo.mp3');
  const run = (args) => runFace(ctx, args, { cwd: ws, fullEnv: env, timeoutMs });
  const T = await import(pathToFileURL(path.join(P.engineDir, 'studio', 'engine', 'face-time.js')).href);
  ctx.progress('cut', 'Getting the clip', 5);
  let data = old && readJson(path.join(old, 'build', 'face-data.json'));
  if (!data) {
    const gz = path.join(ctx.dir, 'face-data.json.gz');
    await get(ctx, face.data, gz, 'face data');
    try { data = JSON.parse(zlib.gunzipSync(fs.readFileSync(gz), { maxOutputLength: 200 << 20 }).toString('utf8')); } catch { throw new JobError('internal', 'The face data of this video could not be read.'); } finally { fs.rmSync(gz, { force: true }); }
    data = { ...data, words: face.words, cuts: face.cuts };   // the words and the cuts of the user, frozen in the lease
  }
  const oldCut = old && readJson(path.join(old, 'build', 'face-cut.json')), oldVo = old && fs.existsSync(path.join(old, 'audio', 'vo.mp3')) ? path.join(ctx.dir, 'old-vo.mp3') : null;
  if (oldVo) cloneFile(path.join(old, 'audio', 'vo.mp3'), oldVo);   // `old` can be this project: a new cut writes over its voice
  let segs = T.segsOf(data.cuts, data.clip.dur);
  const same = (s) => JSON.stringify(s) === JSON.stringify(segs);
  const mark = () => writeJson(B('face-cut.json'), { v: 1, clip: null, segs, frames: T.framesOf(segs), dur: +(T.framesOf(segs) / T.FPS).toFixed(3) });
  writeJson(B('face-data.json'), data);
  fs.mkdirSync(path.dirname(vo), { recursive: true });

  // 1. the cut clip: the cache, then the link of an earlier reel with the same cuts
  const cache = cacheDir(P, face.id), kept = cache && path.join(cache, 'cut');
  let ready = false;
  if (kept && same((readJson(path.join(kept, 'face-cut.json')) || {}).segs) && fs.existsSync(path.join(kept, 'vo.mp3'))) {
    cloneFile(path.join(kept, 'cut.mp4'), cutFile); cloneFile(path.join(kept, 'vo.mp3'), vo); mark(); ready = true;
    const idx = readJson(path.join(kept, 'footage.json'));
    if (idx && cloneTree(path.join(kept, 'frames'), path.join(proj, 'footage', 'face'))) writeJson(path.join(proj, 'footage', 'index.json'), { ...(readJson(path.join(proj, 'footage', 'index.json')) || {}), face: idx });
    ctx.log('info', 'Clip: the cut clip of this Mac is used again');
  } else if (face.cut && (!old || !oldCut || same(oldCut.segs))) {
    await get(ctx, face.cut, cutFile, 'cut clip');
    const n = await frameCount(ctx, cutFile), all = data.cuts.map((c) => ({ ...c, on: false }));
    if (n !== T.framesOf(segs) && !old && n === T.framesOf(T.segsOf(all, data.clip.dur))) {   // a check of that reel turned all cuts off
      data = { ...data, cuts: all }; segs = T.segsOf(all, data.clip.dur); writeJson(B('face-data.json'), data);
    }
    if (n === T.framesOf(segs)) {
      mark(); ready = true;
      if (!old) {   // the voice is in the cut clip
        const r = await runProcess(P.ffmpeg, ['-nostdin', '-y', '-v', 'error', '-i', cutFile, '-map', '0:a:0', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '192k', vo], { env: wrapperEnv(), timeoutMs: ctx.t.ffTimeoutMs, signal: ctx.signal, onSpawn: ctx.onSpawn });
        if (r.aborted) throw new JobError('canceled', 'Canceled.');
        if (r.code !== 0) throw new JobError('internal', 'The voice of the cut clip could not be read.');
      }
    } else { fs.rmSync(cutFile, { force: true }); ctx.log('warn', 'Clip: the saved cut clip has another length, so the agent makes it again'); }
  }
  // 2. or a new cut from the full clip
  if (!ready) {
    if (!face.clip) throw stop('source_deleted', 'The original video is deleted. To change a cut, upload it again.');
    const clip = path.join(ctx.dir, 'clip.mp4');
    if (fromCache(P, face.id, 'clip.mp4', face.clip.sha256, clip)) ctx.log('info', 'Clip: the copy of this Mac is used');
    else { await get(ctx, face.clip, clip, 'clip'); keepInCache(P, face.id, 'clip.mp4', clip); }
    ctx.progress('cut', 'Cutting the pauses', 8);
    await run(['cut', NAME, '--clip', clip]);
  }
  if (oldVo) { cloneFile(oldVo, vo); fs.rmSync(oldVo, { force: true }); }   // the exact voice file of the old version

  // 3. the frames, the plan and all files that Claude must not change
  ctx.progress('plan', 'Placing the face and the captions', 12);
  const people = ((data.track && data.track.people) || []).map((p) => p.id), person = people.includes(face.person) ? face.person : 'auto';
  if (person !== face.person) ctx.log('warn', 'The chosen person is not in this clip: the main person is used');
  const r = await run(['build', NAME, '--layout', face.layout, '--person', person]);
  if (cache) {
    fs.rmSync(path.join(cache, 'cut'), { recursive: true, force: true });
    keepInCache(P, face.id, 'cut/cut.mp4', cutFile); keepInCache(P, face.id, 'cut/vo.mp3', vo); keepInCache(P, face.id, 'cut/face-cut.json', B('face-cut.json'));
    const idx = readJson(path.join(proj, 'footage', 'index.json')), free = freeBytes(P.stateDir);
    if (idx && idx.face && (free == null || free > 2 * (ctx.t.faceMinDiskGb ?? 5) * 2 ** 30)) { keepInCache(P, face.id, 'cut/frames', path.join(proj, 'footage', 'face')); writeJson(path.join(cache, 'cut', 'footage.json'), idx.face); }
  }
  ctx.log('info', `Face: ${r.dur} s, ${r.frames} frames, ${r.shots} shots (${(r.layouts || []).join(', ')})${(r.warnings || []).length ? `, ${r.warnings.join(', ')}` : ''}`);
  return r;
}

/** Did a check of this reel turn off all cuts that the user has (repair `cut-meaning`)? The finished project says it, not
 *  the repair: the best version of the repairs can be one from before it. The server then shows that all takes are back. */
export function cutsAreOff(proj, face) {
  const d = readJson(path.join(proj, 'build', 'face-data.json')), on = (l) => (Array.isArray(l) ? l : []).some((c) => c && c.on !== false);
  return !!d && Array.isArray(d.cuts) && on(face.cuts) && !on(d.cuts);
}

/** The middle of each shot of layout.json, for one still of each. */
export function shotTimes(proj) {
  const L = readJson(path.join(proj, 'layout.json'));
  return ((L && L.shots) || []).slice(0, 60).map((s) => Math.round((s.s + s.e) * 50) / 100);
}

/** What Claude writes for a face reel. */
export function facePrompt(a, { styleRel = null, kit = '', notes = '', graphicsOnly = false, shots = 0, extra = [] } = {}) {
  const S = styleRel || `studio/styles/${a.style}`, P = `videos/${NAME}`;
  return [
    `Write the graphics of a finished face reel with the CVR Studio engine, in the template "${a.style}". A real person speaks in a clip. You work alone: nobody can answer questions, so decide and go.`,
    '',
    'Read first, in this order:',
    `1. ${P}/layout.json: the shots, the area of the face clip ("region"), the area for your graphics ("graphic"), and the areas that must stay free ("keepOut", "handOut").`,
    `2. ${P}/build/word_index.txt: each spoken word with its number and time. ${P}/script.txt has the same words as text.`,
    `3. LOOK at ${P}/stills/shots.jpg: one still of each of the ${shots} shots, with the face and the captions.`,
    `4. ${S}/STYLE.md fully, and LOOK at ${S}/reference/sheet.jpg.`,
    `5. ${S}/demo/scenes/index.js. Use its kit calls and its look: the graphics must look like this template.`,
    '6. studio/guides/engine.md and studio/guides/direction.md.',
    '',
    `The agent already made the project ${P}/: the clip, the voice, the captions, the layout and one empty scene for each shot in ${P}/scenes/index.js. Captions, music and sound effects are on.`,
    'Rules:',
    '- Explain the words of the shot. Do not add a fact, a number or a name that the speaker did not say.',
    '- Do not put words in the mouth of the speaker, and do not show a quote that the speaker did not say.',
    '- Use the kit of the template and drawn shapes. No photos of real people, no real logos.',
    `- Stay in the "graphic" area of each shot. When "graphic" is null, use small stickers only, away from "keepOut" and "handOut". Never put text or a shape on the face, the hands or the captions.`,
    '- Fill the graphic area well. An empty area of 12% of the screen for 1 s is a problem.',
    "- Move or add an element in each 1.5 s. Cue each beat on its word ('w:N', '\"word\"').",
    "- Mark a sound effect on the main moments: s.sfx(time, name), as the demo does. A reel without one sound effect is not complete.",
    `- Copy the "s" and "e" of each shot exactly into "from" and "to" of its scene. Do not round them: a rounded time shows a graphic one frame late.`,
    `- Put your own CSS classes in ${P}/project.css. Never write a rule there for the face clip or for the captions.`,
    `- Do not import, move or hide the face clip. Never edit ${P}/scenes/face.js, ${P}/index.html, ${P}/layout.json or the files in ${P}/build/ and ${P}/audio/: the agent puts them back.`,
    `- Keep one scene for each shot, with its id and its times. Do not set a full-screen background in a shot that shows the face full screen.`,
    graphicsOnly ? '- This reel has no face: the graphics carry it. Use the full graphic area.' : '',
    `Language of the text on screen: ${a.lang === 'hinglish' ? 'Hinglish (Hindi in Roman letters)' : a.lang === 'hi' ? 'Hindi' : 'the language of the speaker'}.`,
    a.brand && a.brand.handle ? `The name of the creator is ${a.brand.handle}. Show it small in the last shot, with no "at" sign before it.` : '',
    notes ? `Notes of the user (follow them when they do not break a rule above):\n"""\n${notes.replace(/"""/g, '"')}\n"""` : '',
    kit ? `${kit}` : '',
    ...extra,
    '',
    `Write ${P}/scenes/index.js (more files in ${P}/scenes/ are fine).`,
    `Write ${P}/post.json for the Instagram post: {"caption": "<2-5 short lines, only facts of the speaker>", "hashtags": ["<5-12 tags without #>"], "mood": "<the music that fits the words: ${MUSIC_MOODS.join(' | ')}>", "cover": <the time in seconds of the best cover frame: the face is clear, and the first big words are fully on screen>}.`,
    'Then:',
    `- Run: node studio/tools/studio.mjs stills ${P} <one time in each shot, in seconds>   and LOOK at ${P}/stills/sheet.jpg. Fix what looks wrong and look again. At most 3 rounds.`,
    `- Run: node studio/tools/studio.mjs face check ${P}   and fix its errors.`,
    '- Bash allows only these studio commands (and: node studio/tools/studio.mjs icons <word>), one per call: no && or ; chains, no cd, no other shell tools. Read files with the Read, Glob and Grep tools.',
    'Do not render, mix or export: the agent does that after you.',
    'When the graphics are ready, reply with one line: DONE and the beat count. Do not repeat the words of the speaker in your replies.',
  ].filter((l) => l !== '').join('\n');
}

/**
 * The music mood and the cover time of post.json into reel.json, which Claude cannot edit. A mood that the user (or the
 * template settings) chose stays. A bad value is left out. Returns the names of the values that changed.
 */
export function applyTuning(proj, { moodChosen = false } = {}) {
  const f = path.join(proj, 'reel.json'), reel = readJson(f), post = readJson(path.join(proj, 'post.json'));
  if (!reel || !post || typeof post !== 'object') return [];
  const done = [];
  if (!moodChosen && MUSIC_MOODS.includes(post.mood) && !(reel.music && reel.music.file)) { reel.music = { ...(reel.music || {}), mood: post.mood }; done.push('music.mood'); }
  if (typeof post.cover === 'number' && post.cover >= 0 && post.cover <= (+reel.duration || 0) - 0.1) { reel.cover = +post.cover.toFixed(3); done.push('cover'); }
  if (done.length) fs.writeFileSync(f, JSON.stringify(reel, null, 2) + '\n');
  return done;
}

/** post.json of Claude → {caption, hashtags}, or null. */
export function readPost(proj) {
  const j = readJson(path.join(proj, 'post.json'));
  if (!j || typeof j !== 'object') return null;
  const caption = typeof j.caption === 'string' ? noAt(j.caption.trim()).slice(0, 4000) : '';
  const hashtags = (Array.isArray(j.hashtags) ? j.hashtags : []).filter((t) => typeof t === 'string').map((t) => t.replace(/[\s#]+/g, '').slice(0, 79)).filter(Boolean).slice(0, 30);
  return caption || hashtags.length ? { caption, hashtags } : null;
}
