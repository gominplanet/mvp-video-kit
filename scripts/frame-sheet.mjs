// Frame sheet of any video: one frame every <step> seconds, labelled with its time, with the centred 4:5 area marked.
// For reading a user's own cut before placing overlays (what's on screen at each moment, where the cuts are).
//
// Usage: node scripts/frame-sheet.mjs <video> <out.jpg> [step=0.5] [from=0] [to=end] [width=150]

import path from 'node:path';
import fs from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import sharp from 'sharp';

const run = promisify(execFile);
const root = path.resolve(import.meta.dirname, '..');
const BIN = path.join(root, 'node_modules/@remotion/compositor-' + process.platform + '-' + process.arch + ({win32: '-msvc', linux: '-gnu'}[process.platform] ?? '') + '');
const env = {...process.env, DYLD_LIBRARY_PATH: BIN};
const [video, out, stepA, fromA, toA, widthA] = process.argv.slice(2);
if (!out) { console.error('usage: node scripts/frame-sheet.mjs <video> <out.jpg> [step] [from] [to] [width]'); process.exit(1); }
const {stdout: probe} = await run(path.join(BIN, 'ffprobe' + (process.platform === 'win32' ? '.exe' : '')), ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', video], {env});
const p = JSON.parse(probe);
const W = p.streams[0].width, H = p.streams[0].height, dur = +p.format.duration;
const step = +(stepA ?? 0.5), from = +(fromA ?? 0), to = Math.min(dur - 0.05, +(toA ?? dur));
const tw = +(widthA ?? 150), th = Math.round(tw * H / W), perRow = 10, gap = 4;
const safe = W < H ? (th - tw * 5 / 4) / 2 : 0;
const tiles = [];
for (let t = from; t <= to + 1e-6; t += step) {
  const {stdout} = await run(path.join(BIN, 'ffmpeg' + (process.platform === 'win32' ? '.exe' : '')), ['-v', 'error', '-ss', t.toFixed(3), '-i', video, '-frames:v', '1', '-vf', `scale=${tw}:${th}`, '-f', 'image2pipe', '-vcodec', 'png', '-'], {env, encoding: 'buffer', maxBuffer: 1 << 26});
  const svg = `<svg width="${tw}" height="${th}" xmlns="http://www.w3.org/2000/svg">
    ${safe ? `<line x1="0" y1="${safe}" x2="${tw}" y2="${safe}" stroke="#00e5ff" stroke-width="1"/><line x1="0" y1="${th - safe}" x2="${tw}" y2="${th - safe}" stroke="#00e5ff" stroke-width="1"/>` : ''}
    <rect width="${tw}" height="16" fill="#000" fill-opacity="0.8"/><text x="3" y="12" font-family="Helvetica" font-size="11" font-weight="700" fill="#ffd400">${t.toFixed(2)}s</text></svg>`;
  tiles.push(await sharp(stdout).composite([{input: Buffer.from(svg), left: 0, top: 0}]).png().toBuffer());
}
const rows = Math.ceil(tiles.length / perRow);
const sheet = sharp({create: {width: perRow * (tw + gap) + gap, height: rows * (th + gap) + gap, channels: 3, background: '#222'}});
await sheet.composite(tiles.map((input, i) => ({input, left: gap + (i % perRow) * (tw + gap), top: gap + Math.floor(i / perRow) * (th + gap)}))).jpeg({quality: 82}).toFile(out);
fs.existsSync(out) && console.log(`${out}: ${tiles.length} frames, ${from}-${to.toFixed(2)} s every ${step} s`);
