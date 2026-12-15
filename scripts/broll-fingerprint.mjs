// Content fingerprints of the B-roll library, for the unique-footage rule (for brands that run an AI
// duplicate checker runs over every video, so no footage may appear in two videos). For every video clip in
// the footage index: 2 frames a second, each a 64-bit difference hash of a 9x8 grey thumbnail, stored
// as 16 hex digits in fingerprints.json beside the index ({clipId: [hash, ...]}, frame i at about i/2 s).
// Two frames whose hashes differ in 8 bits or fewer show the same picture (same scene, even when one copy is
// regraded or cropped a little); unrelated clips almost never come within 15 bits.
// Usage: node scripts/broll-fingerprint.mjs [--all]   (only clips not fingerprinted yet, unless --all)
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const BIN = path.join(root, 'node_modules/@remotion/compositor-' + process.platform + '-' + process.arch + ({win32: '-msvc', linux: '-gnu'}[process.platform] ?? '') + '');
// --index footage/<brand>/.index/index.json; fingerprints.json is written beside it.
const ii = process.argv.indexOf('--index');
const indexFile = path.resolve(root, ii > 0 ? process.argv[ii + 1] : 'footage/.index/index.json');
const out = path.join(path.dirname(indexFile), 'fingerprints.json');
const index = JSON.parse(fs.readFileSync(indexFile, 'utf8')).clips;
const db = fs.existsSync(out) && !process.argv.includes('--all') ? JSON.parse(fs.readFileSync(out, 'utf8')) : {};
const todo = index.filter((c) => (c.kind ?? 'video') === 'video' && c.duration > 0 && !db[c.id]);

const hashClip = (file) => new Promise((resolve) => {
  // The bundled ffmpeg has no fps filter: -r 2 on the output samples two frames a second.
  const p = spawn(path.join(BIN, 'ffmpeg' + (process.platform === 'win32' ? '.exe' : '')), ['-nostdin', '-v', 'error', '-i', path.join(root, file), '-an', '-vf', 'scale=9:8:flags=area,format=gray', '-r', '2', '-c:v', 'rawvideo', '-f', 'image2pipe', 'pipe:1'],
    {env: {...process.env, DYLD_LIBRARY_PATH: BIN}, stdio: ['ignore', 'pipe', 'ignore']});
  const chunks = [];
  p.stdout.on('data', (d) => chunks.push(d));
  p.on('close', () => {
    const buf = Buffer.concat(chunks), hs = [];
    for (let i = 0; i + 72 <= buf.length; i += 72) {
      let h = '';
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) h += buf[i + y * 9 + x] > buf[i + y * 9 + x + 1] ? '1' : '0';
      hs.push(BigInt('0b' + h).toString(16).padStart(16, '0'));
    }
    resolve(hs);
  });
});

let done = 0;
const worker = async () => {
  while (todo.length) {
    const c = todo.shift();
    const hs = await hashClip(c.file);
    if (hs.length) db[c.id] = hs; else console.error(`no frames: ${c.id}`);
    if (++done % 25 === 0) { fs.writeFileSync(out, JSON.stringify(db)); console.error(`${done} clips`); }
  }
};
await Promise.all(Array.from({length: 4}, worker));
fs.writeFileSync(out, JSON.stringify(db));
console.log(JSON.stringify({clips: Object.keys(db).length, added: done}));
