// Paths, versions and tunables (contract §1, §8). Every path can be moved by an env var so tests run in a temp dir.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const AGENT_VERSION = '0.1.0';
export const MIN_NODE = [22, 13];
export const SLOTS = { render: 1, claude: 2, login: 1 };
export const JOB_SLOT = {
  render: 'render', inspire: 'claude', research: 'claude', claude_ask: 'claude',
  face_prepare: 'render',        // a face video: the clean copy, the words, the face track, the cuts: lib/jobs/face_prepare.mjs
  claude_login: 'login', claude_logout: 'login', render_import: 'login',
  hf_render: 'render', motion_preview: 'render',   // HyperFrames (second renderer): lib/jobs/hf_render.mjs
  carousel_render: 'render',   // carousels: lib/jobs/carousel_render.mjs
  kit_draw: 'claude',            // a kit image drawn by the engine: lib/jobs/kit_draw.mjs (server slot: claude)
  template_create: 'render',     // a new template from a source reel: lib/jobs/template_create.mjs
  reel_transcode: 'login',       // the small copy of an old reel, ffmpeg only (the light slot): lib/jobs/reel_transcode.mjs
  reel_strip: 'login',           // the frame strip of an old reel, ffmpeg only (reel edit): lib/jobs/reel_strip.mjs
  voice_preview: 'login',        // Voicebox voice samples for the voice list: lib/jobs/voice_preview.mjs
  narration: 'login',            // the voice of a campaign reel, before its render: lib/jobs/narration.mjs
  note_text: 'login',            // the words of a voice note, on this Mac: lib/jobs/note_text.mjs
};
export const ALLOWED_PLATFORMS = ['darwin-arm64', 'darwin-x64'];

export function defaultRoot() {
  return path.join(os.homedir(), 'Library', 'Application Support', 'CreateViralReels');
}

/** All locations the agent touches. `env` defaults to process.env. */
export function paths(env = process.env) {
  const root = env.CVR_ROOT || defaultRoot();
  const stateDir = env.RC_STATE_DIR || path.join(root, 'reelcreator-state');
  const logDir = env.RC_LOG_DIR || path.join(os.homedir(), 'Library', 'Logs', 'CreateViralReels');
  return {
    root,
    bin: path.join(root, 'bin'),
    cvrClaude: path.join(root, 'bin', 'cvr-claude'),
    claudeBin: path.join(root, 'claude', 'bin', 'claude'),
    cvrReel: path.join(root, 'bin', 'cvr-reel'),
    ffmpeg: path.join(root, 'runtime', 'ffmpeg', 'ffmpeg'),
    ffprobe: path.join(root, 'runtime', 'ffmpeg', 'ffprobe'),
    nodeDir: path.join(root, 'runtime', 'node', 'bin'),
    cvrHf: path.join(root, 'bin', 'cvr-hf'),                    // HyperFrames CLI wrapper (setup.sh write_hf_wrapper)
    hfDir: path.join(root, 'runtime', 'hyperframes'),
    engineDir: path.join(root, 'engine'),
    whisperBin: path.join(root, 'runtime', 'whisper', 'bin', 'whisper-cli'),   // setup.sh install_whisper
    modelsDir: env.STUDIO_MODELS_DIR || path.join(os.homedir(), 'Library', 'Application Support', 'CVR Studio', 'models'),   // the speech models: the folder of the engine
    legacyJobsDir: path.join(root, 'state', 'jobs'),
    workspace: path.join(root, 'workspace'),
    claudeHome: path.join(root, 'claude-home'),
    stateDir,
    dbFile: path.join(stateDir, 'reelcreator.db'),
    claudeMark: path.join(stateDir, 'claude-changed'),          // claude-ready.mjs writes it: the agent reads the sign-in again
    jobsDir: path.join(stateDir, 'jobs'),
    faceCache: path.join(stateDir, 'face-cache'),               // clips of face videos, 24 h (lib/jobs/face_common.mjs)
    shimDir: path.join(stateDir, 'shims'),
    logDir,
    logFile: path.join(logDir, 'reelcreator.log'),
  };
}

/**
 * The reel library: the folder where the Mac keeps a copy of each finished reel (lib/library.mjs), or null (off).
 * RC_LIBRARY_DIR (env) wins, then the one-line file <stateDir>/library-dir (setup.sh library-dir), else
 * ~/Movies/Create Viral Reels. "off" turns it off. Read at each job, so a change needs no restart.
 */
export function libraryDir(env = process.env, stateDir = paths(env).stateDir) {
  let v = env.RC_LIBRARY_DIR;
  if (v == null || v === '') {
    try { v = fs.readFileSync(path.join(stateDir, 'library-dir'), 'utf8').trim(); } catch { v = ''; }
  }
  v = String(v).trim();
  if (/^off$/i.test(v)) return null;
  if (!v) return path.join(os.homedir(), 'Movies', 'Create Viral Reels');
  if (v === '~' || v.startsWith('~/')) v = path.join(os.homedir(), v.slice(1));
  return path.resolve(v);
}

const num = (v, d) => (v != null && v !== '' && Number.isFinite(+v) ? +v : d);

/** Timing knobs (ms unless noted). Tests shrink them through env vars. */
export function tunables(env = process.env) {
  return {
    pollTimeoutMs: num(env.RC_POLL_TIMEOUT_MS, 40_000),        // server answers within 25 s
    backoffBaseMs: num(env.RC_BACKOFF_BASE_MS, 1000),
    backoffMaxMs: num(env.RC_BACKOFF_MAX_MS, 30_000),
    unknownRetryMs: num(env.RC_UNKNOWN_RETRY_MS, 120_000),      // the server does not know this Mac: ask it slowly
    statusEveryMs: num(env.RC_STATUS_EVERY_MS, 5 * 60_000),
    cancelWaitMs: num(env.RC_CANCEL_WAIT_MS, 5000),             // a cancelled job's handler gets this long to stop, then the job ends anyway
    stopGraceMs: num(env.RC_STOP_GRACE_MS, 20_000),             // on SIGTERM: time a running job gets to finish (plist ExitTimeOut 45 s)
    pruneEveryMs: num(env.RC_PRUNE_EVERY_MS, 60_000),
    faceCacheTtlMs: num(env.RC_FACE_CACHE_TTL_MS, 24 * 3600_000),
    faceMinDiskGb: num(env.RC_FACE_MIN_DISK_GB, 5),             // free disk that a face job needs
    faceTimeoutMs: num(env.RC_FACE_TIMEOUT_MS, 20 * 60_000),    // face_prepare: the limit of the server
    speechModels: env.RC_SPEECH_MODELS ? JSON.parse(env.RC_SPEECH_MODELS) : undefined,   // tests: other models than lib/jobs/speech_models.mjs
    workDirTtlMs: num(env.RC_WORKDIR_TTL_MS, 24 * 3600_000),
    keepUploadFailedMs: num(env.RC_KEEP_UPLOAD_FAILED_MS, 7 * 24 * 3600_000),   // a reel that failed only at upload: kept for a Retry
    serverRetryMs: num(env.RC_SERVER_RETRY_MS ?? env.RC_UPLOAD_RETRY_MS, 15 * 60_000),   // a down server is waited out this long (lib/retry.mjs)
    loginCodeWaitMs: num(env.RC_LOGIN_WAIT_MS, 15 * 60_000),
    loginUrlWaitMs: num(env.RC_LOGIN_URL_WAIT_MS, 45_000),
    loginResultWaitMs: num(env.RC_LOGIN_RESULT_WAIT_MS, 40_000),
    loginSettleMs: num(env.RC_LOGIN_SETTLE_MS, 2000),
    renderTimeoutMs: num(env.RC_RENDER_TIMEOUT_MS, 30 * 60_000),
    hfCheckTimeoutMs: num(env.RC_HF_CHECK_TIMEOUT_MS, 6 * 60_000),
    renderWorkers: env.RC_RENDER_WORKERS ? Math.max(1, Math.min(8, +env.RC_RENDER_WORKERS | 0)) : null,
    ffTimeoutMs: num(env.RC_FF_TIMEOUT_MS, 300_000),
    sttRetryMs: env.RC_STT_RETRY_MS ? num(env.RC_STT_RETRY_MS, 2000) : undefined,
    sttTimeoutMs: num(env.RC_STT_TIMEOUT_MS, 180_000),
    elevenApi: (env.RC_ELEVENLABS_API || 'https://api.elevenlabs.io').replace(/\/+$/, ''),
    progressMinMs: num(env.RC_PROGRESS_MIN_MS, 1000),
    logFlushMs: num(env.RC_LOG_FLUSH_MS, 500),           // live-log batches (kind log in the outbox)
  };
}

export function nodeOk(version = process.versions.node) {
  const [a, b] = version.split('.').map(Number);
  return a > MIN_NODE[0] || (a === MIN_NODE[0] && b >= MIN_NODE[1]);
}
