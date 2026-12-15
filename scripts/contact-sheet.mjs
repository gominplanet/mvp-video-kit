// Contact sheet: one still per beat, laid out in a labelled grid.
//
// Usage: node scripts/contact-sheet.mjs <composition-id> <out.png> <frame:label> [<frame:label> ...]

import {leanBundle} from './lean-bundle.mjs';
import {renderStill, selectComposition} from '@remotion/renderer';
import sharp from 'sharp';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [id, out, ...beats] = process.argv.slice(2);
const root = path.resolve(import.meta.dirname, '..');
// Bundled without the 28 GB of B-roll footage (see lean-bundle.mjs); deleted when done
const {serveUrl, cleanup} = await leanBundle();
process.on('exit', cleanup);
const composition = await selectComposition({serveUrl, id});

const SCALE = 0.4;
const tw = Math.round(composition.width * SCALE);
const th = Math.round(composition.height * SCALE);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sheet-'));
const tiles = [];
for (const beat of beats) {
  const [frame, ...rest] = beat.split(':');
  const label = rest.join(':') || `f${frame}`;
  const file = path.join(tmp, `${frame}.png`);
  await renderStill({composition, serveUrl, frame: Number(frame), output: file, scale: SCALE, imageFormat: 'png'});
  const caption = Buffer.from(
    `<svg width="${tw}" height="44"><rect width="100%" height="100%" fill="#111"/><text x="10" y="30" font-family="Helvetica" font-size="24" fill="#fff">${frame} · ${label.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></svg>`,
  );
  tiles.push({img: file, caption});
  process.stdout.write('.');
}

const cols = Math.min(6, tiles.length);
const rows = Math.ceil(tiles.length / cols);
const gap = 8;
const cellH = th + 44;
const sheet = sharp({
  create: {width: cols * (tw + gap) + gap, height: rows * (cellH + gap) + gap, channels: 3, background: '#2a2a2a'},
});
const layers = [];
tiles.forEach((t, i) => {
  const left = gap + (i % cols) * (tw + gap);
  const top = gap + Math.floor(i / cols) * (cellH + gap);
  layers.push({input: t.img, left, top}, {input: t.caption, left, top: top + th});
});
await sheet.composite(layers).png().toFile(out);
console.log(`\n${out}`);
