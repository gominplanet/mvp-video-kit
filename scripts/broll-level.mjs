// Level voiceovers to -19 LUFS (true peak -1.5) with a two-pass loudnorm, for B-roll edits.
// Usage: node scripts/broll-level.mjs <edit-folder> [more folders...] [--edits edits/<brand>]
// Reads edits/<folder>/voice.mp3, writes edits/<folder>/voice-19lufs.mp3, prints the measured result.
// --edits: another folder of edit folders (edits/<brand>).
import path from 'node:path';
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
const BIN = path.join(root, 'node_modules/@remotion/compositor-' + process.platform + '-' + process.arch + ({win32: '-msvc', linux: '-gnu'}[process.platform] ?? '') + '');
const env = {...process.env, DYLD_LIBRARY_PATH: BIN};
const ff = (args) => spawnSync(path.join(BIN, 'ffmpeg' + (process.platform === 'win32' ? '.exe' : '')), ['-hide_banner', '-nostdin', ...args], {env, encoding: 'utf8', maxBuffer: 1 << 26});

const argv = process.argv.slice(2);
const ei = argv.indexOf('--edits');
const editsDir = path.resolve(root, ei >= 0 ? argv[ei + 1] : 'edits');
for (const folder of argv.filter((a, i) => a !== '--edits' && argv[i - 1] !== '--edits')) {
  const dir = path.join(editsDir, folder);
  const inp = path.join(dir, 'voice.mp3'), out = path.join(dir, 'voice-19lufs.mp3');
  if (!fs.existsSync(inp)) { console.log(`${folder}: no voice.mp3`); continue; }
  const pass1 = ff(['-i', inp, '-af', 'loudnorm=I=-19:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-']).stderr;
  const json = JSON.parse(pass1.slice(pass1.lastIndexOf('{'), pass1.lastIndexOf('}') + 1));
  const af = `loudnorm=I=-19:TP=-1.5:LRA=11:measured_I=${json.input_i}:measured_TP=${json.input_tp}:measured_LRA=${json.input_lra}:measured_thresh=${json.input_thresh}:offset=${json.target_offset}:linear=true`;
  const enc = ff(['-v', 'error', '-y', '-i', inp, '-af', af, '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '192k', out]);
  if (enc.status !== 0) { console.log(`${folder}: encode failed ${enc.stderr.slice(0, 200)}`); continue; }
  const check = ff(['-i', out, '-af', 'loudnorm=print_format=summary', '-f', 'null', '-']).stderr;
  const i = (check.match(/Input Integrated:\s*(-?[\d.]+)/) || [])[1], tp = (check.match(/Input True Peak:\s*([-+]?[\d.]+)/) || [])[1];
  console.log(`${folder}: in ${json.input_i} LUFS -> ${i} LUFS, peak ${tp} dBTP`);
}
