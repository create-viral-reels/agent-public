// Fake ffmpeg / ffprobe (first argument says which). FAKE_DIR/config.json: {probe:{…ffprobe JSON…}, frames:N, scenes:N}
import fs from 'node:fs';
import path from 'node:path';

const DIR = process.env.FAKE_DIR;
const cfg = (() => { try { return JSON.parse(fs.readFileSync(path.join(DIR, 'config.json'), 'utf8')); } catch { return {}; } })();
const [tool, ...args] = process.argv.slice(2);
fs.appendFileSync(path.join(DIR, 'ff-calls.jsonl'), JSON.stringify({ tool, args }) + '\n');

if (tool === 'ffprobe') {
  console.log(JSON.stringify(cfg.probe || {
    streams: [{ codec_type: 'video', width: 720, height: 1280, duration: '12.0' }, { codec_type: 'audio' }],
    format: { duration: '12.000' },
  }));
} else if (args.includes('-version')) {
  console.log('ffmpeg version 9.1-fake Copyright (c)');
} else {
  const out = args[args.length - 1];
  if (out.endsWith('%d.jpg')) {
    for (let i = 1; i <= (cfg.frames ?? 3); i++) fs.writeFileSync(out.replace('%d', String(i)), Buffer.from(`jpeg-${i}`));
  } else if (out.endsWith('.mp4') && args.includes('-c:v') && !cfg.encodeFail) {
    // lib/encode.mjs: the Instagram master is half the render, the preview (CRF) a tenth
    const size = fs.statSync(args[args.indexOf('-i') + 1]).size;
    fs.writeFileSync(out, Buffer.alloc(Math.floor(size / (args.includes('-crf') ? 10 : 2)), 7));
  } else if (out.endsWith('.mp3')) {
    fs.writeFileSync(out, Buffer.from('ID3fake-audio'));
  } else if (out === '-') {
    for (let i = 0; i < (cfg.scenes ?? 2); i++) process.stderr.write(`[Parsed_showinfo_2 @ 0x1] n:${i} pts:1 pts_time:${i + 1}.0\n`);
  }
}
