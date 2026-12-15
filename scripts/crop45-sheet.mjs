#!/usr/bin/env node
// 4:5 check. Crops a finished render to the centred 4:5 area (what a 4:5 feed or ad placement shows)
// at every overlay moment in its edit.json (titles, accents, end cue, stamps, feature chips, stickers, headline) and at a
// spread of shots, and lays the crops out with labels. Anything cut by the crop shows at the crop's edges.
//   node scripts/crop45-sheet.mjs <video.mp4> <edit.json> <out.jpg> [--max 18]
import fs from 'node:fs';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import sharp from 'sharp';

const run = promisify(execFile);
const root = path.resolve(import.meta.dirname, '..');
const BIN = path.join(root, 'node_modules/@remotion/compositor-' + process.platform + '-' + process.arch + ({win32: '-msvc', linux: '-gnu'}[process.platform] ?? '') + '');
const args = process.argv.slice(2);
const [video, editFile, out] = args;
const max = args.includes('--max') ? +args[args.indexOf('--max') + 1] : 18;
if (!out) { console.error('usage: node scripts/crop45-sheet.mjs <video.mp4> <edit.json> <out.jpg> [--max 18]'); process.exit(1); }
const edit = JSON.parse(fs.readFileSync(editFile, 'utf8'));
const fps = edit.fps, total = edit.durationInFrames / fps, look = edit.look ?? {};
const settle = (o, k = 0.45, cap = 1.2) => (o.from + Math.min(o.dur * k, cap * fps)) / fps;
const marks = [];
for (const t of look.titles ?? []) marks.push({t: settle(t), label: `title ${t.style ?? 'pop'}`});
for (const a of look.accents ?? []) if (a.type !== 'snow') marks.push({t: settle(a, 0.5, 1.0), label: a.type});
for (const s of look.stamps ?? []) marks.push({t: settle(s), label: 'stamp'});
for (const f of look.features ?? []) marks.push({t: settle(f), label: 'feature'});
for (const s of look.stickers ?? edit.stickers ?? []) if (s.from !== undefined) marks.push({t: settle(s), label: 'sticker'});
if (look.headline) marks.push({t: settle(look.headline), label: 'headline'});
if (look.cta) marks.push({t: Math.min(total - 0.2, look.cta.from / fps + 1.0), label: `cta ${look.cta.variant}`});
// shots fill the rest, spread over the video, so subjects (faces) get looked at too
const shots = edit.shots.map((s) => ({t: (s.from + s.dur * 0.5) / fps, label: 'shot'}));
const room = Math.max(0, max - marks.length), step = shots.length / Math.max(1, room);
for (let i = 0; i < room && i * step < shots.length; i++) marks.push(shots[Math.floor(i * step)]);
marks.sort((a, b) => a.t - b.t);
const W = 220, H = 275, per = 9, lab = 24;
const tiles = [];
for (const [i, m] of marks.entries()) {
  const t = Math.max(0, Math.min(total - 0.05, m.t));
  const {stdout} = await run(path.join(BIN, 'ffmpeg' + (process.platform === 'win32' ? '.exe' : '')), ['-v', 'error', '-ss', t.toFixed(3), '-i', video, '-frames:v', '1',
    '-vf', `crop=iw:trunc(iw*5/4/2)*2:0:trunc((ih-iw*5/4)/4)*2,scale=${W}:${H}`, '-f', 'image2pipe', '-vcodec', 'png', '-'],
    {env: {...process.env, DYLD_LIBRARY_PATH: BIN}, encoding: 'buffer', maxBuffer: 1 << 26});
  const x = (i % per) * (W + 4), y = Math.floor(i / per) * (H + lab + 4);
  const text = `${t.toFixed(1)}s ${m.label}`.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  tiles.push({input: stdout, left: x, top: y + lab});
  tiles.push({input: Buffer.from(`<svg width="${W}" height="${lab}"><rect width="100%" height="100%" fill="#222"/><text x="4" y="17" font-family="Helvetica" font-size="14" fill="#ffd400">${text}</text></svg>`), left: x, top: y});
}
const rows = Math.ceil(marks.length / per);
const head = 30;
await sharp({create: {width: per * (W + 4), height: head + rows * (H + lab + 4), channels: 3, background: '#000'}})
  .composite([{input: Buffer.from(`<svg width="${per * (W + 4)}" height="${head}"><text x="6" y="22" font-family="Helvetica" font-size="20" fill="#fff">${path.basename(video)} · centred 4:5 crop</text></svg>`), left: 0, top: 0},
    ...tiles.map((t) => ({...t, top: t.top + head}))])
  .jpeg({quality: 82}).toFile(out);
console.log(out, marks.length, 'frames');
