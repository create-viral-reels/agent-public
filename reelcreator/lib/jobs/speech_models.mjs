// The speech models of the offline words (face_prepare.mjs). They download at their first use only, with a fixed size and a
// fixed sha256. A download that stops keeps its partial file, and the next try continues it. The files are the
// models of the engine (studio/tools/lib/offline-stt.mjs), in the same folder.
//   turbo  574 MB  writes down the words of each language
//   small  488 MB  English only: the engine compares the two answers and adds a word that the first model missed
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { JobError } from '../claude.mjs';
import { freeBytes, isDiskFull, stop } from './face_common.mjs';

const BASE = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/';
export const SPEECH_MODELS = {
  turbo: { file: 'ggml-large-v3-turbo-q5_0.bin', size: 574041195, sha256: '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2', url: `${BASE}ggml-large-v3-turbo-q5_0.bin` },
  small: { file: 'ggml-small.bin', size: 487601967, sha256: '1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b', url: `${BASE}ggml-small.bin` },
};
const MB = 1e6, KEEP_FREE = 2 * 2 ** 30;   // the disk space that stays free after a download
const sizeOf = (f) => { try { return fs.statSync(f).size; } catch { return 0; } };
const fileHash = async (f) => { const h = crypto.createHash('sha256'); for await (const c of fs.createReadStream(f)) h.update(c); return h.digest('hex'); };
const canceled = () => new JobError('canceled', 'Canceled.');

const list = (ctx) => (ctx.t && ctx.t.speechModels) || SPEECH_MODELS;
export const haveSpeechModel = (ctx, name) => { const m = list(ctx)[name]; return !m || sizeOf(path.join(ctx.P.modelsDir, m.file)) === m.size; };

/**
 * One model into P.modelsDir. onProgress(done, total) in bytes. tries = the tries in a row that bring no new byte.
 * Returns {file, downloaded}: the bytes that came now. Throws JobError; the partial file stays, except when its hash is wrong.
 */
export async function getSpeechModel(ctx, name, { onProgress = () => {}, tries = 5, stallMs = 60_000, waitMs = 2000 } = {}) {
  const m = list(ctx)[name], file = path.join(ctx.P.modelsDir, m.file), part = `${file}.partial`;
  if (haveSpeechModel(ctx, name)) return { file, downloaded: 0 };
  fs.mkdirSync(ctx.P.modelsDir, { recursive: true });
  const free = freeBytes(ctx.P.modelsDir);
  if (free != null && free < m.size - sizeOf(part) + (ctx.t.speechFreeBytes ?? KEEP_FREE)) throw stop('disk_full');
  let failed = 0, downloaded = 0, wrong = 0;
  for (;;) {
    if (ctx.signal.aborted) throw canceled();
    let at = sizeOf(part), got = 0, why = '';
    if (at > m.size) { fs.rmSync(part, { force: true }); at = 0; }
    if (at < m.size) {
      const quiet = new AbortController(); let timer = null;
      const alive = () => { clearTimeout(timer); timer = setTimeout(() => quiet.abort(), stallMs); };
      let fd = null;
      try {
        alive();
        const r = await fetch(m.url, { headers: at ? { Range: `bytes=${at}-`, 'Accept-Encoding': 'identity' } : { 'Accept-Encoding': 'identity' }, signal: AbortSignal.any([ctx.signal, quiet.signal]) });
        if (r.status !== 200 && r.status !== 206) { await r.body?.cancel().catch(() => {}); throw new Error(`HTTP ${r.status}`); }
        const from = r.status === 206 ? +(/^bytes (\d+)-/.exec(r.headers.get('content-range') || '') || [])[1] : 0;
        if (from !== at && from !== 0) { await r.body.cancel().catch(() => {}); throw new Error('the server sent another part of the file'); }
        fd = fs.openSync(part, from === at && at ? 'a' : 'w', 0o644); at = from;   // no range support: the file starts again
        for await (const c of r.body) {
          alive();
          if (at + got + c.length > m.size) throw new Error('the file is larger than expected');
          fs.writeSync(fd, c); got += c.length; onProgress(at + got, m.size);
        }
      } catch (e) {
        if (ctx.signal.aborted) throw canceled();
        if (isDiskFull(`${e.code} ${e.message}`)) { fs.closeSync(fd); fd = null; fs.rmSync(part, { force: true }); throw stop('disk_full'); }
        why = quiet.signal.aborted ? 'no data' : e.message;
      } finally { clearTimeout(timer); if (fd != null) fs.closeSync(fd); }
    }
    downloaded += got;
    if (sizeOf(part) === m.size) {
      if (await fileHash(part) === m.sha256) { fs.renameSync(part, file); return { file, downloaded }; }
      fs.rmSync(part, { force: true }); why = 'the checksum is wrong';
      if (++wrong > 1) throw new JobError('internal', 'The speech model did not match its checksum. Nothing was kept.');
    }
    failed = got ? 1 : failed + 1;
    if (failed >= tries) throw new JobError('internal', `The download of the speech model stopped at ${Math.round(sizeOf(part) / MB)} of ${Math.round(m.size / MB)} MB. Try again: it continues.`);
    ctx.log('warn', `Speech model: the download stopped at ${Math.round(sizeOf(part) / MB)} MB (${why || 'the connection closed'}). It continues.`);
    await ctx.sleep(waitMs * failed);
  }
}
