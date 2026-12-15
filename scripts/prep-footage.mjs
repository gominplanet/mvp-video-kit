#!/usr/bin/env node
// Make edit-ready copies of a folder of phone clips: upright, H.264, a keyframe every 10 frames, no B-frames, at the
// clip's OWN frame rate (every frame on its original timestamp), HDR tone-mapped to normal colour, sound kept as AAC.
//
//   node scripts/prep-footage.mjs footage/<brand>/originals footage/<brand>/h264 [--width 1080] [--keep-size]
//
// Why: Remotion seeks badly in iPhone HEVC files (frames from another shot flash mid-shot), 30 fps copies of 60 fps
// talking heads put the lips out of step with the sound, and HDR clips look washed out once graded. Copies are made
// once; your originals are never changed. Re-running skips clips already copied.
//
// Safety: on a Mac the disk ignores upper/lower case, so "Footage" and "footage" are the same folder. The output must
// never be the same file as an input: the script refuses when any output path equals an input path (ignoring case).
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(root, 'node_modules/@remotion/compositor-' + process.platform + '-' + process.arch + ({win32: '-msvc', linux: '-gnu'}[process.platform] ?? ''));
const env = {...process.env, DYLD_LIBRARY_PATH: BIN};
const args = process.argv.slice(2);
const [inArg, outArg] = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1] === '--width'));
if (!inArg || !outArg) { console.error('usage: node scripts/prep-footage.mjs <originals-folder> <copies-folder> [--width 1080] [--keep-size]'); process.exit(1); }
const inDir = path.resolve(root, inArg), outDir = path.resolve(root, outArg);
const wi = args.indexOf('--width'), maxW = wi >= 0 ? +args[wi + 1] : 1080, keep = args.includes('--keep-size');
if (inDir.toLowerCase() === outDir.toLowerCase()) { console.error('the copies folder must be a different folder from the originals'); process.exit(1); }
fs.mkdirSync(outDir, {recursive: true});

const VIDEO = /\.(mov|mp4|m4v|mkv|webm|avi)$/i;
const walk = (d) => fs.readdirSync(d, {withFileTypes: true}).flatMap((e) => {
  if (e.name.startsWith('.')) return [];
  const p = path.join(d, e.name);
  if (e.isDirectory()) return p.toLowerCase() === outDir.toLowerCase() ? [] : walk(p);
  return VIDEO.test(e.name) ? [p] : [];
});
const files = walk(inDir);
const rel = (p) => path.relative(root, p).replaceAll('\\', '/');   // printed paths work in bash on Windows too
const idOf = (f) => path.relative(inDir, f).replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const inputs = new Set(files.map((f) => f.toLowerCase()));
let done = 0, skipped = 0;
for (const f of files) {
  const out = path.join(outDir, `${idOf(f)}.mp4`);
  if (inputs.has(out.toLowerCase())) { console.error(`refused: ${out} would overwrite an original`); process.exit(1); }
  if (fs.existsSync(out)) { skipped++; continue; }
  const pr = JSON.parse(spawnSync(path.join(BIN, 'ffprobe' + (process.platform === 'win32' ? '.exe' : '')), ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,color_transfer:stream_side_data=rotation', '-of', 'json', f], {env, encoding: 'utf8'}).stdout).streams?.[0] ?? {};
  const rot = Math.abs(+((pr.side_data_list ?? []).find((x) => x.rotation !== undefined)?.rotation ?? 0)) % 180 === 90;
  const w = rot ? pr.height : pr.width;
  const vf = [];
  if (/arib-std-b67|smpte2084/.test(pr.color_transfer ?? '')) vf.push('zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv');
  if (!keep && w > maxW) vf.push(`scale=${maxW}:-2`);
  vf.push('scale=out_range=tv', 'format=yuv420p'); // video range: some phone clips decode as full range (yuvj)
  const tmp = out + '.part.mp4';
  const r = spawnSync(path.join(BIN, 'ffmpeg' + (process.platform === 'win32' ? '.exe' : '')), ['-nostdin', '-v', 'error', '-y', '-i', f, '-vf', vf.join(','), '-fps_mode', 'passthrough',
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-g', '10', '-bf', '0', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', tmp], {env, encoding: 'utf8'});
  if (r.status !== 0) { fs.rmSync(tmp, {force: true}); console.error(`${rel(f)}: ${r.stderr.trim().split('\n').at(-1)}`); continue; }
  fs.renameSync(tmp, out);
  done++;
  console.log(`${rel(f)} -> ${rel(out)}`);
}
console.log(`${done} copied, ${skipped} already there. Next: node scripts/broll-index.mjs --dir ${rel(outDir)} --out ${rel(path.join(path.dirname(outDir), '.index'))}`);
