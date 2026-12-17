// JSON-lines log (contract §8): ~/Library/Logs/CreateViralReels/reelcreator.log, rotated at 10 MB × 5, masked.
// Callers never pass prompts, scripts, codes or keys; masking is the second line of defence.
import fs from 'node:fs';
import path from 'node:path';
import { mask } from './mask.mjs';

const MAX_BYTES = 10 * 1024 * 1024;
const KEEP = 5;

let file = null;
let toStderr = false;
let written = 0;

export function initLog(logFile, { stderr = false } = {}) {
  file = logFile;
  toStderr = stderr;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    written = fs.existsSync(file) ? fs.statSync(file).size : 0;
  } catch { written = 0; }
}

function rotate() {
  try {
    for (let i = KEEP - 1; i >= 1; i--) {
      const a = `${file}.${i}`;
      if (fs.existsSync(a)) fs.renameSync(a, `${file}.${i + 1}`);
    }
    fs.renameSync(file, `${file}.1`);
    const last = `${file}.${KEEP + 1}`;
    if (fs.existsSync(last)) fs.rmSync(last, { force: true });
  } catch { /* best effort */ }
  written = 0;
}

export function log(level, msg, fields = {}) {
  const line = mask(JSON.stringify({ t: new Date().toISOString(), level, msg, ...fields })) + '\n';
  if (toStderr) process.stderr.write(line);
  if (!file) return;
  try {
    if (written + line.length > MAX_BYTES) rotate();
    fs.appendFileSync(file, line, { mode: 0o600 });
    written += Buffer.byteLength(line);
  } catch { /* logging never breaks the agent */ }
}

export const info = (msg, f) => log('info', msg, f);
export const warn = (msg, f) => log('warn', msg, f);
export const error = (msg, f) => log('error', msg, f);
