// Contact sheet of a B-roll edit: one frame per shot (60% into it) plus the last frame,
// with the centred 4:5 area drawn on each. Shots with the product are marked [P], AI clips [AI].
//
// Usage: node scripts/broll-sheet.mjs <video.mp4> <edit.json> <out.jpg>

import path from 'node:path';
import fs from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import sharp from 'sharp';

const run = promisify(execFile);
const root = path.resolve(import.meta.dirname, '..');
const BIN = path.join(root, 'node_modules/@remotion/compositor-' + process.platform + '-' + process.arch + ({win32: '-msvc', linux: '-gnu'}[process.platform] ?? '') + '');
const [video, editFile, out] = process.argv.slice(2);
if (!out) { console.error('usage: node scripts/broll-sheet.mjs <video.mp4> <edit.json> <out.jpg>'); process.exit(1); }
const edit = JSON.parse(fs.readFileSync(editFile, 'utf8'));
const tw = 180, th = Math.round(tw * edit.height / edit.width), perRow = 9, gap = 6;
const safe = (th - tw * 5 / 4) / 2;
const specs = edit.shots.map((s, i) => ({t: (s.from + s.dur * 0.6) / edit.fps, label: `${i + 1} ${(s.from / edit.fps).toFixed(1)}s ${s.source === 'ai' ? '[AI] ' : ''}${s.product ? '[P] ' : ''}${s.clip}`.slice(0, 30)}));
specs.push({t: edit.durationInFrames / edit.fps - 0.1, label: 'last frame'});
const tiles = [];
for (const {t, label} of specs) {
  const {stdout} = await run(path.join(BIN, 'ffmpeg' + (process.platform === 'win32' ? '.exe' : '')), ['-v', 'error', '-ss', t.toFixed(3), '-i', video, '-frames:v', '1', '-vf', `scale=${tw}:${th}`, '-f', 'image2pipe', '-vcodec', 'png', '-'], {env: {...process.env, DYLD_LIBRARY_PATH: BIN}, encoding: 'buffer', maxBuffer: 1 << 26});
  const svg = `<svg width="${tw}" height="${th}" xmlns="http://www.w3.org/2000/svg">
    <rect x="0" y="0" width="${tw}" height="${safe}" fill="#000" fill-opacity="0.35"/><rect x="0" y="${th - safe}" width="${tw}" height="${safe}" fill="#000" fill-opacity="0.35"/>
    <line x1="0" y1="${safe}" x2="${tw}" y2="${safe}" stroke="#00e5ff" stroke-width="1.5"/><line x1="0" y1="${th - safe}" x2="${tw}" y2="${th - safe}" stroke="#00e5ff" stroke-width="1.5"/>
    <rect width="${tw}" height="18" fill="#000" fill-opacity="0.8"/><text x="3" y="13" font-family="Helvetica" font-size="11" font-weight="700" fill="#ffd400">${label.replace(/[&<>]/g, '')}</text></svg>`;
  tiles.push(await sharp(stdout).composite([{input: Buffer.from(svg), left: 0, top: 0}]).png().toBuffer());
}
const rows = Math.ceil(tiles.length / perRow), Wd = perRow * (tw + gap) + gap, Ht = rows * (th + gap) + gap;
await sharp({create: {width: Wd, height: Ht, channels: 3, background: '#222'}}).composite(tiles.map((b, i) => ({input: b, left: gap + (i % perRow) * (tw + gap), top: gap + Math.floor(i / perRow) * (th + gap)}))).jpeg({quality: 85}).toFile(out);
console.log(out);
