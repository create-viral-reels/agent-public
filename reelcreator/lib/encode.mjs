// The two video files of a finished reel. Each is encoded ONCE from the render output, with the agent's own ffmpeg:
//   preview.mp4 (file kind "preview"): small, for the panel players. Max 720 px wide, H.264 Main, CRF 26 (capped at
//               2 Mb/s), AAC 96 kb/s, +faststart. About 3-8 MB for 45 s.
//   video.mp4   (file kind "video"): the Instagram master. Max 1080x1920, max 30 fps, H.264 High level 4.1, yuv420p,
//               9 Mb/s VBR (maxrate 12M, bufsize 16M), AAC-LC 48 kHz stereo 128 kb/s, BT.709 tags, +faststart.
// Both: never upscaled (width = min(target, source width), height keeps the aspect), a key frame every 2 s, closed GOP
// (the x264 default), limited (tv) range. The renders are full-range yuvj420p: scale converts them to tv range BT.709.
//
// Instagram Reels limits (Instagram Graph API, IG User Media, "Reel Specifications",
// https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media, read 2026-12-18):
//   container MOV or MP4, no edit lists, moov atom at the front of the file; H.264 or HEVC, progressive scan,
//   closed GOP, 4:2:0 chroma; 23-60 fps; max 1920 columns; video VBR 25 Mb/s max; AAC, 48 kHz max, mono or stereo,
//   128 kb/s; 3 s to 15 min; 300 MB max. 9:16 is recommended. The master stays well inside all of them.
import fs from 'node:fs';
import path from 'node:path';
import { runProcess, wrapperEnv } from './env.mjs';
import { JobError } from './claude.mjs';
import * as L from './log.mjs';

export const MASTER = { width: 1080, maxFps: 30, profile: 'high', level: '4.1', bitrate: '9M', maxrate: '12M', bufsize: '16M', audio: '128k' };
export const PREVIEW = { width: 720, maxFps: 30, profile: 'main', crf: 26, maxrate: '2M', bufsize: '4M', audio: '96k' };
const COLOR = ['-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv'];

/** "30/1" | "30000/1001" | 30 → frames per second, or null. */
export function fpsOf(rate) {
  if (typeof rate === 'number') return Number.isFinite(rate) && rate > 0 ? rate : null;
  const m = /^(\d+)(?:\/(\d+))?$/.exec(String(rate || '').trim());
  if (!m) return null;
  const v = +m[1] / (m[2] ? +m[2] : 1);
  return Number.isFinite(v) && v > 0 ? v : null;
}

/** The video filter: an fps cap (only when the source is faster), a no-upscale scale to tv-range BT.709, yuv420p. */
function filter(width, srcFps, maxFps) {
  const f = [];
  if (srcFps && srcFps > maxFps + 0.01) f.push(`fps=${maxFps}`);
  f.push(`scale=w='min(${width},iw)':h=-2:flags=lanczos:out_range=tv:out_color_matrix=bt709`, 'format=yuv420p',
    'setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709');   // the tags (frame values win over -color_*)
  return f.join(',');
}

const gop = (srcFps, maxFps) => String(Math.round(2 * Math.min(srcFps || maxFps, maxFps)));
const HEAD = ['-nostdin', '-hide_banner', '-y', '-v', 'error'];

/** ffmpeg arguments for the Instagram master (info: {fps} of the source). */
export function masterArgs(src, out, info = {}) {
  const M = MASTER, fps = fpsOf(info.fps);
  return [...HEAD, '-i', src, '-map', '0:v:0', '-map', '0:a:0?', '-vf', filter(M.width, fps, M.maxFps),
    '-c:v', 'libx264', '-preset', 'medium', '-profile:v', M.profile, '-level:v', M.level,
    '-b:v', M.bitrate, '-maxrate', M.maxrate, '-bufsize', M.bufsize, '-g', gop(fps, M.maxFps), ...COLOR,
    '-c:a', 'aac', '-b:a', M.audio, '-ar', '48000', '-ac', '2', '-movflags', '+faststart', out];
}

/** ffmpeg arguments for the small panel preview. */
export function previewArgs(src, out, info = {}) {
  const V = PREVIEW, fps = fpsOf(info.fps);
  return [...HEAD, '-i', src, '-map', '0:v:0', '-map', '0:a:0?', '-vf', filter(V.width, fps, V.maxFps),
    '-c:v', 'libx264', '-preset', 'medium', '-profile:v', V.profile, '-crf', String(V.crf),
    '-maxrate', V.maxrate, '-bufsize', V.bufsize, '-g', gop(fps, V.maxFps), ...COLOR,
    '-c:a', 'aac', '-b:a', V.audio, '-ar', '48000', '-ac', '2', '-movflags', '+faststart', out];
}

/** {fps, width, height, durationSec} of a video (nulls when ffprobe fails). */
export async function probeVideo(P, file, signal) {
  try {
    const r = await runProcess(P.ffprobe, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file],
      { env: wrapperEnv(), timeoutMs: 60_000, signal });
    const j = JSON.parse(r.stdout || '{}');
    const v = (j.streams || []).find((s) => s.codec_type === 'video') || {};
    const d = parseFloat((j.format || {}).duration);
    return { fps: fpsOf(v.avg_frame_rate) || fpsOf(v.r_frame_rate), width: v.width ?? null, height: v.height ?? null,
      durationSec: Number.isFinite(d) ? d : null };
  } catch { return { fps: null, width: null, height: null, durationSec: null }; }
}

function linkOrCopy(src, dst) {
  fs.rmSync(dst, { force: true });
  try { fs.linkSync(src, dst); } catch { fs.copyFileSync(src, dst); }
}

/**
 * Make dir/video.mp4 (master) and dir/preview.mp4 from the render output `src`. Never fails the job for an encode
 * error: a failed master falls back to the render output itself, a failed preview is left out (the panel then plays
 * the master). Returns {video, preview, videoBytes, previewBytes} (preview null when there is none).
 */
export async function makeReelFiles(ctx, src, dir = ctx.dir) {
  const { P, signal, onSpawn } = ctx;
  const say = (kind, text) => { try { if (typeof ctx.log === 'function') ctx.log(kind, text); } catch { /* ignore */ } };
  const info = await probeVideo(P, src, signal);
  const timeoutMs = Math.max(5 * 60_000, Math.round((info.durationSec || 60) * 20_000));
  const run = async (args, out, label) => {
    const tmp = out.replace(/\.mp4$/, '.part.mp4');
    const a = args.slice(); a[a.length - 1] = tmp;
    fs.rmSync(tmp, { force: true });
    let r;
    try {
      r = await runProcess(P.ffmpeg, a, { env: wrapperEnv(), timeoutMs, signal, onSpawn, cwd: dir });
    } catch (e) {   // no ffmpeg (missing path, ENOENT, EACCES): same fallback as a failed encode
      r = { code: null, stderr: e && e.message, timedOut: false, aborted: !!signal?.aborted };
    }
    if (r.aborted) { fs.rmSync(tmp, { force: true }); throw new JobError('canceled', 'Canceled.'); }
    if (r.code !== 0 || !fs.existsSync(tmp) || !fs.statSync(tmp).size) {
      fs.rmSync(tmp, { force: true });
      const why = r.timedOut ? 'timed out' : String(r.stderr || '').trim().split('\n').slice(-2).join(' | ').split(dir).join('<job>').slice(0, 300);
      L.warn('encode failed', { jobId: ctx.id, label, code: r.code, why });
      say('warn', `ffmpeg could not make the ${label}: ${why || `exit ${r.code}`}`);
      return false;
    }
    fs.renameSync(tmp, out);
    return true;
  };
  ctx.progress?.('export', 'Encoding the Instagram file', 99);
  const video = path.join(dir, 'video.mp4'), preview = path.join(dir, 'preview.mp4');
  if (!(await run(masterArgs(src, video, info), video, 'Instagram file'))) linkOrCopy(src, video);
  ctx.progress?.('export', 'Encoding the preview', 99);
  const hasPreview = await run(previewArgs(src, preview, info), preview, 'preview');
  if (!hasPreview) fs.rmSync(preview, { force: true });
  const mb = (f) => (fs.statSync(f).size / 1048576).toFixed(1);
  say('info', `Encoded: Instagram file ${mb(video)} MB${hasPreview ? `, preview ${mb(preview)} MB` : ''} (render ${mb(src)} MB)`);
  return { video: 'video.mp4', preview: hasPreview ? 'preview.mp4' : null, videoBytes: fs.statSync(video).size,
    previewBytes: hasPreview ? fs.statSync(preview).size : null };
}
