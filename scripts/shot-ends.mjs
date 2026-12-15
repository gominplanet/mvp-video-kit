// The last moment of every shot (3 frames before its cut) of finished videos, one row per video: does something come back into the frame,
// or undo what the line just said?
// Usage: node scripts/shot-ends.mjs <out.jpg> <edit.json> <video> [<edit.json> <video> ...]
import fs from 'node:fs';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import sharp from 'sharp';
const run = promisify(execFile), B = path.resolve(import.meta.dirname, '../node_modules/@remotion/compositor-' + process.platform + '-' + process.arch + ({win32: '-msvc', linux: '-gnu'}[process.platform] ?? '') + ''), env = {...process.env, DYLD_LIBRARY_PATH: B};
const [out, ...rest] = process.argv.slice(2), w = 124, h = 220, tiles = [], jobs = [];
let wide = 0;
for (let i = 0; i < rest.length; i += 2) {
  const e = JSON.parse(fs.readFileSync(rest[i])), fps = e.fps ?? 30, name = path.basename(rest[i + 1]).split('-')[0];
  e.shots.forEach((s, col) => jobs.push({v: rest[i + 1], t: (s.from + s.dur - 3) / fps, row: i / 2, col, name}));
  wide = Math.max(wide, e.shots.length);
}
const work = async (j) => {
  const {stdout} = await run(path.join(B, 'ffmpeg' + (process.platform === 'win32' ? '.exe' : '')), ['-v', 'error', '-ss', j.t.toFixed(3), '-i', j.v, '-frames:v', '1', '-vf', `scale=${w}:${h}`, '-f', 'image2pipe', '-vcodec', 'png', '-'], {env, encoding: 'buffer', maxBuffer: 1 << 26});
  const left = j.col * (w + 3), top = j.row * (h + 17);
  tiles.push({input: stdout, left, top: top + 14}, {input: Buffer.from(`<svg width="${w}" height="14"><text x="2" y="11" font-size="11" font-family="Arial" fill="#ffd400">${j.col ? '' : j.name + ' '}${j.t.toFixed(1)}</text></svg>`), left, top});
};
const q = [...jobs]; await Promise.all([1, 2, 3, 4].map(async () => { while (q.length) await work(q.shift()); }));
await sharp({create: {width: wide * (w + 3), height: (rest.length / 2) * (h + 17), channels: 3, background: '#222'}}).composite(tiles).jpeg({quality: 88}).toFile(out);
console.log(out);
