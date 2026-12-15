#!/usr/bin/env node
// Transcribe any recording or video on this Mac with whisper.cpp (free, local; nothing is uploaded).
//
//   node scripts/th-transcribe.mjs <audio-or-video> <words.json>      (TH_PROMPT="Brand names, people" to help spelling)
//
// Writes {words: [{text, start, end}], chunks: [[a, b]]}.
//
// Why chunks: over a long recording whisper's word times drift by seconds (even with
// DTW), which is useless for cutting. So the audio is first split at its real pauses (ffmpeg
// silencedetect: exact), and each short speech chunk is transcribed on its own. Word times inside a chunk
// are then good to a few tenths of a second, and every chunk edge is a true pause, which is where the cuts go.
// Model: models/ggml-large-v3-turbo.bin (whisper.cpp, Hugging Face ggerganov/whisper.cpp).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn, spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(root, 'node_modules/@remotion/compositor-' + process.platform + '-' + process.arch + ({win32: '-msvc', linux: '-gnu'}[process.platform] ?? '') + '');
const env = {...process.env, DYLD_LIBRARY_PATH: BIN};
const FF = path.join(BIN, 'ffmpeg' + (process.platform === 'win32' ? '.exe' : ''));
const [inArg, outArg] = process.argv.slice(2);
if (!inArg || !outArg) { console.error('usage: th-transcribe.mjs <audio-or-video> <words.json>'); process.exit(1); }
const mp3 = path.resolve(inArg), outFile = path.resolve(outArg);
if (!fs.existsSync(mp3)) { console.error(`not found: ${inArg}`); process.exit(1); }
const model = path.join(root, 'models', 'ggml-large-v3-turbo.bin');
const cli = (await import('./lib/tools.mjs')).WHISPER;
if (!cli) { console.error('whisper-cli not found: run the installer again (setup.sh on a Mac, setup.cmd on Windows)'); process.exit(1); }
if (!fs.existsSync(model)) { console.error(`model missing: ${path.relative(root, model)} (run the installer again: setup.sh on a Mac, setup.cmd on Windows)`); process.exit(1); }
const t0 = Date.now();

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'th-transcribe-'));
const wav = path.join(tmp, 'all.wav');
let r = spawnSync(FF, ['-hide_banner', '-v', 'error', '-y', '-i', mp3, '-vn', '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', wav], {env, encoding: 'utf8'});
if (r.status !== 0) { console.error(r.stderr); process.exit(1); }
const total = +JSON.parse(spawnSync(path.join(BIN, 'ffprobe' + (process.platform === 'win32' ? '.exe' : '')), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'json', wav], {env, encoding: 'utf8'}).stdout).format.duration;

// 1. Speech chunks between real pauses.
function silences(file, from, to, noise, d) {
  const args = ['-hide_banner', ...(from !== undefined ? ['-ss', String(from), '-to', String(to)] : []), '-i', file, '-af', `silencedetect=noise=${noise}dB:d=${d}`, '-f', 'null', '-'];
  const out = spawnSync(FF, args, {env, encoding: 'utf8', maxBuffer: 1 << 26}).stderr;
  const s = [...out.matchAll(/silence_start: ([\d.]+)/g)].map((m) => +m[1] + (from ?? 0));
  const e = [...out.matchAll(/silence_end: ([\d.]+)/g)].map((m) => +m[1] + (from ?? 0));
  return s.map((a, i) => [a, e[i] ?? (to ?? total)]);
}
const sil = silences(wav, undefined, undefined, -35, 0.3);
let chunks = [];
let cur = 0;
for (const [a, b] of sil) { if (a - cur > 0.15) chunks.push([cur, a]); cur = b; }
if (total - cur > 0.15) chunks.push([cur, total]);
// Long chunks (people talk without a 0.3 s pause) are split again at their shorter pauses.
const MAXC = 18;
chunks = chunks.flatMap(([a, b]) => {
  if (b - a <= MAXC) return [[a, b]];
  const inner = silences(wav, a, b, -38, 0.12).map(([x, y]) => (x + y) / 2);
  const out = []; let s = a;
  for (const m of inner) if (m - s > 4 && b - m > 2 && (m - s > MAXC * 0.6)) { out.push([s, m]); s = m; }
  out.push([s, b]);
  return out;
});
chunks = chunks.map(([a, b]) => [Math.max(0, a - 0.08), Math.min(total, b + 0.08)]);
// A chunk under 1.2 s is too short for whisper to hear on its own (a 0.5 s "The bridge" came back
// empty, padded with silence it came back as "Thank you.", and joined to the chunk before it was still dropped,
// because it starts the next sentence). Such a chunk is transcribed together with the chunk after it (or before
// it, for the last one), and only the words that fall inside the short chunk are kept.
const ctx = chunks.map(([a, b], i) => {
  if (b - a >= 1.2 || chunks.length < 2) return null;
  return i < chunks.length - 1 ? [a, Math.min(chunks[i + 1][1], a + MAXC)] : [Math.max(chunks[i - 1][0], b - MAXC), b];
});

// 2. Transcribe the chunks, three at a time.
const HALLUCINATION = /^(thank you\.?|thanks for watching\.?|you\.?|bye\.?|\.+|\[.*\])$/i;
async function transcribe(i, [ka, kb]) {
  // ka..kb: the chunk whose words are kept; a..b: the audio whisper hears (wider for a short chunk, see ctx)
  const [a, b] = ctx[i] ?? [ka, kb];
  const cw = path.join(tmp, `c${i}.wav`);
  spawnSync(FF, ['-hide_banner', '-v', 'error', '-y', '-ss', a.toFixed(3), '-to', b.toFixed(3), '-i', wav, '-c:a', 'pcm_s16le', cw], {env});
  const jf = path.join(tmp, `c${i}.json`);
  // a failed run is tried again, then on the CPU (-ng): whisper sometimes fails on a virtual or busy machine's GPU
  let err = '';
  for (const extra of [[], [], ['-ng']]) {
    if (fs.existsSync(jf)) break;
    err = await new Promise((res) => {
      const p = spawn(cli, ['-m', model, '-f', cw, '-l', 'en', '-ml', '1', '-sow', '-oj', '-of', path.join(tmp, `c${i}`), '-t', '3',
        '--prompt', process.env.TH_PROMPT ?? '', ...extra], {stdio: ['ignore', 'ignore', 'pipe']});
      let e = ''; p.stderr.on('data', (d) => { e += d; });
      p.on('close', (code) => res(code === 0 ? '' : e));
    });
  }
  if (!fs.existsSync(jf)) { console.error(`whisper failed on ${a.toFixed(1)}-${b.toFixed(1)} s: ${err.trim().split(/\r?\n/).slice(-2).join(' / ')}`); return []; }
  const words = [];
  for (const seg of JSON.parse(fs.readFileSync(jf, 'utf8')).transcription ?? []) {
    const raw = String(seg.text ?? ''), text = raw.trim();
    if (!text || /^\[.*\]$/.test(text)) continue;
    const s = Math.min(b, a + seg.offsets.from / 1000), e = Math.min(b, a + seg.offsets.to / 1000);
    if (words.length && !/^\s/.test(raw)) { words.at(-1).text += text; words.at(-1).end = e; } else words.push({text, start: s, end: e});
  }
  const joined = words.map((w) => w.text).join(' ').trim();
  if (HALLUCINATION.test(joined)) return [];
  // a short chunk heard with its neighbour keeps only its own words (by the middle of each word)
  return ctx[i] ? words.filter((w) => (w.start + w.end) / 2 >= ka - 0.05 && (w.start + w.end) / 2 <= kb + 0.05) : words;
}
const results = new Array(chunks.length);
let next = 0;
await Promise.all([0, 1, 2].map(async () => { while (next < chunks.length) { const i = next++; results[i] = await transcribe(i, chunks[i]); } }));
// A short chunk heard with its neighbour can take a word that belongs to that neighbour (word times drift by a few
// tenths): drop its trailing words that repeat the next chunk's first words (or leading words repeating the end
// of the chunk before, when the context was the chunk before).
const tk = (w) => w.text.toLowerCase().replace(/[^a-z0-9']/g, '');
results.forEach((r, i) => {
  if (!ctx[i] || !r.length) return;
  const after = i < chunks.length - 1, nb = (results[after ? i + 1 : i - 1] ?? []).map(tk), mine = r.map(tk);
  for (let k = Math.min(mine.length, nb.length); k > 0; k--) {
    const same = after ? mine.slice(-k).join(' ') === nb.slice(0, k).join(' ') : mine.slice(0, k).join(' ') === nb.slice(-k).join(' ');
    if (same) { results[i] = after ? r.slice(0, -k) : r.slice(k); break; }
  }
});
const words = results.flat().map((w) => ({text: w.text, start: +w.start.toFixed(3), end: +Math.max(w.start + 0.05, w.end).toFixed(3)}));
fs.mkdirSync(path.dirname(outFile), {recursive: true});
fs.writeFileSync(outFile, JSON.stringify({source: 'whisper.cpp large-v3-turbo, per speech chunk', words, chunks: chunks.map(([a, b]) => [+a.toFixed(3), +b.toFixed(3)])}, null, 1));
fs.rmSync(tmp, {recursive: true, force: true});
console.log(`${words.length} words in ${chunks.length} speech chunks, ${((Date.now() - t0) / 1000).toFixed(0)} s -> ${path.relative(root, outFile)}`);
