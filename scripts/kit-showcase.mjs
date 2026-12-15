#!/usr/bin/env node
// The look-kit preview reel: every title style, font, phone frame, accent, caption style, grade, entrance and holiday
// piece from src/broll/kit.tsx, one after another over YOUR OWN clips, each labelled at the top, so you can see the
// whole kit before choosing a mix for a video.
//
//   node scripts/kit-showcase.mjs --index footage/<brand>/.index/index.json [--app <clip id of a screen recording>]
//   node scripts/th-render.mjs kit-showcase --edits edits/_kit --scale 1 --out renders/_kit/look-kit-preview.mp4
//
// It uses the vertical clips in the index in turn (each stretch kept clear of the cuts inside a clip). The phone
// frames show --app inside the phone (any vertical clip if none is given). Captions use sample words, with no sound.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {KIT} from './kit-names.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const indexPath = opt('--index');
if (!indexPath || !fs.existsSync(indexPath)) { console.error('usage: node scripts/kit-showcase.mjs --index footage/<brand>/.index/index.json [--app <clip id>]'); process.exit(1); }
const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
const name = 'kit-showcase';
const dir = path.join(root, 'edits', '_kit', name), pub = path.join(root, 'public', 'broll-edits', name);
fs.mkdirSync(dir, {recursive: true});
fs.rmSync(pub, {recursive: true, force: true});
fs.mkdirSync(path.join(pub, 'clips'), {recursive: true});
const link = (a, b) => { try { fs.linkSync(fs.realpathSync(a), b); } catch { fs.copyFileSync(a, b); } };

const fps = 30, F = (s) => Math.round(s * fps);
// Usable stretches: vertical video clips, between their cuts, 2.5 s or longer.
const pool = [];
for (const c of index.clips) {
  if (c.kind === 'image' || !(c.height > c.width)) continue;
  const edges = [0, ...(c.cuts ?? []), c.duration];
  for (let i = 0; i + 1 < edges.length; i++) { const a = edges[i] + 0.15, b = edges[i + 1] - 0.15; if (b - a >= 2.5) pool.push({c, a, b, cur: a}); }
}
if (!pool.length) { console.error('no vertical clip with a clean stretch of 2.5 s or more in this index'); process.exit(1); }
const used = new Set();
const srcOf = (c) => { const ext = path.extname(c.file).toLowerCase(); if (!used.has(c.id)) { link(path.resolve(root, c.file), path.join(pub, 'clips', `${c.id}${ext}`)); used.add(c.id); } return `broll-edits/${name}/clips/${c.id}${ext}`; };
let k = 0;
const take = (dur) => { // the next stretch with room for dur frames
  for (let n = 0; n < pool.length; n++) {
    const p = pool[(k + n) % pool.length];
    if (p.cur + dur / fps > p.b) p.cur = p.a;
    if (p.cur + dur / fps <= p.b) { k = (k + n + 1) % pool.length; const inS = p.cur; p.cur += dur / fps; return {c: p.c, inS}; }
  }
  const p = pool[k++ % pool.length]; return {c: p.c, inS: p.a, rate: +((p.b - p.a) / (dur / fps)).toFixed(3)};
};
const appClip = opt('--app') ? index.clips.find((c) => c.id === opt('--app')) : null;

const shots = [], titles = [], stamps = [], accents = [], captions = [], punch = [];
let progress, t = 0;
const bg = (dur, extra = {}) => { const s = take(dur); shots.push({src: srcOf(s.c), from: t, dur, trimBefore: F(s.inS), rate: s.rate ?? 1, ...extra}); };
const label = (text, dur) => stamps.push({text, from: t, dur, x: 0.05, y: 0.085, color: '#ffffff', size: 0.03});

// 1. Title styles
const TITLES = [
  ['SLAM', {style: 'slam', text: 'WAIT.', y: 0.27}],
  ['HIGHLIGHT', {style: 'highlight', text: 'Every.\nSingle.\nTime.', y: 0.27}],
  ['MARKER', {style: 'marker', text: 'did it\nagain', y: 0.25}],
  ['TYPEWRITER', {style: 'typewriter', text: 'TO DO\n- CHARGE IT\n- PACK IT', label: 'NOTE TO SELF', y: 0.25}],
  ['REVEAL', {style: 'reveal', text: 'FIVE A.M.\nAND READY', y: 0.25}],
  ['STRIKE', {style: 'strike', text: 'BORING', sub: 'not anymore', y: 0.27}],
  ['NEON', {style: 'neon', text: 'LATE NIGHT\nIDEA', y: 0.25}],
  ['COMMENT BUBBLE', {style: 'bubble', text: 'Does it really work?', label: 'Reply to @viewer', y: 0.25}],
  ['LABEL TAPE', {style: 'tape', text: 'MY FAVORITE', y: 0.22}],
  ['BOARDING PASS', {style: 'pass', text: 'WEEKEND\nGETAWAY', sub: 'FROM:HOME · TO:BEACH · SEAT:2B', y: 0.27}],
  ['INK STAMP', {style: 'ink', text: 'APPROVED', sub: '01 JAN', y: 0.62}],
  ['ECHO', {style: 'echo', text: 'AGAIN', y: 0.3}],
  ['STICKER', {style: 'sticker', text: 'oops', y: 0.24}],
  ['COUNTER', {style: 'counter', text: '41', sub: 'SECONDS', y: 0.62}],
  ['BURST', {style: 'burst', text: 'WOW', y: 0.62}],
  ['CUTOUT (FOOTAGE IN THE LETTERS)', {style: 'cutout', text: 'TODAY', sub: 'THE REVEAL', y: 0.44, color: '#ffd400'}],
  ['STACKED BOXES', {style: 'stackbox', text: '!THIS CHANGED\nmy whole *routine*', y: 0.3, accent: '#EC1D1D'}],
  ['GIFT TAG (HOLIDAY)', {style: 'gifttag', text: 'For the one\nwho has it all', sub: 'To: you', y: 0.3}],
  ['RIBBON (HOLIDAY)', {style: 'ribbon', text: 'Holiday gift', sub: 'GIFT GUIDE', y: 0.3}],
];
TITLES.forEach(([n, ti], i) => { const d = 66; bg(d); label(`TITLE ${i + 1} · ${n}`, d); titles.push({...ti, from: t + 3, dur: d - 4, x: 0.5}); t += d; });

// 2. Fonts (the default pop title in each), each sized to the same width
const W = {montserrat: 0.76, anton: 0.5, bebas: 0.42, archivo: 0.84, bricolage: 0.68, fraunces: 0.76, serif: 0.66, marker: 0.74, bungee: 0.86, shrikhand: 0.84, unbounded: 1.02, grotesk: 0.7, lilita: 0.6, bangers: 0.56, syne: 0.9, inter: 0.74, poppins: 0.78};
for (const f of KIT.fonts) { const d = 36; bg(d); label(`FONT · ${f.toUpperCase()}`, d); titles.push({text: 'MADE IT AT 2 A.M.', from: t + 2, dur: d - 3, x: 0.5, y: 0.26, rotate: -3, font: f, size: +Math.min(0.15, 0.84 / (17 * (W[f] ?? 0.75) * 1.08)).toFixed(3)}); t += d; }

// 3. Phone frames (a screen recording inside a phone over your footage)
const FRAMES = [['TILT', {}], ['FLAT + GLARE', {frame: 'flat'}], ['PICTURE-IN-PICTURE', {frame: 'pip', frameColor: '#ffd400'}], ['DUO (SPLIT)', {frame: 'duo'}], ['STAGE', {frame: 'stage', frameLabel: 'THE APP'}],
  ['HOLIDAY · ORNAMENT', {frame: 'xmas-ornament', frameLabel: 'THE APP'}], ['HOLIDAY · LIGHTS', {frame: 'xmas-lights', frameLabel: 'THE APP'}], ['HOLIDAY · CANDY CANE', {frame: 'xmas-candy', frameLabel: 'THE APP'}], ['HOLIDAY · UNWRAP', {frame: 'xmas-unwrap', frameLabel: 'THE APP'}], ['HOLIDAY · STOCKING', {frame: 'xmas-stocking', frameLabel: 'THE APP'}]];
for (const [n, extra] of FRAMES) {
  const d = 75, back = take(d), front = appClip ? {c: appClip, inS: 0.3} : take(d);
  shots.push({src: srcOf(front.c), from: t, dur: d, trimBefore: F(front.inS), rate: 1, ...extra, phone: {src: srcOf(back.c), trimBefore: F(back.inS), rate: 1}});
  label(`FRAME · ${n}`, d); t += d;
}

// 4. Accents (never the hand-drawn circle)
const ACC = [
  ['ARROW', {type: 'arrow', x: 0.66, y: 0.66, dir: 'upleft', text: 'look', r: 0.26}],
  ['SPOTLIGHT', {type: 'spotlight', x: 0.5, y: 0.45, r: 0.22}],
  ['CONFETTI', {type: 'confetti', x: 0.5, y: 0.45}],
  ['LOWER THIRD', {type: 'lower', text: 'Sam', sub: 'tried it for a week', y: 0.58}],
  ['CHAPTER STRIP', {type: 'chapter', text: 'PART 2', sub: 'THE FIX', y: 0.22}],
  ['CALLOUT', {type: 'callout', x: 0.5, y: 0.5, dir: 'upright', r: 0.2, text: 'Stainless steel', sub: 'the detail that matters'}],
  ['ROUTE', {type: 'route', stops: ['Home', 'The beach', 'The island'], icon: 'plane', text: 'Weekend trip', y: 0.3}],
  ['BOW (HOLIDAY)', {type: 'bow', x: 0.5, y: 0.4, r: 0.3}],
  ['GIFT LIST (HOLIDAY)', {type: 'giftlist', text: 'Gift list', stops: ['Mom', 'Dad', 'Grandpa', 'Me'], y: 0.42, ticks: [0.6, 1.2, 1.8, 2.4]}],
  ['SNOW (HOLIDAY)', {type: 'snow'}],
  ['STRING LIGHTS (HOLIDAY)', {type: 'lights'}],
  ['SPARKLE', {type: 'sparkle', x: 0.5, y: 0.48, r: 0.3}],
];
ACC.forEach(([n, a]) => { const d = 78; bg(d); label(`ACCENT · ${n}`, d); accents.push({...a, from: t + 2, dur: d - 3}); t += d; });
{ const d = 96; bg(d); label('ACCENT · STORY PROGRESS BAR', d); progress = {from: t, dur: d, marks: [{from: 0, text: 'The problem'}, {from: 32, text: 'The fix'}, {from: 64, text: 'Try it'}]}; t += d; }

// 5. Entrances and punch zooms
for (const e of KIT.enters) { const d = 42; bg(d, {enter: e}); label(`ENTRANCE · ${e.toUpperCase()}`, d); t += d; }
{ const d = 75; bg(d); label('PUNCH ZOOM (ON A WORD)', d); punch.push({from: t + 12}, {from: t + 38}, {from: t + 60, amount: 0.12}); t += d; }

// 6. Caption styles, on sample words
const SAMPLE = 'This is how your captions look in this style, word by word.'.split(' ');
for (const style of KIT.captionStyles) {
  const d = 90; bg(d); label(`CAPTIONS · ${style.toUpperCase()}`, d);
  const step = Math.floor((d - 10) / SAMPLE.length);
  const sentence = ['sentence', 'boxed', 'karaoke', 'minimal', 'brandbox', 'outline'].includes(style);
  const groups = sentence ? [SAMPLE.slice(0, 7), SAMPLE.slice(7)] : style === 'bold' ? SAMPLE.map((w) => [w]) : [SAMPLE.slice(0, 3), SAMPLE.slice(3, 6), SAMPLE.slice(6, 9), SAMPLE.slice(9)];
  let i = 0;
  for (const g of groups) { const from = t + 4 + i * step; captions.push({text: sentence ? g.join(' ') : g.join(' ').replace(/[.,]+$/, ''), from, to: from + g.length * step, style, words: g.map((_, j) => j * step)}); i += g.length; }
  t += d;
}

// 7. Grades (per shot)
for (const g of KIT.grades) { const d = 45; bg(d, {grade: g}); label(`GRADE · ${g.toUpperCase()}${g === 'natural' ? ' (NO GRADE)' : ''}`, d); t += d; }

const edit = {width: 1080, height: 1920, fps, durationInFrames: t, captionY: 0.7, shots, captions, look: {grade: 'natural', stamps, titles, accents, progress, punch}};
fs.writeFileSync(path.join(dir, 'edit.json'), JSON.stringify(edit, null, 1));
console.log(JSON.stringify({seconds: +(t / fps).toFixed(1), shots: shots.length, titles: titles.length, accents: accents.length, captions: captions.length, clips: used.size,
  next: `node scripts/th-render.mjs ${name} --edits edits/_kit --scale 1 --out renders/_kit/look-kit-preview.mp4`}));
