// CVR Film (cvr-film) in the studio job, without Blender: the film folder before Claude, the prompt, the allowed film
// commands (only with STUDIO_3D_ENABLED, never `film stop`), the stops or the draft final after Claude, and the check
// that the final frames reached the reel's footage "film". The studio commands are mocked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildArgs, FILM_ALLOWED } from '../lib/claude.mjs';
import { prepareFilm, renderFilm, filmFootage, studioPrompt, stopChangePrompt, FILM_TIMEOUT_MS } from '../lib/jobs/studio_render.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'rc-film-'));
const proj = () => { const d = tmp(); fs.mkdirSync(path.join(d, 'build'), { recursive: true }); return d; };
const withFilm = (d) => { fs.mkdirSync(path.join(d, 'film'), { recursive: true }); fs.writeFileSync(path.join(d, 'film', 'film.py'), '# film'); return d; };
const putFootage = (d, frames = 4) => {
  fs.mkdirSync(path.join(d, 'footage', 'film'), { recursive: true });
  for (let i = 1; i <= frames; i++) fs.writeFileSync(path.join(d, 'footage', 'film', `${String(i).padStart(5, '0')}.jpg`), 'x');
  fs.writeFileSync(path.join(d, 'footage', 'index.json'), JSON.stringify({ film: { fps: 25, frames, w: 1080, h: 1920, dur: frames / 25, src: 'film/render/final', film: true } }));
};
const allowedOf = (args) => { const at = args.indexOf('--allowedTools'); return args.slice(at + 1, args.findIndex((x, i) => i > at && x.startsWith('--')) >>> 0); };
const ctxOf = (answers = []) => ({ progress() {}, upload: async () => {}, sleep: async () => {},
  step: async (s) => (s === 'stops_waiting' ? { stopAnswer: answers.shift() || { answer: 'continue' } } : { wait: true }) });

test('studio preset: the film commands only with 3D on, the narrowest list, never film stop or blender stop', () => {
  const spec = { preset: 'studio', prompt: 'p', system: 's', timeoutSec: 60 };
  const on = allowedOf(buildArgs(spec, { jobDir: '/tmp/ws', threeD: true }));
  assert.deepEqual(FILM_ALLOWED, ['new', 'check', 'preview', 'stage', 'kits']);
  for (const c of FILM_ALLOWED) assert.ok(on.includes(`Bash(node studio/tools/studio.mjs film ${c}:*)`), c);
  assert.equal(on.filter((x) => /studio\.mjs film/.test(x)).length, FILM_ALLOWED.length, 'no other film command');
  assert.ok(!on.some((x) => /(film|blender) stop|film:\*|film render|film doctor/.test(x)), 'never stop, no bare film, no render or doctor');
  const off = allowedOf(buildArgs(spec, { jobDir: '/tmp/ws', threeD: false }));
  assert.ok(!off.some((x) => /studio\.mjs film/.test(x)), 'no film command while 3D is off');
});

test('STUDIO_3D_ENABLED: off by default, on only with STUDIO_3D_ENABLED=1 in the environment', () => {
  const flags = path.join(HERE, '..', 'lib', 'flags.mjs');
  const read = (v) => {
    const env = { ...process.env }; delete env.STUDIO_3D_ENABLED; if (v != null) env.STUDIO_3D_ENABLED = v;
    return spawnSync(process.execPath, ['--input-type=module', '-e', `import { STUDIO_3D_ENABLED } from ${JSON.stringify(flags)}; process.stdout.write(String(STUDIO_3D_ENABLED))`], { env, encoding: 'utf8' }).stdout;
  };
  assert.equal(read(null), 'false');
  assert.equal(read('true'), 'false');
  assert.equal(read('1'), 'true');
});

test('studio prompt: CVR Film edits film/film.py from the generated file, checks and previews it, never renders or answers a stop', () => {
  const a = { style: 'cvr-film', lang: 'en', lenSec: 30, draft: false };
  const p = studioPrompt(a, { voiced: true, blender: true });
  assert.match(p, /already ran node studio\/tools\/studio\.mjs film new videos\/reel/);
  assert.match(p, /Edit videos\/reel\/film\/film\.py/);
  assert.match(p, /film check videos\/reel --cam/);
  assert.match(p, /film preview videos\/reel --times/);
  assert.match(p, /never run node studio\/tools\/studio\.mjs film stage or node studio\/tools\/studio\.mjs film stop/);
  assert.match(p, /cf\.film\(s, 'film'\)/);
  assert.doesNotMatch(p, /shots\/plan\.json|blender render/, 'not the 3D Story shot steps');
  const story = studioPrompt({ ...a, style: '3d-story' }, { voiced: true, blender: true });
  assert.match(story, /shots\/plan\.json/);
  assert.doesNotMatch(story, /film new/);
  assert.match(stopChangePrompt('draft', 'slower camera', 'film'), /film preview videos\/reel --times/);
  assert.doesNotMatch(stopChangePrompt('draft', 'x', 'blender'), /film preview/);
});

test('prepareFilm: runs film new reel; a failure is logged, a cancel stops the job', async () => {
  const calls = [], logs = [];
  await prepareFilm({ log: (k, t) => logs.push([k, t]), studio: async (args) => { calls.push(args.join(' ')); } });
  assert.deepEqual(calls, ['film new reel']);
  assert.equal(logs[0][0], 'info');
  await prepareFilm({ log: (k, t) => logs.push([k, t]), studio: async () => { throw Object.assign(new Error('film new failed: no kit'), { type: 'internal' }); } });
  assert.deepEqual(logs.at(-1), ['warn', 'CVR Film: film new failed: no kit']);
  await assert.rejects(prepareFilm({ log() {}, studio: async () => { throw Object.assign(new Error('Canceled.'), { type: 'canceled' }); } }), /Canceled/);
});

test('filmFootage: the index entry only when its frames are on disk', () => {
  const d = proj();
  assert.equal(filmFootage(d), null);
  putFootage(d, 3);
  assert.deepEqual([filmFootage(d).frames, filmFootage(d).w], [3, 1080]);
  fs.rmSync(path.join(d, 'footage', 'film', '00001.jpg'));
  assert.equal(filmFootage(d), null);
});

test('renderFilm: no film.py is bad output; a draft reel renders one final at draft settings', async () => {
  const ops = (calls, onStage) => ({ log() {}, claude: async () => {}, studio: async (args, o) => { calls.push([args.join(' '), o.timeoutMs]); if (onStage) onStage(args); } });
  await assert.rejects(renderFilm(ctxOf(), proj(), { draft: true }, ops([])), (e) => e.type === 'bad_output' && /film\/film\.py/.test(e.message));
  const d = withFilm(proj()), calls = [];
  const f = await renderFilm(ctxOf(), d, { draft: true, stops: ['look'] }, ops(calls, () => putFootage(d, 5)));
  assert.deepEqual(calls, [['film stage reel --stops none --quality draft', FILM_TIMEOUT_MS]]);
  assert.equal(f.frames, 5);
  const d2 = withFilm(proj());
  await assert.rejects(renderFilm(ctxOf(), d2, { draft: true }, ops([])), (e) => e.type === 'internal' && /did not reach the reel/.test(e.message));
});

test('renderFilm: the stops look → stills → draft (a change asks Claude), then the final as footage "film"', async () => {
  const d = withFilm(proj()), calls = [], prompts = [], stills = [];
  const states = ['look', 'look', 'stills', 'draft'].map((stage) => ({ stage, status: 'waiting', stills: [] }));
  const ops = {
    log() {}, claude: async (p) => { prompts.push(p); },
    studio: async (args) => {
      calls.push(args.join(' '));
      if (args[1] !== 'stage') return;
      const st = states.shift() || { stage: 'final', status: 'done', stills: [] };
      if (st.status === 'done') putFootage(d, 8);
      fs.writeFileSync(path.join(d, 'build', 'stops.json'), JSON.stringify(st));
    },
  };
  const ctx = { ...ctxOf([{ answer: 'change', note: 'warmer lamp' }]), upload: async (f) => stills.push(...f) };
  const f = await renderFilm(ctx, d, { draft: false, stops: ['look', 'stills', 'draft'] }, ops);
  assert.deepEqual(calls, [
    'film stage reel --stops look,stills,draft', 'film stop reel change --note warmer lamp',
    'film stage reel --stops look,stills,draft', 'film stop reel continue',
    'film stage reel --stops look,stills,draft', 'film stop reel continue',
    'film stage reel --stops look,stills,draft', 'film stop reel continue',
    'film stage reel --stops look,stills,draft',
  ]);
  assert.equal(prompts.length, 1);
  assert.match(prompts[0], /warmer lamp/);
  assert.ok(!calls.some((c) => /--quality/.test(c)), 'a real reel renders the final at full quality');
  assert.equal(f.frames, 8);
});

test('the studio job: CVR Film steps are wired in order (film new after the voice, renderFilm before the reel render)', () => {
  const src = fs.readFileSync(path.join(HERE, '..', 'lib', 'jobs', 'studio_render.mjs'), 'utf8');
  const body = src.slice(src.indexOf('export async function run(ctx)'));
  const at = (re) => { const m = re.exec(body); assert.ok(m, String(re)); return m.index; };
  const voice = at(/await runVoice\(ctx, ws, plan/), neu = at(/await prepareFilm\(/), claude = at(/await runGuarded\(ctx, proj, spec, claudeOpts/);
  const film = at(/await renderFilm\(ctx, proj, \{ draft: a\.draft, stops \}/), render = at(/\['render', NAME/), exp = at(/\['export', NAME, '--phone'/);
  assert.ok(voice < neu && neu < claude && claude < film && film < render && render < exp);
});
