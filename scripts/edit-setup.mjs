#!/usr/bin/env node
// Start an edit folder: edits/<brand>/<date>-<id>-<slug>/ with the voice levelled and its words timed.
//
//   B-roll ad (a voiceover to cut footage to):
//     node scripts/edit-setup.mjs voice <brand> <folder-name> <voice.mp3> [--words words.json]
//       --words: word times you already have (ElevenLabs, vo-split); otherwise the voice is transcribed here.
//   Overlays on the creator's own finished cut (picture and sound are never changed):
//     node scripts/edit-setup.mjs overlay <brand> <folder-name> <their-cut.mp4>
//       Makes a short-GOP copy, sets the cut up as one piece for th-build, transcribes it, and lists THEIR cuts
//       (their-cuts.json) so every insert can start or end exactly on one of them.
//
// Then: python3 scripts/th-retime.py edits/<brand>/<folder> --write   (word times from the sound, before any captions)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(root, 'node_modules/@remotion/compositor-' + process.platform + '-' + process.arch + ({win32: '-msvc', linux: '-gnu'}[process.platform] ?? ''));
const env = {...process.env, DYLD_LIBRARY_PATH: BIN};
const [mode, brand, folder, input] = process.argv.slice(2);
const opt = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
if (!['voice', 'overlay'].includes(mode) || !brand || !folder || !input) { console.error(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport')[0]); process.exit(1); }
const dir = path.join(root, 'edits', brand, folder);
fs.mkdirSync(dir, {recursive: true});
const run = (cmd, args) => { const r = spawnSync(cmd, args, {cwd: root, env, encoding: 'utf8', maxBuffer: 1 << 26}); if (r.status !== 0) { console.error(r.stderr || r.stdout); process.exit(1); } return r.stdout; };
const ff = (args) => run(path.join(BIN, 'ffmpeg' + (process.platform === 'win32' ? '.exe' : '')), ['-nostdin', '-v', 'error', '-y', ...args]);
const src = path.resolve(root, input);
if (!fs.existsSync(src)) { console.error(`not found: ${input}`); process.exit(1); }
if (path.resolve(dir).toLowerCase() === path.dirname(src).toLowerCase()) { console.error('keep the source file outside the edit folder'); process.exit(1); }

if (mode === 'voice') {
  ff(['-i', src, '-vn', '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '192k', path.join(dir, 'voice.mp3')]);
  if (opt('--words')) fs.copyFileSync(path.resolve(root, opt('--words')), path.join(dir, 'words.json'));
  else run('node', ['scripts/th-transcribe.mjs', path.join(dir, 'voice.mp3'), path.join(dir, 'words.json')]);
  const w = JSON.parse(fs.readFileSync(path.join(dir, 'words.json'), 'utf8'));
  if (!w.audio_duration_secs) { w.audio_duration_secs = +run(path.join(BIN, 'ffprobe' + (process.platform === 'win32' ? '.exe' : '')), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(dir, 'voice.mp3')]).trim(); fs.writeFileSync(path.join(dir, 'words.json'), JSON.stringify(w, null, 1)); }
  console.log(run('node', ['scripts/broll-level.mjs', folder, '--edits', `edits/${brand}`]).trim());
  console.log(`ready: edits/${brand}/${folder} (voice.mp3, voice-19lufs.mp3, words.json). Next: th-retime, then write plan.json.`);
} else {
  // 1. a short-GOP copy of their cut, at its own frame rate (their file is never touched)
  const copyDir = path.join(root, 'footage', brand, 'their-cuts');
  fs.mkdirSync(copyDir, {recursive: true});
  const copy = path.join(copyDir, `${folder}.mp4`);
  if (copy.toLowerCase() === src.toLowerCase()) { console.error('refused: the copy would overwrite the original'); process.exit(1); }
  if (!fs.existsSync(copy)) ff(['-i', src, '-fps_mode', 'passthrough', '-c:v', 'libx264', '-preset', 'fast', '-crf', '15', '-g', '10', '-bf', '0', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', copy]);
  const probe = JSON.parse(run(path.join(BIN, 'ffprobe' + (process.platform === 'win32' ? '.exe' : '')), ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', copy]));
  const dur = +probe.format.duration, {width, height} = probe.streams[0];
  // 2. one piece: the whole cut, picture and sound as they are
  const rel = path.relative(root, copy).replaceAll('\\', '/');
  fs.writeFileSync(path.join(dir, 'pieces.json'), JSON.stringify({takes: [{file: rel, hdr: false, width, height}], pieces: [{take: 0, file: rel, a: 0, b: +dur.toFixed(4), at: 0, major: true}]}, null, 1));
  fs.writeFileSync(path.join(dir, 'cuts.json'), '[]');
  ff(['-i', copy, '-vn', '-ac', '2', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '256k', path.join(dir, 'voice.mp3')]);
  run('node', ['scripts/th-transcribe.mjs', path.join(dir, 'voice.mp3'), path.join(dir, 'words.json')]);
  const w = JSON.parse(fs.readFileSync(path.join(dir, 'words.json'), 'utf8')); w.audio_duration_secs = +dur.toFixed(3); fs.writeFileSync(path.join(dir, 'words.json'), JSON.stringify(w, null, 1));
  console.log(run('node', ['scripts/broll-level.mjs', folder, '--edits', `edits/${brand}`]).trim());
  // 3. their cuts: index the copy alone (frame-accurate cut finding, plus a contact sheet to look at)
  const tmp = fs.mkdtempSync(path.join((process.platform === 'win32' ? (fs.mkdirSync(path.join(root, '.tmp'), {recursive: true}), path.join(root, '.tmp')) : os.tmpdir()), 'their-cut-'));
  try { fs.linkSync(copy, path.join(tmp, `${folder}.mp4`)); } catch { fs.copyFileSync(copy, path.join(tmp, `${folder}.mp4`)); }
  run('node', ['scripts/broll-index.mjs', '--dir', tmp, '--out', path.join(tmp, '.index'), '--only', 'all']);
  const idx = JSON.parse(fs.readFileSync(path.join(tmp, '.index', 'index.json'), 'utf8')).clips[0];
  fs.writeFileSync(path.join(dir, 'their-cuts.json'), JSON.stringify(idx?.cuts ?? [], null, 1));
  const sheet = path.join(tmp, '.index', 'sheets', `${idx?.id}.jpg`);
  if (fs.existsSync(sheet)) fs.copyFileSync(sheet, path.join(dir, 'their-cut-sheet.jpg'));
  fs.rmSync(tmp, {recursive: true, force: true});
  console.log(`ready: edits/${brand}/${folder}: ${dur.toFixed(2)} s, their cuts: ${(idx?.cuts ?? []).length ? (idx.cuts.join(', ') + ' s') : 'none found'} (their-cuts.json, their-cut-sheet.jpg).`);
  console.log('Next: th-retime --write, th-dropscan, then th-plan.json with "voice": "voice-19lufs.mp3", "tail": 0, "punch": [1, 1], and inserts that start or end on their cuts.');
}
