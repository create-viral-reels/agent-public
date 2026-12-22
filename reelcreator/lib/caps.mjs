// Capability report for /hello (contract §5.2).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { AGENT_VERSION, SLOTS } from './config.mjs';
import { runProcess, wrapperEnv, isExecutable } from './env.mjs';
import { claudeVersion } from './claude.mjs';
import { aiProviders } from './minimax.mjs';
import { blenderStatus, threeDSupported } from './jobs/studio_render.mjs';
import { voiceboxInfo } from './voicebox.mjs';

function sysctl(name) {
  try { return execFileSync('/usr/sbin/sysctl', ['-n', name], { encoding: 'utf8' }).trim(); } catch { return null; }
}

/** `blender3d()`: is Blender HD 3D usable (tests inject it; default: switched on, an Apple Silicon Mac, Blender
 *  ready). An Intel Mac never lists 3d-story or cvr-film (Blender 5 has no Intel Mac build). */
export function engineInfo(P, { blender3d = () => threeDSupported() && blenderStatus().ok } = {}) {
  const cli = path.join(P.engineDir, 'cli.mjs');
  let version = null;
  try { version = JSON.parse(fs.readFileSync(path.join(P.engineDir, 'package.json'), 'utf8')).version || null; } catch { /* missing */ }
  const installed = fs.existsSync(cli) && isExecutable(P.cvrReel) && !!version;
  let styles = [];
  try {
    const d = path.join(P.engineDir, 'styles');
    styles = fs.readdirSync(d).filter((x) => /^[a-z0-9][a-z0-9-]{0,63}$/.test(x) && fs.existsSync(path.join(d, x, 'style.json'))).sort();
  } catch { /* no styles */ }
  try {   // the CVR Studio reel templates (lib/jobs/studio_render.mjs); a template that needs Blender only when Blender is ready
    const b = path.join(P.engineDir, 'studio', 'styles');
    if (fs.existsSync(path.join(P.engineDir, 'studio', 'node_modules', 'playwright', 'package.json'))) {
      let blender;
      for (const x of fs.readdirSync(b)) {
        if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(x) || styles.includes(x)) continue;
        let st; try { st = JSON.parse(fs.readFileSync(path.join(b, x, 'style.json'), 'utf8')); } catch { continue; }
        if (st.requires && st.requires.blender) { blender ??= !!blender3d(); if (!blender) continue; }
        styles.push(x);
      }
      styles.sort();
    }
  } catch { /* no CVR Studio engine */ }
  return { installed, version, styles };
}

export async function ffmpegVersion(P) {
  if (!isExecutable(P.ffmpeg) || !isExecutable(P.ffprobe)) return null;
  try {
    const r = await runProcess(P.ffmpeg, ['-hide_banner', '-version'], { env: wrapperEnv(), timeoutMs: 15_000 });
    const m = /ffmpeg version (\S+)/.exec(r.stdout);
    return m ? m[1] : (r.code === 0 ? 'unknown' : null);
  } catch { return null; }
}

export function diskFreeGb(dir) {
  try {
    const s = fs.statfsSync(dir);
    return Math.round((s.bavail * s.bsize) / 2 ** 30 * 10) / 10;
  } catch { return null; }
}

/** HyperFrames (second renderer): installed when the wrapper, the CLI, its Chrome and the local assets exist. */
export function hyperframesInfo(P) {
  let version = null;
  try { version = JSON.parse(fs.readFileSync(path.join(P.hfDir, 'node_modules', 'hyperframes', 'package.json'), 'utf8')).version || null; } catch { /* missing */ }
  let chrome = false;
  try { const b = fs.readFileSync(path.join(P.hfDir, 'browser-path'), 'utf8').trim(); chrome = !!b && isExecutable(b); } catch { /* missing */ }
  const assets = fs.existsSync(path.join(P.hfDir, 'assets', 'gsap.min.js'));
  return { installed: !!version && chrome && assets && isExecutable(P.cvrHf), version };
}

/** Carousels (engine `carousel` command): installed when the engine is and ships its carousel renderer. */
export function carouselInfo(P) {
  const files = ['carousel/runtime.js', 'carousel/carousel.css', 'lib/carousel-render.mjs'];
  return { installed: engineInfo(P).installed && files.every((f) => fs.existsSync(path.join(P.engineDir, f))) };
}

/** Static-ish facts; claude status and jobs are added by the caller. */
export async function collectCaps(P) {
  const eng = engineInfo(P);
  const ffmpeg = await ffmpegVersion(P);
  const perf = Number(sysctl('hw.perflevel0.physicalcpu')) || null;
  return {
    agentVersion: AGENT_VERSION,
    platform: `darwin-${process.arch === 'arm64' ? 'arm64' : 'x64'}`,
    cores: os.cpus().length,
    perfCores: perf,
    ramGb: Math.round(os.totalmem() / 2 ** 30),
    diskFreeGb: diskFreeGb(fs.existsSync(P.root) ? P.root : os.homedir()),
    node: process.versions.node,
    ffmpeg,
    claudeVersion: await claudeVersion(P),
    ai_providers: await aiProviders(),   // claude, plus minimax when `mcode --version` works on this Mac
    engine: { installed: eng.installed, version: eng.version },
    hyperframes: hyperframesInfo(P),
    carousel: carouselInfo(P),
    transcode: { installed: !!ffmpeg },   // reel_transcode: the small copy of an old reel (lib/jobs/reel_transcode.mjs)
    // the reel edit (lib/jobs/reel_edit.mjs, reel_strip.mjs): the engine's `studio scenes` and ffmpeg
    reelEdit: { installed: !!ffmpeg && fs.existsSync(path.join(P.engineDir, 'studio', 'tools', 'scenes.mjs')), hf: true, marks: true },   // marks: the region marks of the frame editor (lib/jobs/marks.mjs)
    styles: eng.styles,
    // the voices of this Mac: Voicebox (lib/voicebox.mjs; installed by setup.sh, its server started for a voice job)
    voice: { voicebox: await voiceboxInfo(P) },
    slots: { render: SLOTS.render, claude: SLOTS.claude },
  };
}

/** Hash of what matters for scheduling (free disk rounded to whole GB, checkedAt ignored). */
export function capsHash(hello) {
  const h = { ...hello, diskFreeGb: hello.diskFreeGb == null ? null : Math.floor(hello.diskFreeGb), jobs: undefined };
  if (h.claude) h.claude = { loggedIn: h.claude.loggedIn, email: h.claude.email, subscriptionType: h.claude.subscriptionType };
  return crypto.createHash('sha256').update(JSON.stringify(h)).digest('hex');
}
