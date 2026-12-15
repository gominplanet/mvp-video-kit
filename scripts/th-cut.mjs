#!/usr/bin/env node
// Cut a talking-head (or POV voiceover) video from raw takes: keep the last good attempt of every
// script sentence, drop false starts, fillers and long pauses, and write a clean A-roll.
//
//   node scripts/th-cut.mjs <edit-folder>
//
// Input: edits/<folder>/takes.json
//   { "script": {"file": "brands/acme/scripts.json", "id": "A01"},
//     "takes": [ {"file": "footage/acme/h264/take-a01.mp4", "words": "take1-words.json"} ],
//     "productWords": ["Acme"],   (optional: a short beat is kept before the first line that names the product)
//     "maxPause": 0.35, "keepPause": 0.1 }
// Word files (in the edit folder) may be ElevenLabs Scribe ({words: [{text, start, end, type}]}),
// whisper.cpp JSON from `whisper-cli -ml 1 -sow -ojf` ({transcription: [{offsets: {from, to}, text}]}),
// or a plain list [{text, start, end}].
//
// Output in the edit folder:
//   pieces.json       the kept pieces: which take, source in/out, and where each starts on the cut
//   take<N>-sdr.mp4   an SDR copy of a take filmed in HDR (the iPhone default)
//   words.json        word times on the cut, spelled as in the script where they match (brand names)
//   cuts.json         timeline times of every jump cut (th-build punches in or out at each one)
//   voice.mp3, voice-19lufs.mp3   the A-roll's sound, levelled to -19 LUFS
//   cut-report.json   what was kept and dropped
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(root, 'node_modules/@remotion/compositor-' + process.platform + '-' + process.arch + ({win32: '-msvc', linux: '-gnu'}[process.platform] ?? '') + '');
const env = {...process.env, DYLD_LIBRARY_PATH: BIN};
const run = (bin, args) => spawnSync(path.join(BIN, bin), args, {env, encoding: 'utf8', maxBuffer: 1 << 28});

const folder = process.argv[2];
if (!folder) { console.error('usage: th-cut.mjs <edit-folder> [--edits <dir>]'); process.exit(1); }
// --edits <dir>: the folder holding the edit folders (usually edits/<brand>)
const editsArg = process.argv.indexOf('--edits');
const dir = path.join(editsArg > 0 ? path.resolve(root, process.argv[editsArg + 1]) : path.join(root, 'edits'), folder);
const cfg = JSON.parse(fs.readFileSync(path.join(dir, 'takes.json'), 'utf8'));
const MAXPAUSE = cfg.maxPause ?? 0.4, KEEP = cfg.keepPause ?? 0.12;
const FILLERS = new Set(['um', 'uh', 'erm', 'er', 'ah', 'hmm', 'mm', 'uhm', 'umm']);

// ---- script ----
const scriptData = JSON.parse(fs.readFileSync(path.join(root, cfg.script.file), 'utf8'));
const list = scriptData.videos ?? scriptData.scripts ?? [];
const found = list.find((s) => (cfg.script.id !== undefined && s.id === cfg.script.id) || (cfg.script.n !== undefined && s.n === cfg.script.n));
if (!found) throw new Error(`script ${cfg.script.id ?? cfg.script.n} not found in ${cfg.script.file}`);
// scripts.json lines are {say | text}; the cut uses the words said (the creator's final wording, if it was changed)
const script = {...found, beats: (found.beats ?? found.lines).map((b) => ({...b, say: b.said ?? b.say ?? b.text}))};
const ALIAS = cfg.alias ?? {}; // spoken spelling -> script spelling, e.g. {"acmee": "acme"}
const tok = (w) => { const t = w.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, ''); return ALIAS[t] ?? t; };
const fullText = script.beats.map((b) => b.say.replace(/^\s*[A-Z][A-Za-z]+\s*:\s*/, '')).join(' ');
const sentences = fullText.match(/[^.?!]+[.?!]+(\s+|$)|[^.?!]+$/g).map((s) => s.trim()).filter(Boolean)
  .map((s) => ({text: s, words: s.split(/\s+/).filter((w) => tok(w))}));

// ---- transcripts ----
function loadWords(file) {
  const d = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
  if (Array.isArray(d.transcription)) { // whisper.cpp: a piece without a leading space continues the previous word
    const out = [];
    for (const seg of d.transcription) {
      const raw = String(seg.text ?? ''), text = raw.trim();
      if (!text) continue;
      const start = seg.offsets.from / 1000, end = seg.offsets.to / 1000;
      if (out.length && !/^\s/.test(raw)) { out.at(-1).text += text; out.at(-1).end = end; } else out.push({text, start, end});
    }
    return out.filter((w) => tok(w.text));
  }
  const ws = Array.isArray(d) ? d : Array.isArray(d.words) ? d.words.filter((w) => !w.type || w.type === 'word') : null;
  if (!ws) throw new Error(`unknown word format in ${file}`);
  return ws.map((w) => ({text: String(w.text ?? w.word ?? '').trim(), start: +w.start, end: +w.end})).filter((w) => tok(w.text));
}
const T = [];
cfg.takes.forEach((tk, ti) => loadWords(tk.words).forEach((w) => T.push({...w, take: ti, t: tok(w.text), idx: T.length})));
if (!T.length) throw new Error('no words in the transcripts');

// ---- alignment: LCS between a sentence and a window of transcript words ----
function lcs(a, b) {
  const m = a.length, n = b.length, D = Array.from({length: m + 1}, () => new Int16Array(n + 1));
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) D[i][j] = a[i - 1] === b[j - 1] ? D[i - 1][j - 1] + 1 : Math.max(D[i - 1][j], D[i][j - 1]);
  const pairs = [];
  for (let i = m, j = n; i > 0 && j > 0;) {
    if (a[i - 1] === b[j - 1]) { pairs.unshift([i - 1, j - 1]); i--; j--; } else if (D[i - 1][j] >= D[i][j - 1]) i--; else j--;
  }
  return pairs;
}
const cands = sentences.map((s) => {
  const S = s.words.map(tok), L = S.length, out = [];
  for (let i = 0; i < T.length; i++) {
    let best = null;
    for (let len = Math.max(1, Math.floor(L * 0.6)); len <= Math.ceil(L * 1.4) + 1 && i + len <= T.length; len++) {
      if (T[i + len - 1].take !== T[i].take) break;
      const win = T.slice(i, i + len).map((w) => w.t);
      const pairs = lcs(S, win);
      if (!pairs.length) continue;
      const a = i + pairs[0][1], b = i + pairs.at(-1)[1];
      const ratio = 2 * pairs.length / (L + (b - a + 1));
      if (!best || ratio > best.ratio) best = {a, b, ratio, pairs: pairs.map(([si, tj]) => [si, i + tj])};
    }
    if (best && best.ratio >= 0.6 && !out.some((c) => c.a === best.a && c.b === best.b)) out.push(best);
  }
  return out;
});
// Dynamic programming: one span per sentence, in order, maximising match quality, preferring later
// attempts (a retake comes after the stumble). A sentence may be skipped (it was never said well).
const N = sentences.length, memo = new Map();
function best(si, after) {
  if (si === N) return {score: 0, picks: []};
  const key = si + ':' + after;
  if (memo.has(key)) return memo.get(key);
  let res = (() => { const r = best(si + 1, after); return {score: r.score - 0.8, picks: [null, ...r.picks]}; })();
  for (const c of cands[si]) {
    if (c.a <= after) continue;
    const r = best(si + 1, c.b);
    const score = c.ratio + 0.002 * (c.a / T.length) + r.score;
    if (score > res.score + 1e-9) res = {score, picks: [c, ...r.picks]};
  }
  memo.set(key, res);
  return res;
}
const picks = best(0, -1).picks;

// ---- ad-libs: a chosen span grows to the whole spoken phrase around it (words said in the same breath,
// up to the sentence break), so a reworded start like "So I don't have to retrace my steps" isn't trimmed
// to "my steps". It never grows into the span of another sentence or past a pause.
picks.forEach((c, si) => {
  if (!c) return;
  const prevB = picks.slice(0, si).reverse().find(Boolean)?.b ?? -1;
  const nextA = picks.slice(si + 1).find(Boolean)?.a ?? T.length;
  const ends = (w) => /[.?!]["')]?$/.test(w.text);
  while (c.a - 1 > prevB && T[c.a - 1].take === T[c.a].take && T[c.a].start - T[c.a - 1].end < MAXPAUSE && !ends(T[c.a - 1]) && !FILLERS.has(T[c.a - 1].t)) c.a--;
  while (c.b + 1 < nextA && T[c.b + 1].take === T[c.b].take && T[c.b + 1].start - T[c.b].end < MAXPAUSE && !ends(T[c.b])) c.b++;
});

// ---- the closing line keeps an ad-libbed tail (words said right after the last line, so the ending isn't cut off). Words that follow the last kept line in the same breath
// (gaps under 0.6 s, within 3 s) stay, unless they're set chatter ("okay", "cut", "again", "sorry"...).
{
  const lastIdx = picks.map(Boolean).lastIndexOf(true);
  const c = picks[lastIdx];
  if (c) {
    let b = c.b;
    while (b + 1 < T.length && T[b + 1].take === T[c.b].take && T[b + 1].start - T[b].end < 0.6 && T[b + 1].end - T[c.b].end < 3) b++;
    const tail = T.slice(c.b + 1, b + 1);
    if (tail.length && !tail.some((w) => /^(okay|ok|cut|again|sorry|wait|hold|redo|good|thank|thanks|um|uh)$/.test(w.t))) c.b = b;
  }
}

// ---- kept words, spelled as the script where they match ----
const kept = [];
picks.forEach((c, si) => {
  if (!c) return;
  const map = new Map(c.pairs.map(([s, t]) => [t, s]));
  for (let t = c.a; t <= c.b; t++) {
    const w = T[t];
    if (FILLERS.has(w.t)) continue;
    kept.push({...w, text: map.has(t) ? sentences[si].words[map.get(t)] : w.text, sentence: si});
  }
});

// ---- segments: split at pauses longer than MAXPAUSE, at take changes and between non-adjacent words ----
const segs = [];
kept.forEach((w, i) => {
  const p = kept[i - 1];
  const gap = p ? w.start - p.end : Infinity;
  // Adjacent only if nothing was dropped between them in the transcript (a stumble or a filler) and the pause is short.
  if (p && w.idx === p.idx + 1 && gap <= MAXPAUSE) { segs.at(-1).words.push(w); segs.at(-1).end = w.end; }
  else segs.push({take: w.take, start: w.start, end: w.end, words: [w]});
});
// ---- cut points on the voice itself. Transcript word times carry slack, so each kept stretch
// is trimmed to where the voice really starts and stops (10 ms loudness frames of the take), and pauses inside
// it longer than 0.25 s are cut down to about 0.1 s. Cuts between lines are "major" (th-build changes the zoom
// there); the small pause trims inside a line are "minor" (same zoom, so the frame doesn't flicker).
function envelope(file) {
  const r = spawnSync(path.join(BIN, 'ffmpeg' + (process.platform === 'win32' ? '.exe' : '')), ['-hide_banner', '-v', 'error', '-i', file, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', '-f', 'wav', 'pipe:1'], {env, maxBuffer: 1 << 30});
  const buf = r.stdout;
  if (!buf || buf.length < 100) return null;
  let p = 12;
  while (p + 8 < buf.length && buf.toString('ascii', p, p + 4) !== 'data') p += 8 + buf.readUInt32LE(p + 4);
  const start = p + 8, n = Math.floor((buf.length - start) / 2), H = 160;
  const db = new Float32Array(Math.floor(n / H));
  for (let i = 0; i < db.length; i++) {
    let e = 0;
    for (let k = 0; k < H; k++) { const v = buf.readInt16LE(start + 2 * (i * H + k)) / 32768; e += v * v; }
    db[i] = 10 * Math.log10(e / H + 1e-10);
  }
  const sorted = Array.from(db).sort((x, y) => x - y);
  const q = (f) => sorted[Math.floor(f * (sorted.length - 1))];
  // Breath and background (birds, wind, a car) sit 10-15 dB above the quietest tenth; speech sits within ~24 dB of its peaks.
  // thr finds speech (breath and background stay below it); thrLo, much lower, follows a word's soft start and fading
  // end so no syllable is clipped.
  return {db, thr: Math.max(q(0.1) + 14, q(0.95) - 24), thrLo: Math.max(q(0.1) + 6, q(0.95) - 36), hop: 0.01};
}
const envs = cfg.takes.map((tk) => envelope(path.join(root, tk.file)));
// Cut only where it's needed: a stretch is split only at a dead pause of GAP (0.7 s) or more, and the pause left at that cut is
// natural (about 0.3 s). Ordinary pauses inside a sentence stay. Each piece starts just before the first sound and
// ends after the last one has faded (low threshold), and no piece is shorter than about a second.
const GAP = cfg.innerPause ?? 0.7, PRE = 0.08, POST = 0.14, MINPIECE = cfg.minPiece ?? 1.0;
const pieces0 = [];
segs.forEach((s) => {
  const E = envs[s.take];
  const takeWords = T.filter((x) => x.take === s.take && !s.words.some((w) => w.idx === x.idx));
  const before = takeWords.filter((x) => x.end <= s.start + 0.05).at(-1);
  const after = takeWords.find((x) => x.start >= s.end - 0.05);
  // The stretch's outer edges come from the audio, because transcript word times can be 0.4-0.8 s off: it ends with
  // the burst of sound that holds its last word, and starts with the one that holds its first word (bursts split at
  // dips over 60 ms). 203: "Android" was clipped where the transcript timed the next attempt too early, and a fixed
  // window then let "I drop a" from a false start slip in after "changed everything".
  let lo = Math.max(0, s.start - 0.3, before ? before.end : 0), hi = Math.min(s.end + 0.45, after ? after.start : Infinity);
  if (E) {
    const N = E.db.length, f0 = Math.max(0, Math.floor((s.start - 1.2) / E.hop)), f1 = Math.min(N - 1, Math.ceil((s.end + 1.2) / E.hop));
    const fine = [];
    for (let f = f0; f <= f1; f++) { if (E.db[f] < E.thr) continue; const last = fine.at(-1); if (last && f - last[1] <= 6) last[1] = f; else fine.push([f, f]); }
    const bursts = fine.filter(([x, y]) => y - x >= 2);
    const endB = [...bursts].reverse().find(([x, y]) => x * E.hop <= s.end + 0.15 && (y + 1) * E.hop >= s.end - 0.6);
    const startB = bursts.find(([x, y]) => (y + 1) * E.hop >= s.start - 0.15 && x * E.hop <= s.start + 0.6);
    if (endB) hi = (endB[1] + 1) * E.hop;
    if (startB) lo = startB[0] * E.hop;
  }
  let runs = [];
  if (E) {
    const f0 = Math.floor(lo / E.hop), f1 = Math.min(E.db.length - 1, Math.ceil(hi / E.hop));
    for (let f = f0; f <= f1; f++) {
      if (E.db[f] < E.thr) continue;
      const last = runs.at(-1);
      if (last && f - last[1] <= 12) last[1] = f; else runs.push([f, f]);
    }
    runs = runs.filter(([x, y]) => y - x >= 2);
  }
  if (!runs.length) { pieces0.push({take: s.take, a: Math.max(0, s.start - KEEP), b: s.end + KEEP, words: s.words, major: true}); return; }
  const groups = [[runs[0][0], runs[0][1]]];
  for (const [x, y] of runs.slice(1)) { if ((x - groups.at(-1)[1]) * E.hop >= GAP) groups.push([x, y]); else groups.at(-1)[1] = y; }
  // edges follow the soft start and the fading end of the words
  // edges follow the soft start and the fading end (quieter than speech, louder than the room), never into new speech
  const N2 = E.db.length;
  const edged = groups.map(([x, y]) => {
    let x2 = x; while (x2 - 1 >= 0 && x - (x2 - 1) <= 25 && E.db[x2 - 1] >= E.thrLo && E.db[x2 - 1] < E.thr) x2--;
    let y2 = y; while (y2 + 1 < N2 && (y2 + 1) - y <= 40 && E.db[y2 + 1] >= E.thrLo && E.db[y2 + 1] < E.thr) y2++;
    let nextOn = y2 + 1; while (nextOn < N2 && nextOn - y2 <= 30 && E.db[nextOn] < E.thr) nextOn++;
    let prevOff = x2 - 1; while (prevOff >= 0 && x2 - prevOff <= 30 && E.db[prevOff] < E.thr) prevOff--;
    const aa = Math.max(x2 * E.hop - PRE, prevOff >= 0 && x2 - prevOff <= 30 ? (prevOff + 1) * E.hop + 0.03 : 0);
    const bb = Math.min((y2 + 1) * E.hop + POST, nextOn < N2 && nextOn - y2 <= 30 ? nextOn * E.hop - 0.03 : Infinity);
    return [Math.max(0, aa), bb];
  });
  edged.forEach(([a, b], gi) => pieces0.push({take: s.take, a, b, words: [], major: true}));
  const mine = pieces0.slice(pieces0.length - edged.length);
  for (const w of s.words) {
    const mid = (w.start + w.end) / 2;
    const pc = mine.find((x) => mid >= x.a && mid <= x.b) ?? mine.reduce((best, x) => (Math.min(Math.abs(mid - x.a), Math.abs(mid - x.b)) < Math.min(Math.abs(mid - best.a), Math.abs(mid - best.b)) ? x : best));
    pc.words.push(w);
  }
});
// A piece with no words is breath or noise: drop it. Neighbouring pieces of one take that are close join up, and a
// piece under MINPIECE joins its neighbour (keeping the pause between them), so nothing flashes by.
const segs2 = [];
for (const pc of pieces0) {
  if (!pc.words.length) continue;
  const prev = segs2.at(-1);
  if (prev && prev.take === pc.take && pc.a - prev.b < 1.5 && pc.a >= prev.b - 0.05 && (pc.a - prev.b < 0.35 || pc.b - pc.a < MINPIECE || prev.b - prev.a < MINPIECE)) {
    prev.b = Math.max(prev.b, pc.b); prev.words.push(...pc.words); continue;
  }
  segs2.push(pc);
}
segs.length = 0; segs.push(...segs2);

// ---- restarts inside one breath. Each short piece is transcribed on its own; when its
// words start again in the piece right after it, the first attempt is dropped and the last one kept.
const WHISPER = (await import('./lib/tools.mjs')).WHISPER;
const MODEL = path.join(root, 'models', 'ggml-large-v3-turbo.bin');
function heard(take, a, b) {
  const tmpw = path.join(dir, `.piece-${process.pid}.wav`);
  run('ffmpeg', ['-hide_banner', '-v', 'error', '-y', '-ss', a.toFixed(3), '-to', b.toFixed(3), '-i', path.join(root, cfg.takes[take].file), '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', tmpw]);
  const r = spawnSync(WHISPER, ['-m', MODEL, '-f', tmpw, '-l', 'en', '-nt', '-np', '-t', '6'], {encoding: 'utf8'});
  fs.rmSync(tmpw, {force: true});
  return (r.stdout || '').split(/\s+/).map(tok).filter(Boolean);
}
function heardWords(take, a, b) { // word timings inside one short piece (absolute take seconds)
  const tmpw = path.join(dir, `.piece-${process.pid}.wav`), base = path.join(dir, `.piece-${process.pid}`);
  run('ffmpeg', ['-hide_banner', '-v', 'error', '-y', '-ss', a.toFixed(3), '-to', b.toFixed(3), '-i', path.join(root, cfg.takes[take].file), '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', tmpw]);
  spawnSync(WHISPER, ['-m', MODEL, '-f', tmpw, '-l', 'en', '-ml', '1', '-sow', '-oj', '-of', base, '-t', '6'], {encoding: 'utf8'});
  const out = [];
  try {
    for (const seg of JSON.parse(fs.readFileSync(base + '.json', 'utf8')).transcription ?? []) {
      const raw = String(seg.text ?? ''), text = raw.trim();
      if (!text || /^\[.*\]$/.test(text)) continue;
      const st = a + seg.offsets.from / 1000, en = Math.min(b, a + seg.offsets.to / 1000);
      if (out.length && !/^\s/.test(raw)) { out.at(-1).text += text; out.at(-1).end = en; } else out.push({text, start: st, end: en, take, idx: -1, t: tok(text)});
    }
  } catch { /* nothing heard */ }
  fs.rmSync(tmpw, {force: true}); fs.rmSync(base + '.json', {force: true});
  return out;
}
const lcsLen = (x, y) => { const D = Array.from({length: x.length + 1}, () => new Array(y.length + 1).fill(0)); for (let i = 1; i <= x.length; i++) for (let j = 1; j <= y.length; j++) D[i][j] = x[i - 1] === y[j - 1] ? D[i - 1][j - 1] + 1 : Math.max(D[i - 1][j], D[i][j - 1]); return D[x.length][y.length]; };
const restarts = [];
if (WHISPER && fs.existsSync(MODEL) && cfg.checkRestarts !== false) {
  for (let i = 0; i + 1 < segs.length; i++) {
    const p = segs[i], q = segs[i + 1];
    if (p.take !== q.take || p.b - p.a > 2.5 || q.a - p.b > 1.5) continue;
    const wp = heard(p.take, p.a, p.b);
    if (wp.length < 2) continue;
    const wq = heard(q.take, q.a, Math.min(q.b, q.a + 3.5)).slice(0, wp.length + 3);
    if (lcsLen(wp, wq) / wp.length >= 0.6) {
      restarts.push(`${wp.join(' ')} (restarted: ${wq.slice(0, wp.length + 2).join(' ')})`);
      p.drop = true;
      // The long transcript filed some of the kept line's words under the dropped attempt: read the kept piece again.
      const fresh = heardWords(q.take, q.a, q.b);
      if (fresh.length) {
        // words the long transcript put past the end of the kept piece belong to the piece after it
        const later = q.words.filter((w) => (w.start + w.end) / 2 > q.b);
        const r = segs[i + 2];
        if (later.length && r && r.take === q.take) r.words = [...later, ...r.words.filter((w) => !later.includes(w))].sort((x, y) => x.start - y.start);
        q.words = fresh;
      }
    }
  }
}
const keptSegs = segs.filter((x) => !x.drop);
segs.length = 0; segs.push(...keptSegs);
// The story keeps a natural breath between sentences (about a quarter of a second), and a short beat before the
// first line that names the product (cfg.productWords). Inside sentences the pauses stay tight.
{
  const PW = (cfg.productWords ?? []).map(tok);
  const firstP = PW.length ? segs.findIndex((x) => x.words.some((w) => PW.includes(tok(w.text)))) : -1;
  const STORY = cfg.storyBreath ?? 0.25, BEAT = cfg.revealBeat ?? 0.45;
  for (let i = 0; i + 1 < (firstP < 0 ? segs.length : firstP + 1); i++) {
    const p = segs[i], q = segs[i + 1];
    if (!/[.?!]$/.test(p.words.at(-1)?.text ?? '')) continue;
    // a short beat right before the reveal (the line that names the product), a breath elsewhere in the story
    const want = i + 1 === firstP ? BEAT : STORY;
    const room = p.take === q.take ? q.a - p.b : want + 0.05; // silence left in the take after this piece
    if (room > 0.05) p.b += Math.min(want, room - 0.03);
  }
}
// Breathing room after the last word: the last piece
// runs on 0.5 s with its own picture and room sound, so the video doesn't stop dead on the last syllable.
{ const last = segs.at(-1); if (last) { const E = envs[last.take]; const maxB = E ? E.db.length * E.hop - 0.05 : last.b + 0.5; last.b = Math.max(last.b, Math.min(maxB, last.b + (cfg.endHold ?? 0.5))); } }

// ---- picture: Remotion plays each kept piece straight from the take (no re-encode). Piece edges sit on
// the 30 fps frame grid so sound and picture never drift. HDR takes (iPhone default) are tone-mapped once.
const FPS = 30, snap = (x) => Math.round(x * FPS) / FPS;
segs.forEach((s) => { s.a = snap(s.a); s.b = Math.max(s.a + 1 / FPS, snap(s.b)); });
const probe = (f) => JSON.parse(run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,color_transfer', '-of', 'json', f]).stdout || '{}').streams?.[0] ?? {};
const takeFiles = cfg.takes.map((tk, ti) => {
  const src = path.join(root, tk.file);
  const pr = probe(src);
  if (!/arib-std-b67|smpte2084/.test(pr.color_transfer ?? '')) return {file: path.relative(root, src).replaceAll('\\', '/'), hdr: false, width: pr.width, height: pr.height};
  const sdr = path.join(dir, `take${ti + 1}-sdr.mp4`);
  if (!fs.existsSync(sdr)) {
    const r = run('ffmpeg', ['-hide_banner', '-v', 'error', '-y', '-i', src, '-vf', 'zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-c:a', 'aac', '-b:a', '192k', sdr]);
    if (r.status !== 0) { console.error(r.stderr.slice(-800)); process.exit(1); }
  }
  return {file: path.relative(root, sdr).replaceAll('\\', '/'), hdr: true, width: pr.width, height: pr.height};
});

// ---- sound: the kept pieces joined, each with a 12 ms fade at both ends so no cut clicks ----
const FADE = 0.012;
const voiceIn = cfg.takes.map((tk) => ['-i', path.join(root, tk.file)]).flat();
const fc = segs.map((s, i) => { const d = (s.b - s.a).toFixed(4); return `[${s.take}:a]atrim=start=${s.a.toFixed(4)}:end=${s.b.toFixed(4)},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=mono,volume='if(lt(t,${FADE}),t/${FADE},if(gt(t,${d}-${FADE}),max(0,(${d}-t)/${FADE}),1))':eval=frame[a${i}];`; }).join('')
  + segs.map((_, i) => `[a${i}]`).join('') + `concat=n=${segs.length}:v=0:a=1[a]`;
const r = run('ffmpeg', ['-hide_banner', '-v', 'error', '-y', ...voiceIn, '-filter_complex', fc, '-map', '[a]', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '192k', path.join(dir, 'voice.mp3')]);
if (r.status !== 0) { console.error(r.stderr.slice(-1500)); process.exit(1); }
const lv = spawnSync(process.execPath, [path.join(root, 'scripts', 'broll-level.mjs'), folder, ...(editsArg > 0 ? ['--edits', process.argv[editsArg + 1]] : [])], {encoding: 'utf8'});

// ---- words, cuts and pieces on the new timeline ----
let t0 = 0;
const words = [], cuts = [], pieces = [];
segs.forEach((s, i) => {
  if (i > 0) cuts.push(+t0.toFixed(4));
  pieces.push({take: s.take, file: takeFiles[s.take].file, a: +s.a.toFixed(4), b: +s.b.toFixed(4), at: +t0.toFixed(4), major: s.major !== false});
  const len = s.b - s.a, clamp = (x) => Math.max(0, Math.min(len, x));
  for (const w of s.words) { const st = clamp(w.start - s.a), en = Math.max(st + 0.04, clamp(w.end - s.a)); words.push({text: w.text, start: +(t0 + st).toFixed(3), end: +(t0 + Math.min(len, en)).toFixed(3)}); }
  t0 += s.b - s.a;
});
const dur = +t0.toFixed(3);
fs.writeFileSync(path.join(dir, 'words.json'), JSON.stringify({source: 'th-cut', audio_duration_secs: dur, words}, null, 1));
fs.writeFileSync(path.join(dir, 'cuts.json'), JSON.stringify(cuts));
fs.writeFileSync(path.join(dir, 'pieces.json'), JSON.stringify({takes: takeFiles, pieces}, null, 1));
const hdr = takeFiles.some((x) => x.hdr);
const firstProduct = words.find((w) => (cfg.productWords ?? []).map(tok).includes(tok(w.text)));
const report = {
  seconds: dur, segments: segs.length, cuts: cuts.length, hdr, restartsDropped: restarts,
  wordsHeard: T.length, wordsKept: words.length, droppedWords: T.filter((w) => !kept.some((k) => k.idx === w.idx)).map((w) => w.text).join(' ').slice(0, 300),
  sentencesMissing: sentences.filter((_, i) => !picks[i]).map((s) => s.text),
  attemptsDropped: sentences.map((s, i) => {
    // distinct attempts: good matches (0.75+) that don't overlap each other
    const good = cands[i].filter((c) => c.ratio >= 0.75).sort((x, y) => y.ratio - x.ratio), took = [];
    for (const c of good) if (!took.some((d) => c.a <= d.b && d.a <= c.b)) took.push(c);
    return {s: s.text.slice(0, 50), attempts: took.length};
  }).filter((x) => x.attempts > 1).map((x) => `${x.s}... (${x.attempts} attempts, kept the last good one)`),
  firstProductWord: firstProduct ? `${firstProduct.text} at ${firstProduct.start}s` : 'none',
  level: (lv.stdout || '').trim(),
};
fs.writeFileSync(path.join(dir, 'cut-report.json'), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1));
