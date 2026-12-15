// Preview a built B-roll edit before rendering it: frames from the source clips at the start,
// middle and end of every shot in edits/<folder>/edit.json, on one sheet with the 4:5 safe
// lines, so framing, faces, logos and personal info can be checked without a render.
//
//
// Usage: node scripts/broll-preview.mjs <edit-folder> [out.jpg]   (default: <folder>/preview.jpg)

import fs from 'node:fs';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import sharp from 'sharp';

const run = promisify(execFile);
const root = path.resolve(import.meta.dirname, '..');
const BIN = path.join(root, 'node_modules/@remotion/compositor-' + process.platform + '-' + process.arch + ({win32: '-msvc', linux: '-gnu'}[process.platform] ?? '') + '');
const env = {...process.env, DYLD_LIBRARY_PATH: BIN};
const one = process.argv.includes('--one'); // one frame per shot (middle), for reviewing many edits
const argv = process.argv.filter((a) => a !== '--one');
const folder = argv[2];
if (!folder) { console.error('usage: node scripts/broll-preview.mjs <edit-folder> [out.jpg] --edits edits/<brand> --index footage/<brand>/.index/index.json'); process.exit(1); }
const oa = (k, d) => { const i = argv.indexOf(k); return i > 0 ? argv[i + 1] : d; };
const editDir = path.join(root, oa('--edits', 'edits'), folder);
const edit = JSON.parse(fs.readFileSync(path.join(editDir, 'edit.json'), 'utf8'));
const out = path.resolve((argv[3] && !argv[3].startsWith('--') ? argv[3] : null) ?? path.join(editDir, one ? 'preview-one.jpg' : 'preview.jpg'));
const idx = Object.fromEntries(JSON.parse(fs.readFileSync(path.resolve(root, oa('--index', 'footage/.index/index.json')), 'utf8')).clips.map((e) => [e.id, e]));
const report = JSON.parse(fs.readFileSync(path.join(editDir, 'edit.json'), 'utf8')).report;
const fps = edit.fps ?? 30;
const W = 150, H = 267;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

const tiles = [];
for (const [i, s] of edit.shots.entries()) {
  const id = s.clip ?? path.basename(s.src).replace(/\.[^.]+$/, '');
  const e = idx[id];
  const inSec = s.trimBefore / fps, len = (s.dur / fps) * (s.rate ?? 1);
  for (const t of one ? [inSec + len / 2] : [inSec + 0.1, inSec + len / 2, inSec + len - 0.1]) {
    let png = null;
    if (e?.kind === 'image') png = await sharp(path.join(root, e.file)).resize(W, H, {fit: s.fit === 'contain' ? 'contain' : 'cover', background: s.background ?? '#000'}).png().toBuffer();
    else if (e) {
      try {
        png = (await run(path.join(BIN, 'ffmpeg' + (process.platform === 'win32' ? '.exe' : '')), ['-v', 'error', '-ss', Math.max(0, t).toFixed(2), '-i', path.join(root, e.file), '-frames:v', '1',
          '-vf', `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}`, '-f', 'image2pipe', '-vcodec', 'png', '-'], {env, encoding: 'buffer', maxBuffer: 1 << 26})).stdout;
        if (!png.length) png = null;
      } catch { png = null; }
    }
    const y1 = Math.round((H * 285) / 1920), y2 = Math.round((H * 1635) / 1920);
    const label = `${i + 1} ${e?.source === 'ai' ? '[AI] ' : ''}${s.product ? '[P] ' : ''}${id.replace(/^home-\d{4}-\d\d-\d\d-/, '')}`.slice(0, 26);
    const svg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg"><line x1="0" y1="${y1}" x2="${W}" y2="${y1}" stroke="cyan" stroke-width="1"/><line x1="0" y1="${y2}" x2="${W}" y2="${y2}" stroke="cyan" stroke-width="1"/><rect x="0" y="${H - 28}" width="${W}" height="28" fill="black" opacity="0.7"/><text x="3" y="${H - 16}" font-family="Helvetica" font-size="10" fill="#ff0">${esc(label)}</text><text x="3" y="${H - 4}" font-family="Helvetica" font-size="10" fill="#fff">${(s.from / fps + (t - inSec) / (s.rate ?? 1)).toFixed(1)}s in edit · ${t.toFixed(1)}s in clip</text></svg>`;
    const base = png ? sharp(png) : sharp({create: {width: W, height: H, channels: 3, background: '#400'}});
    tiles.push(await base.composite([{input: Buffer.from(svg)}]).png().toBuffer());
  }
}
const cols = one ? 8 : 9, rows = Math.ceil(tiles.length / cols);
await sharp({create: {width: cols * (W + 4), height: rows * (H + 4), channels: 3, background: '#222'}})
  .composite(tiles.map((t, k) => ({input: t, left: (k % cols) * (W + 4), top: Math.floor(k / cols) * (H + 4)})))
  .jpeg({quality: 82}).toFile(out);
console.log(path.relative(root, out));
