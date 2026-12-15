#!/usr/bin/env node
// Listen back to a finished talking-head cut: every sentence must be heard and make sense. Transcribes the cut's sound on its own, in overlapping 13 s windows, and compares it with the script:
// script words missing (a clipped or dropped word), words heard twice in a row (a kept restart), and the full text.
//
//   node scripts/th-verify.mjs <edit-folder> --edits edits/<brand>
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(root, 'node_modules/@remotion/compositor-' + process.platform + '-' + process.arch + ({win32: '-msvc', linux: '-gnu'}[process.platform] ?? '') + '');
const env = {...process.env, DYLD_LIBRARY_PATH: BIN};
const folder = process.argv[2];
const editsArg = process.argv.indexOf('--edits'); // --edits <dir>: another folder of edit folders (edits/<brand>)
const dir = path.join(editsArg > 0 ? path.resolve(root, process.argv[editsArg + 1]) : path.join(root, 'edits'), folder);
const cfg = JSON.parse(fs.readFileSync(path.join(dir, 'takes.json'), 'utf8'));
const scriptData = JSON.parse(fs.readFileSync(path.join(root, cfg.script.file), 'utf8'));
const list = scriptData.videos ?? scriptData.scripts ?? [];
const found = list.find((x) => (cfg.script.id !== undefined && x.id === cfg.script.id) || (cfg.script.n !== undefined && x.n === cfg.script.n));
if (!found) { console.error(`video ${cfg.script.id ?? cfg.script.n} not found in ${cfg.script.file}`); process.exit(1); }
const script = {...found, beats: (found.beats ?? found.lines).map((b) => ({...b, say: b.said ?? b.say ?? b.text}))};
const ALIAS = Object.fromEntries('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ').map((w, i) => [String(i), w])); // digits and number words count as the same
const tok = (w) => { const t = w.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, ''); return ALIAS[t] ?? t; };
const WHISPER = (await import('./lib/tools.mjs')).WHISPER;
const MODEL = path.join(root, 'models', 'ggml-large-v3-turbo.bin');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'th-verify-'));
const wav = path.join(tmp, 'v.wav');
spawnSync(path.join(BIN, 'ffmpeg' + (process.platform === 'win32' ? '.exe' : '')), ['-v', 'error', '-y', '-i', path.join(dir, 'voice-19lufs.mp3'), '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', wav], {env});
const dur = +JSON.parse(spawnSync(path.join(BIN, 'ffprobe' + (process.platform === 'win32' ? '.exe' : '')), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'json', wav], {env, encoding: 'utf8'}).stdout).format.duration;
const parts = [];
for (let a = 0; a < dur - 0.5; a += 12) {
  const cw = path.join(tmp, `w${a}.wav`);
  spawnSync(path.join(BIN, 'ffmpeg' + (process.platform === 'win32' ? '.exe' : '')), ['-v', 'error', '-y', '-ss', String(a), '-to', String(Math.min(dur, a + 13)), '-i', wav, '-c:a', 'pcm_s16le', cw], {env});
  parts.push((spawnSync(WHISPER, ['-m', MODEL, '-f', cw, '-l', 'en', '-nt', '-np', '-t', '6'], {encoding: 'utf8'}).stdout || '').trim());
}
fs.rmSync(tmp, {recursive: true, force: true});
// Join windows, dropping the words a window repeats from the one before (the 1 s overlap).
let heard = [];
for (const p of parts) {
  const w = p.split(/\s+/).filter((x) => tok(x));
  let k = 0;
  for (let n = Math.min(8, heard.length, w.length); n >= 2; n--) if (heard.slice(-n).map(tok).join(' ') === w.slice(0, n).map(tok).join(' ')) { k = n; break; }
  heard = heard.concat(w.slice(k));
}
const H = heard.map(tok), S = script.beats.map((b) => b.say.replace(/^\s*[A-Z][A-Z]+\s*:\s*/g, '')).join(' ').split(/\s+/).filter((x) => tok(x));
const St = S.map(tok);
// script words not heard (longest common subsequence)
const D = Array.from({length: St.length + 1}, () => new Int16Array(H.length + 1));
for (let i = 1; i <= St.length; i++) for (let j = 1; j <= H.length; j++) D[i][j] = St[i - 1] === H[j - 1] ? D[i - 1][j - 1] + 1 : Math.max(D[i - 1][j], D[i][j - 1]);
const missing = [];
for (let i = St.length, j = H.length; i > 0;) {
  if (j > 0 && St[i - 1] === H[j - 1]) { i--; j--; } else if (j > 0 && D[i][j - 1] >= D[i - 1][j]) j--; else { missing.unshift(S[i - 1]); i--; }
}
// words heard twice in a row (a restart left in): any 2-4 word run repeated immediately
const repeats = [];
for (let n = 4; n >= 2; n--) for (let i = 0; i + 2 * n <= H.length; i++) if (H.slice(i, i + n).join(' ') === H.slice(i + n, i + 2 * n).join(' ')) repeats.push(heard.slice(i, i + 2 * n).join(' '));
console.log(JSON.stringify({seconds: +dur.toFixed(2), heard: heard.join(' '), scriptWordsNotHeard: missing, heardTwice: [...new Set(repeats)]}, null, 1));
