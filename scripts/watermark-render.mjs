#!/usr/bin/env node
// Render watermarked copies of finished videos ("PREVIEW · NOT FOR POSTING" diagonally across
// each, saved next to the originals without replacing them). The bundled ffmpeg has no overlay or text
// filter, so this renders the Watermark composition (src/watermark/Watermark.tsx), which plays each video untouched
// with the text on top. Like th-render.mjs, it hardlinks only the source videos into a small temporary public folder
// (never the whole public/ folder), bundles once, renders, and deletes everything when done.
//
//   node scripts/watermark-render.mjs <video>... [--suffix " - watermarked"] [--text "PREVIEW · NOT FOR POSTING"]
//   node scripts/watermark-render.mjs <video>... --stills 0.4 --sheet out.jpg     (a check still of each, at 40 % in)
// Each output is "<name><suffix>.mp4" in the source's folder, at the source's size, frame rate and length, with its sound.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const valued = new Set(['--suffix', '--text', '--stills', '--sheet', '--opacity']);
const files = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && valued.has(args[i - 1]))).map((f) => path.resolve(f));
if (!files.length) { console.error('usage: watermark-render.mjs <video>... [--suffix " - watermarked"] [--text "..."] [--stills 0.4 --sheet out.jpg]'); process.exit(1); }
const suffix = opt('--suffix') ?? ' - watermarked';
const text = opt('--text') ?? 'PREVIEW · NOT FOR POSTING';
const BIN = path.join(root, 'node_modules/@remotion/compositor-' + process.platform + '-' + process.arch + ({win32: '-msvc', linux: '-gnu'}[process.platform] ?? '') + '');
const env = {...process.env, DYLD_LIBRARY_PATH: BIN};

function probe(f) {
  const r = spawnSync(path.join(BIN, 'ffprobe' + (process.platform === 'win32' ? '.exe' : '')), ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate:stream_side_data=rotation:format=duration', '-of', 'json', f], {env, encoding: 'utf8'});
  const j = JSON.parse(r.stdout);
  const s = j.streams[0], [a, b] = s.r_frame_rate.split('/').map(Number);
  const rot = Math.abs(Number(s.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? 0)) % 180 === 90;
  const fps = Math.round((a / b) * 1000) / 1000;
  return {width: rot ? s.height : s.width, height: rot ? s.width : s.height, fps, durationInFrames: Math.floor(Number(j.format.duration) * fps)};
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

const tmp = fs.mkdtempSync(path.join((process.platform === 'win32' ? (fs.mkdirSync(path.join(root, '.tmp'), {recursive: true}), path.join(root, '.tmp')) : os.tmpdir()), 'wm-render-'));
const pub = path.join(tmp, 'public'), bundleDir = path.join(tmp, 'bundle');
try {
  fs.mkdirSync(path.join(pub, 'wm'), {recursive: true});
  const jobs = files.map((f, i) => {
    const src = `wm/${i}${path.extname(f).toLowerCase()}`;
    try { fs.linkSync(fs.realpathSync(f), path.join(pub, src)); } catch { fs.copyFileSync(f, path.join(pub, src)); }
    const out = path.join(path.dirname(f), path.basename(f, path.extname(f)) + suffix + '.mp4');
    if (path.resolve(out) === path.resolve(f)) throw new Error(`output would replace ${f}`);
    return {f, out, props: {src, text, ...(opt('--opacity') ? {opacity: Number(opt('--opacity'))} : {}), ...probe(f)}};
  });
  run(process.execPath, [path.join(root, 'node_modules', '@remotion', 'cli', 'remotion-cli.js'), 'bundle', 'src/index.ts', '--public-dir', pub, '--out-dir', bundleDir, '--log', 'error']);

  if (opt('--stills')) {
    const {renderStill, selectComposition} = await import('@remotion/renderer');
    const sharp = (await import('sharp')).default;
    const tiles = [];
    for (const [i, j] of jobs.entries()) {
      const comp = await selectComposition({serveUrl: bundleDir, id: 'Watermark', inputProps: j.props});
      const png = path.join(tmp, `s${i}.png`);
      await renderStill({composition: comp, serveUrl: bundleDir, output: png, inputProps: j.props, frame: Math.round(comp.durationInFrames * Number(opt('--stills'))), scale: 0.5});
      tiles.push(await sharp(png).resize({height: 640}).toBuffer());
    }
    const metas = await Promise.all(tiles.map((b) => sharp(b).metadata()));
    let x = 0; const comp = metas.map((m, i) => { const o = {input: tiles[i], left: x, top: 0}; x += m.width + 6; return o; });
    const sheet = path.resolve(opt('--sheet') ?? path.join(tmp, 'sheet.jpg'));
    await sharp({create: {width: x, height: 640, channels: 3, background: '#d00'}}).composite(comp).jpeg({quality: 85}).toFile(sheet);
    console.log(`stills: ${sheet}`);
  } else {
    for (const j of jobs) {
      const propsFile = path.join(tmp, `props-${path.basename(j.props.src)}.json`);
      fs.writeFileSync(propsFile, JSON.stringify(j.props));
      console.log(`${path.basename(j.f)}: ${j.props.width}x${j.props.height}, ${j.props.fps} fps, ${j.props.durationInFrames} frames`);
      run(process.execPath, [path.join(root, 'node_modules', '@remotion', 'cli', 'remotion-cli.js'), 'render', bundleDir, 'Watermark', j.out, `--props=${propsFile}`, `--concurrency=${Math.max(1, Math.min(6, os.cpus().length))}`, '--log=error', '--overwrite']);
      console.log(`video: ${j.out}`);
    }
  }
} finally {
  fs.rmSync(tmp, {recursive: true, force: true});
}
