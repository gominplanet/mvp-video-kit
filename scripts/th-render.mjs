#!/usr/bin/env node
// Render a built edit (BrollEdit) without filling the disk.
// This hardlinks only the edit's own files (public/broll-edits/<folder>, public/broll-looks) into a small public
// folder, builds one bundle from it, renders from that bundle, and deletes everything when done.
//
//   node scripts/th-render.mjs <edit-folder> --stills 1.2,13.6,20.5 [--sheet out.jpg] [--still-scale 0.5]
//   node scripts/th-render.mjs <edit-folder> --out "renders/READY TO UPLOAD/<n>-<slug>.mp4" [--flashscan]
//   [--edits edits/<brand>] the folder of edit folders; [--no-captions] the same edit without its captions;
//   [--clean] no captions, titles or any other overlay: clean footage with its grade and sound
//   [--scale 1] a 1080p preview instead of 4K (previews only, such as the look-kit showcase; deliverables stay 4K)
//   [--timeout 900000] [--concurrency 3] when the computer is busy with other renders and frames time out (defaults 120000, and 6 or the number of cores, whichever is lower)
// Both can be given in one call (stills first). The video is 4K (--scale=2), using remotion.config.ts.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const folder = args[0];
const opt = (k) => { const i = args.indexOf(k); return i > 0 ? args[i + 1] : undefined; };
// --edits <dir>: the folder holding the edit folders (default edits; usually edits/<brand>).
const editsDir = path.resolve(root, opt('--edits') ?? 'edits');
if (!folder || !fs.existsSync(path.join(editsDir, folder, 'edit.json'))) { console.error('usage: th-render.mjs <edit-folder> [--edits <dir>] [--stills t,t] [--out file.mp4]; run th-build first'); process.exit(1); }
const tmp = fs.mkdtempSync(path.join((process.platform === 'win32' ? (fs.mkdirSync(path.join(root, '.tmp'), {recursive: true}), path.join(root, '.tmp')) : os.tmpdir()), 'th-render-'));
// --no-captions: the same edit with no captions.
let props = path.join(editsDir, folder, 'edit.json');
if (args.includes('--no-captions')) {
  const e = JSON.parse(fs.readFileSync(props, 'utf8'));
  props = path.join(tmp, 'edit-no-captions.json');
  fs.writeFileSync(props, JSON.stringify({...e, captions: []}));
}
// --clean: the same edit as clean footage, with no captions, titles, headline, stamps, feature chips, accents, stickers,
// end cue or fine print. The picture's
// grade, grain, vignette, before/after grade and punch zooms stay, and so does the sound.
if (args.includes('--clean')) {
  const e = JSON.parse(fs.readFileSync(props, 'utf8'));
  const keep = ['grade', 'grain', 'vignette', 'before', 'punch', 'font'];
  const look = Object.fromEntries(Object.entries(e.look ?? {}).filter(([k]) => keep.includes(k)));
  props = path.join(tmp, 'edit-clean.json');
  fs.writeFileSync(props, JSON.stringify({...e, captions: [], stickers: [], look}));
}
const pub = path.join(tmp, 'public'), bundleDir = path.join(tmp, 'bundle');

function linkTree(src, dst) {
  fs.mkdirSync(dst, {recursive: true});
  for (const e of fs.readdirSync(src, {withFileTypes: true})) {
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    const real = fs.statSync(s); // follows symlinks
    if (real.isDirectory()) linkTree(s, d);
    else { try { fs.linkSync(fs.realpathSync(s), d); } catch { fs.copyFileSync(s, d); } }
  }
}
// A render is tried twice: on a slow or busy computer the render browser can take too long to start.
const run = (cmd, a) => {
  for (let i = 1; ; i++) {
    const r = spawnSync(cmd, a, {cwd: root, stdio: 'inherit'});
    if (r.status === 0) return;
    if (i >= 2 || !a.includes('render')) throw new Error(`${cmd} ${a[0]} failed (${r.status})`);
    console.error('render failed, trying once more...');
  }
};

try {
  linkTree(path.join(root, 'public', 'broll-edits', folder), path.join(pub, 'broll-edits', folder));
  if (fs.existsSync(path.join(root, 'public', 'broll-looks'))) linkTree(path.join(root, 'public', 'broll-looks'), path.join(pub, 'broll-looks'));
  run(process.execPath, [path.join(root, 'node_modules', '@remotion', 'cli', 'remotion-cli.js'), 'bundle', 'src/index.ts', '--public-dir', pub, '--out-dir', bundleDir, '--log', 'error']);

  // Google Fonts can be slow to answer, so 120 s.
  const stills = opt('--stills');
  if (stills) {
    const {renderStill, selectComposition} = await import('@remotion/renderer');
    const sharp = (await import('sharp')).default;
    const inputProps = JSON.parse(fs.readFileSync(props, 'utf8'));
    const comp = await selectComposition({serveUrl: bundleDir, id: 'BrollEdit', inputProps, timeoutInMilliseconds: 120000});
    const scale = +(opt('--still-scale') ?? 0.5), ts = stills.split(',').map(Number);
    const files = [];
    for (const t of ts) {
      const f = path.join(tmp, `s${t}.png`);
      await renderStill({composition: comp, serveUrl: bundleDir, output: f, inputProps, frame: Math.min(comp.durationInFrames - 1, Math.round(t * 30)), scale, timeoutInMilliseconds: 120000});
      files.push(f);
    }
    const tw = 300, th = 533, per = Math.min(6, files.length), rows = Math.ceil(files.length / per);
    const tiles = await Promise.all(files.map((f) => sharp(f).resize(tw, th).toBuffer()));
    const sheet = path.resolve(opt('--sheet') ?? path.join(editsDir, folder, 'stills.jpg'));
    await sharp({create: {width: per * (tw + 4), height: rows * (th + 4), channels: 3, background: '#d00'}})
      .composite(tiles.map((b, i) => ({input: b, left: (i % per) * (tw + 4), top: Math.floor(i / per) * (th + 4)}))).jpeg({quality: 85}).toFile(sheet);
    if (args.includes('--keep-stills')) for (const f of files) fs.copyFileSync(f, path.join(path.dirname(sheet), path.basename(f)));
    console.log(`stills: ${sheet}`);
  }

  const out = opt('--out');
  if (out) {
    run(process.execPath, [path.join(root, 'node_modules', '@remotion', 'cli', 'remotion-cli.js'), 'render', bundleDir, 'BrollEdit', out, `--props=${props}`, `--scale=${opt('--scale') ?? 2}`, `--concurrency=${opt('--concurrency') ?? Math.max(1, Math.min(6, os.cpus().length))}`, '--log=error', '--overwrite', `--timeout=${opt('--timeout') ?? 120000}`]);
    console.log(`video: ${out}`);
    if (args.includes('--flashscan')) run('node', ['scripts/broll-flashscan.mjs', out, props]);
  }
} finally {
  fs.rmSync(tmp, {recursive: true, force: true});
}
