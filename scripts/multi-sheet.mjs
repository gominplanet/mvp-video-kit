// Frame sheet of several clips on one picture: each clip starts a new row, frames labelled with their time (and the
// clip's name on the first), the centred 4:5 area marked. For reading a folder of new clips.
//
// Usage: node scripts/multi-sheet.mjs <out.jpg> <cell width> <step s> <perRow> <clip[@from-to]> ...
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import sharp from 'sharp';
const run = promisify(execFile);
const root = path.resolve(import.meta.dirname, '..');
const BIN = path.join(root, 'node_modules/@remotion/compositor-' + process.platform + '-' + process.arch + ({win32: '-msvc', linux: '-gnu'}[process.platform] ?? '') + '');
const env = {...process.env, DYLD_LIBRARY_PATH: BIN};
const [out, cwA, stepA, perA, ...clips] = process.argv.slice(2);
const tw = +cwA, step = +stepA, per = +perA, gap = 3;
const jobs = []; let row = 0;
let th = 0;
for (const c of clips) {
  const m = c.match(/^(.*?)(?:@([\d.]+)-([\d.]+))?$/); const f = m[1];
  const {stdout} = await run(path.join(BIN, 'ffprobe' + (process.platform === 'win32' ? '.exe' : '')), ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', f], {env});
  const p = JSON.parse(stdout), W = p.streams[0].width, H = p.streams[0].height;
  const from = m[2] ? +m[2] : 0, to = Math.min(+p.format.duration - 0.05, m[3] ? +m[3] : 1e9);
  const h = Math.round(tw * H / W); th = Math.max(th, h);
  let i = 0;
  for (let t = from; t <= to + 1e-6; t += step, i++) jobs.push({f, t, h, W, H, row: row + Math.floor(i / per), col: i % per, first: i === 0});
  row += Math.ceil(i / per);
}
const tiles = [];
const work = async (j) => {
  const {stdout} = await run(path.join(BIN, 'ffmpeg' + (process.platform === 'win32' ? '.exe' : '')), ['-v', 'error', '-ss', j.t.toFixed(3), '-i', j.f, '-frames:v', '1', '-vf', `scale=${tw}:${j.h}`, '-f', 'image2pipe', '-vcodec', 'png', '-'], {env, encoding: 'buffer', maxBuffer: 1 << 26});
  const fs = Math.max(10, Math.round(tw / 13)), safe = j.W < j.H ? (j.h - tw * 5 / 4) / 2 : 0;
  const name = path.basename(j.f).replace(/\.\w+$/, '');
  const svg = `<svg width="${tw}" height="${j.h}" xmlns="http://www.w3.org/2000/svg">${safe ? `<line x1="0" y1="${safe}" x2="${tw}" y2="${safe}" stroke="#00e5ff"/><line x1="0" y1="${j.h - safe}" x2="${tw}" y2="${j.h - safe}" stroke="#00e5ff"/>` : ''}<rect width="${tw}" height="${fs + 5}" fill="#000" fill-opacity="0.8"/><text x="3" y="${fs + 1}" font-family="Helvetica" font-size="${fs}" font-weight="700" fill="${j.first ? '#7CFF6B' : '#ffd400'}">${j.t.toFixed(1)}${j.first ? ' ' + name.slice(-Math.floor(tw / fs * 1.3)) : ''}</text></svg>`;
  tiles.push({input: await sharp(stdout).composite([{input: Buffer.from(svg), left: 0, top: 0}]).png().toBuffer(), left: j.col * (tw + gap), top: j.row * (th + gap)});
};
for (let i = 0; i < jobs.length; i += 8) await Promise.all(jobs.slice(i, i + 8).map(work));
const cols = Math.max(...jobs.map((j) => j.col)) + 1;
await sharp({create: {width: cols * (tw + gap), height: row * (th + gap), channels: 3, background: '#222'}}).composite(tiles).jpeg({quality: 86}).toFile(out);
console.log(out, cols * (tw + gap), row * (th + gap));
