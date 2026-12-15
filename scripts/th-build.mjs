#!/usr/bin/env node
// Build a talking-head / POV video for the BrollEdit composition from the cut A-roll (th-cut.mjs)
// and a short plan of what goes on screen when.
//
//   node scripts/th-build.mjs <edit-folder> --edits edits/<brand> [--index footage/<brand>/.index/index.json]
//
// Input: edits/<brand>/<folder>/th-plan.json (plus pieces.json, words.json, cuts.json and the voice from the cut)
//   { "brand": "acme", "productFreeUntil": 0, "bannedWords": [...], "mustSay": [{"name", "any": [...]}],
//     "beds": [{"file", "at", "until", "volume"}], "unique": false,
//     "punch": [1, 1.1],            zoom levels alternated at every jump cut (hides the cut); [1, 1] for none
//     "focus": [50, 40],            which part of the A-roll stays in frame when punched in
//     "captions": true, "captionY": 0.7, "captionYAt": [{"at": 0, "until": 5, "y": 0.6}],
//     "captionReplace": {"Acmee": "Acme"}, "captionKeep": ["Acme Pro Max"],
//     "look": { grade, grain, vignette, captionStyle, rec: {"until": "<word>"},
//               "headline": {"text", "word" | "at", "dur", "y", "style"},
//               "stamps": [{"text", "word" | "at", "dur", "x", "y", "color"}],
//               "titles": [{"text", "word" | "at", "dur", "x", "y", "rotate"}] },
//     "inserts": [ {"type": "phone" | "full" | "cutaway",
//                   "clip": "<catalog id or path>", "in": 6.1,
//                   "word": "map", "nth": 1, "lead": 0.15  |  "at": 21.4,
//                   "dur": 3.0  |  "to": "<word>", "toNth": 1,
//                   "mask": [{x, y, w, h, from, to}], "focus": [50, 50], "product": true,
//                   "frame": "tilt" | "flat" | "pip" | "duo" | "stage" | "pair", "frameColor": "#c1,#c2", "frameLabel": "LIVE MAP",
//                   "device": "iphone" | "android", "pair": {"clip": "<Android recording>", "in": 2, "speed": 1, "mask": [...]},
//                   "grade": "film"} ] }
//   Look kit: look.font, look.titles[].style (+ color, accent, font, sub,
//   label), look.accents [{"type", "word" | "at", "dur", "x", "y", "r", "dir", "text", "sub", "color"}],
//   look.progress {"marks": [{"text", "word" | "at"}], "color"}, look.captionStyle wordbox | minimal | fill,
//   look.captionColor. An Android body or the pair frame only takes a recording made on an Android phone.
//   phone: the clip (an app screen recording) in a phone frame over the A-roll, which keeps playing
//   full: the clip full screen (product close-ups, app recordings); cutaway: B-roll full screen.
//
// Rules enforced:
//   - bannedWords (from brands/<brand>/brief.md) never said or shown; mustSay points said (or shown in a features chip)
//   - with productFreeUntil, nothing naming or showing the product before that time
//   - captions inside the 4:5 area; no insert under 0.9 s; clips no slower than 0.8x
//   - with "unique": true, footage (not screen recordings) never used in another edit of the brand
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {checkKit, isAndroid, WORD_TIMED, SENTENCE_STYLES} from './kit-names.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(root, 'node_modules/@remotion/compositor-' + process.platform + '-' + process.arch + ({win32: '-msvc', linux: '-gnu'}[process.platform] ?? '') + '');
const env = {...process.env, DYLD_LIBRARY_PATH: BIN};
const folder = process.argv[2];
if (!folder) { console.error('usage: th-build.mjs <edit-folder> [--edits <dir>]'); process.exit(1); }
// --edits <dir>: the folder holding the edit folders (usually edits/<brand>).
// The public links stay keyed by the folder name (public/broll-edits/<folder>), as th-render expects.
const editsArg = process.argv.indexOf('--edits');
const editsDir = editsArg > 0 ? path.resolve(root, process.argv[editsArg + 1]) : path.join(root, 'edits');
const dir = path.join(editsDir, folder);
const plan = JSON.parse(fs.readFileSync(path.join(dir, 'th-plan.json'), 'utf8'));
const wordsFile = JSON.parse(fs.readFileSync(path.join(dir, 'words.json'), 'utf8'));
const cuts = fs.existsSync(path.join(dir, 'cuts.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'cuts.json'), 'utf8')) : [];
const {takes, pieces} = JSON.parse(fs.readFileSync(path.join(dir, 'pieces.json'), 'utf8'));
const fps = 30, W = 1080, H = 1920;
const F = (s) => Math.round(s * fps);
const errors = [], warnings = [];
const norm = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
const words = wordsFile.words.filter((w) => norm(w.text));
const voiceEnd = wordsFile.audio_duration_secs ?? words.at(-1).end;
const durationInFrames = F(voiceEnd + (plan.tail ?? 0.15)); // th-cut already holds the last shot 0.5 s with its own sound
const PF = plan.productFreeUntil ?? 0;
const productRx = (plan.product?.words ?? []).length ? new RegExp(`\\b(${plan.product.words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'i') : null;
const namesProduct = (txt) => !!(productRx && productRx.test(txt ?? ''));

// ---- words: brand rules (from brands/<brand>/brief.md) ----
const banned = (plan.bannedWords ?? []).map((b) => b.startsWith('/') && b.lastIndexOf('/') > 0 ? new RegExp(b.slice(1, b.lastIndexOf('/')), b.slice(b.lastIndexOf('/') + 1) || 'i') : new RegExp(`\\b${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'));
const bannedIn = (txt) => banned.find((rx) => rx.test(txt ?? ''));
{ const said = words.map((w) => w.text).join(' '); for (const rx of banned) if (rx.test(said)) errors.push(`the voice says something banned by the brief (${rx}): "${said.match(rx)[0]}"`); }
for (const w of words) if (w.start < PF && namesProduct(w.text)) errors.push(`"${w.text}" is said at ${w.start}s: no product before ${PF}s (plan.productFreeUntil)`);
// mustSay: [{"name": "sets up in a minute", "any": ["minute", "seconds"]}]: each point must be said after productFreeUntil.
// A point the speaker doesn't say may be written on screen instead (a look.features chip): a warning, not an error.
const after = ' ' + words.filter((w) => w.start >= PF).map((w) => norm(w.text)).join(' ') + ' ';
const chipText = ' ' + (plan.look?.features ?? []).map((f) => f.text.toLowerCase().replace(/[^a-z0-9]+/g, ' ')).join(' ') + ' ';
const onlyWritten = [];
for (const m of plan.mustSay ?? []) {
  const hit = (txt) => (m.any ?? [m.name]).some((x) => txt.includes(' ' + x.toLowerCase().split(/\s+/).map(norm).join(' ') + ' '));
  if (!hit(after)) { if (hit(chipText)) onlyWritten.push(m.name); else errors.push(`must say: "${m.name}" is never said${PF ? ` after ${PF}s` : ''} (or written in a look.features chip)`); }
}
if (onlyWritten.length) warnings.push(`points written on screen but not said: ${onlyWritten.join(', ')}`);

// ---- find a word's time ----
function wordTime(word, nth = 1, from = 0) {
  const toks = String(word).split(/\s+/).map(norm);
  let seen = 0;
  for (let i = 0; i + toks.length <= words.length; i++) {
    if (words[i].start < from) continue;
    if (toks.every((t, k) => norm(words[i + k].text) === t) && ++seen === nth) return words[i].start;
  }
  return null;
}
const when = (o, what, from = 0) => {
  if (o.at !== undefined) return o.at;
  const t = wordTime(o.word, o.nth ?? 1, from);
  if (t === null) errors.push(`${what}: word "${o.word}" not found${from ? ` after ${from}s` : ''}`);
  return t ?? 0;
};

// ---- clips ----
// --index <file>: the footage index (default footage/.index/index.json); its catalog.json sits in the folder above .index.
const indexArg = process.argv.indexOf('--index');
const indexPath = indexArg > 0 ? path.resolve(root, process.argv[indexArg + 1]) : path.join(root, 'footage', '.index', 'index.json');
const index = fs.existsSync(indexPath) ? JSON.parse(fs.readFileSync(indexPath, 'utf8')) : {clips: []};
const byId = new Map(index.clips.map((c) => [c.id, c]));
const catFile = path.join(path.dirname(path.dirname(indexPath)), 'catalog.json');
const catalog = fs.existsSync(catFile) ? JSON.parse(fs.readFileSync(catFile, 'utf8')) : {};
function clip(ref) {
  const c = byId.get(ref);
  if (c) return {id: c.id, file: c.file, width: c.width, height: c.height, duration: c.duration, product: !!catalog[c.id]?.product, app: /screenrecording|screen-recording|\bapp\b/.test(c.id) || /screen recording/.test((catalog[c.id]?.tags ?? []).join(' ')), android: isAndroid(c.id, catalog[c.id])};
  const file = path.isAbsolute(ref) ? ref : path.join(root, ref);
  if (!fs.existsSync(file)) { errors.push(`clip "${ref}" not found`); return null; }
  const p = JSON.parse(spawnSync(path.join(BIN, 'ffprobe' + (process.platform === 'win32' ? '.exe' : '')), ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:stream_side_data=rotation:format=duration', '-of', 'json', file], {env, encoding: 'utf8'}).stdout);
  const st = p.streams?.[0] ?? {};
  // Phones often store portrait video as landscape plus a 90-degree rotation flag: use the size as shown.
  const rot = Math.abs(+((st.side_data_list ?? []).find((x) => x.rotation !== undefined)?.rotation ?? 0)) % 180 === 90;
  return {id: path.basename(file).replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9_-]+/g, '-'), file: path.relative(root, file).replaceAll('\\', '/'), width: rot ? st.height : st.width, height: rot ? st.width : st.height, duration: +p.format?.duration || 0,
    product: false, app: /screen|app/i.test(path.basename(file)), android: /android/i.test(ref)};
}
const pubDir = path.join(root, 'public', 'broll-edits', folder);
const pubSrc = (c) => `broll-edits/${folder}/clips/${c.id}${path.extname(c.file).toLowerCase()}`;
const takeSrc = (ti) => `broll-edits/${folder}/takes/take${ti + 1}${path.extname(takes[ti].file).toLowerCase()}`;
// The take and source frame showing timeline frame f (the piece that holds it; frames after the last piece run on in it).
const pieceAt = (f) => { let k = pieces.findIndex((p, i) => f >= F(p.at) && (i === pieces.length - 1 || f < F(pieces[i + 1].at))); if (k < 0) k = 0; return k; };
const srcFrame = (k, f) => F(pieces[k].a) + (f - F(pieces[k].at));
const focus = plan.focus ?? [50, 40];

// ---- inserts ----
const ins = [];
for (const [k, o] of (plan.inserts ?? []).entries()) {
  const c = clip(o.clip);
  if (!c) continue;
  if (c.width > c.height) errors.push(`insert ${k + 1}: ${c.id} is horizontal (house rule: never)`);
  const product = o.product ?? (c.product || c.app || o.type === 'phone');
  const lead = o.lead ?? 0.15;
  const t = Math.max(0, when(o, `insert ${k + 1}`, product ? PF : 0) - (o.at !== undefined ? 0 : lead));
  let end;
  if (o.to) { const te = wordTime(o.to, o.toNth ?? 1, t + 0.2); if (te === null) errors.push(`insert ${k + 1}: "to" word "${o.to}" not found`); end = (te ?? t + 3) - 0.1; } else end = t + (o.dur ?? 3);
  const from = F(t), dur = F(end) - from;
  if (dur < F(0.9)) errors.push(`insert ${k + 1} (${c.id}) lasts only ${(dur / fps).toFixed(2)}s; give it at least 0.9 s`);
  if (product && t < PF) errors.push(`insert ${k + 1} (${c.id}) shows the product at ${t.toFixed(2)}s, before ${PF}s`);
  const inSec = o.in ?? 0;
  const avail = c.duration - inSec;
  // "speed": play faster than real time (a pairing flow under the stopwatch); otherwise never faster than 1x.
  const rate = o.speed ? +o.speed : +Math.min(1, avail / (dur / fps)).toFixed(3);
  if (o.speed && avail < (dur / fps) * o.speed - 0.05) errors.push(`insert ${k + 1} (${c.id}) at ${o.speed}x needs ${((dur / fps) * o.speed).toFixed(1)}s of clip from ${inSec}s; it has ${avail.toFixed(1)}s`);
  if (rate < 0.8) errors.push(`insert ${k + 1} (${c.id}) would play at ${rate}x: not enough material from ${inSec}s`);
  ins.push({k, o, c, from, dur, inSec, rate, product});
}
ins.sort((a, b) => a.from - b.from);
// A sliver of the take between two inserts reads as a flash: an insert
// that ends less than 0.6 s before the next one runs on until it starts.
//: any sliver of the take under 1 s between two inserts is filled by the first.
ins.forEach((x, i) => { const n = ins[i + 1]; if (n && n.from > x.from + x.dur && n.from - (x.from + x.dur) < F(1.0)) x.dur = n.from - x.from; });
// An insert that ends just before a cut in the take runs on to that cut, so no sliver of the take shows (202: 4 frames).
const cutsAt = pieces.slice(1).map((p) => F(p.at));
ins.forEach((x, i) => { const end = x.from + x.dur, n = ins[i + 1]; const c = cutsAt.find((t) => t > end && t - end < F(1.0)); if (c !== undefined && (!n || c <= n.from)) x.dur = c - x.from; });
// A small overlap (a tighter cut moved two words closer) shortens the first insert instead of stopping the build.
ins.forEach((x, i) => { const n = ins[i + 1]; if (n && n.from < x.from + x.dur && x.from + x.dur - n.from < F(1.0) && n.from - x.from >= F(0.9)) x.dur = n.from - x.from; });
ins.forEach((x, i) => { const n = ins[i + 1]; if (n && n.from < x.from + x.dur) errors.push(`inserts ${x.k + 1} and ${n.k + 1} overlap (${(n.from / fps).toFixed(2)}s)`); });

// ---- shots: A-roll pieces between inserts; every jump cut alternates the punch-in ----
const punch = plan.punch ?? [1, 1.1];
const shots = [];
const splitClips = [];
const zoomOf = (k) => { // a piece under half a second keeps the zoom of the one before, so the frame never flickers
  let level = 0;
  for (let i = 1; i <= k; i++) if (pieces[i].major !== false && F(pieces[i].b - pieces[i].a) >= F(0.5)) level++;
  return punch[level % punch.length];
};
// look.before {grade: mono|sepia, word|at}: the story half in black-and-white (or sepia), colour from that word.
// The take is split into two shots there, so the colour comes in on the word even inside one continuous piece.
const beforeUntil = plan.look?.before ? F(Math.max(0, when(plan.look.before, 'look.before') - (plan.look.before.lead ?? 0))) : null;
const aroll = (a, b) => {
  let f = a;
  while (f < b) {
    const k = pieceAt(f);
    let end = k + 1 < pieces.length ? Math.min(b, F(pieces[k + 1].at)) : b;
    if (beforeUntil !== null && f < beforeUntil && end > beforeUntil) end = beforeUntil;
    const z = zoomOf(k);
    // takeMask: blur boxes on the take itself (a readable licence plate behind the speaker), in % of the take's frame,
    // from/to and track times in the take's own seconds (for the user's own cuts that is the video's time).
    const tm = plan.takeMask ? {mask: plan.takeMask, size: [takes[pieces[k].take].width, takes[pieces[k].take].height]} : {};
    shots.push({aroll: true, src: takeSrc(pieces[k].take), from: f, dur: end - f, trimBefore: srcFrame(k, f), rate: 1, zoom: [z, z], focus, ...tm});
    f = end;
  }
};
let t = 0;
for (const x of ins) {
  if (x.from > t) aroll(t, x.from);
  const base = {src: pubSrc(x.c), from: x.from, dur: x.dur, trimBefore: F(x.inSec), rate: x.rate, clip: x.c.id, ...(x.product ? {product: plan.product?.name ?? 'product'} : {}),
    ...(x.o.mask ? {mask: x.o.mask, size: [x.c.width, x.c.height]} : {}),
    // look kit: how the recording is framed, the phone body, a grade for this shot only
    ...(x.o.frame ? {frame: x.o.frame} : {}), ...(x.o.frameColor ? {frameColor: x.o.frameColor} : {}), ...(x.o.frameLabel ? {frameLabel: x.o.frameLabel} : {}),
    ...(x.o.device ? {device: x.o.device} : {}), ...(x.o.grade ? {grade: x.o.grade} : {}), ...(x.o.enter ? {enter: x.o.enter} : {})};
  if (x.o.device === 'android' && !x.c.android) errors.push(`insert ${x.k + 1}: an Android phone body around ${x.c.id}, which isn't an Android recording (tag it "android" in the catalog, or use the iPhone body)`);
  if (x.o.frameLabel && namesProduct(x.o.frameLabel) && x.from < F(PF)) errors.push(`insert ${x.k + 1}: frame label "${x.o.frameLabel}" names the product before ${PF}s`);
  if (x.o.frameLabel && bannedIn(x.o.frameLabel)) errors.push(`insert ${x.k + 1}: frame label "${x.o.frameLabel}" is banned by the brief`);
  if (x.o.frame === 'pair') {
    const pc = x.o.pair ? clip(x.o.pair.clip) : null;
    if (!pc) errors.push(`insert ${x.k + 1}: the pair frame needs "pair": {"clip": <an Android recording>}`);
    else if (!pc.android) errors.push(`insert ${x.k + 1}: the pair frame's second phone is Android: ${pc.id} isn't an Android recording`);
    else { splitClips.push(pc); base.pair = {src: pubSrc(pc), trimBefore: F(x.o.pair.in ?? 0), rate: x.o.pair.speed ?? 1, ...(x.o.pair.mask ? {mask: x.o.pair.mask, size: [pc.width, pc.height]} : {})}; }
  }
  if (x.o.type === 'phone') { const k = pieceAt(x.from); shots.push({...base, phone: {src: takeSrc(pieces[k].take), trimBefore: srcFrame(k, x.from), rate: 1, focus}}); }
  else if (x.o.type === 'split') { // this clip on top, "bottom" (another clip, or "take" for the speaker) below
    const bt = x.o.bottom ?? {clip: 'take'};
    const top = x.o.focus ? {focus: x.o.focus} : {}; // which part of the top clip fills the top half, [x%, y%]
    if (bt.clip === 'take') { const k = pieceAt(x.from); shots.push({...base, ...top, split: {src: takeSrc(pieces[k].take), trimBefore: srcFrame(k, x.from), rate: 1, focus: bt.focus ?? focus}}); }
    else { const bc = clip(bt.clip); if (bc) { splitClips.push(bc); shots.push({...base, ...top, split: {src: pubSrc(bc), trimBefore: F(bt.in ?? 0), rate: bt.speed ?? 1, ...(bt.focus ? {focus: bt.focus} : {})}}); } }
  }
  else shots.push({...base, ...(x.o.focus ? {focus: x.o.focus} : {}), ...(x.o.zoom ? {zoom: x.o.zoom} : {})});
  t = x.from + x.dur;
}
if (t < durationInFrames) aroll(t, durationInFrames);

// ---- uniqueness (plan.unique: true): footage (not screen recordings) may not appear in another edit of the brand ----
if (plan.unique === true) for (const x of ins) {
  if (x.c.app) continue;
  const a = x.inSec, b = x.inSec + x.dur / fps * x.rate;
  for (const d of fs.readdirSync(editsDir)) {
    const f = path.join(editsDir, d, 'edit.json');
    if (d === folder || !fs.existsSync(f)) continue;
    for (const s of JSON.parse(fs.readFileSync(f, 'utf8')).shots ?? []) {
      for (const L of [s, s.phone, s.split].filter(Boolean)) {
        if (!L.src || path.basename(L.src).replace(/\.[^.]+$/, '') !== x.c.id) continue;
        const la = L.trimBefore / fps, lb = la + (L === s ? s.dur : s.dur) / fps * (L.rate ?? 1);
        if (la < b + 1 && a < lb + 1) errors.push(`${x.c.id} ${a.toFixed(1)}-${b.toFixed(1)}s is already in ${d} (${la.toFixed(1)}-${lb.toFixed(1)}s): every video needs its own footage`);
      }
    }
  }
}

// ---- captions ----
const captions = [];
const style = plan.look?.captionStyle ?? 'pop';
if (plan.captions !== false) {
  const fix = (s) => Object.entries(plan.captionReplace ?? {}).reduce((x, [a, b]) => x.replace(new RegExp(`\\b${a}\\b`, 'gi'), b), s);
  const list = words.map((w) => ({...w, text: fix(w.text)}));
  const keep = (plan.captionKeep ?? []).map((p) => p.split(/\s+/).map(norm));
  const keepAt = new Array(list.length).fill(-1);
  keep.forEach((toks) => { for (let i = 0; i + toks.length <= list.length; i++) if (toks.every((tk, k) => norm(list[i + k].text) === tk)) for (let k = 0; k < toks.length; k++) keepAt[i + k] = i; });
  const sentenceMode = SENTENCE_STYLES.includes(style);
  const MAXC = plan.captionMax ?? 46, len = (ws) => ws.map((x) => x.text).join(' ').length;
  const split = (ws) => {
    if (len(ws) <= MAXC || ws.length < 2) return [ws];
    let best = 1, bs = Infinity;
    for (let k = 1; k < ws.length; k++) {
      if (keepAt[list.indexOf(ws[k])] >= 0 && keepAt[list.indexOf(ws[k])] === keepAt[list.indexOf(ws[k - 1])]) continue;
      const sc = Math.abs(len(ws.slice(0, k)) - len(ws) / 2) - (/[,;:]$/.test(ws[k - 1].text) ? len(ws) * 0.22 : 0);
      if (sc < bs) { bs = sc; best = k; }
    }
    return [...split(ws.slice(0, best)), ...split(ws.slice(best))];
  };
  const push = (ws) => captions.push({text: sentenceMode ? ws.map((x) => x.text).join(' ') : ws.map((x) => x.text).join(' ').replace(/[.,;:!?]+$/g, ''), from: F(ws[0].start), to: F(ws.at(-1).end),
    ...(WORD_TIMED.includes(style) ? {words: ws.map((x) => F(x.start) - F(ws[0].start))} : {})});
  let cur = [];
  list.forEach((w, i) => {
    cur.push(w);
    if (keepAt[i] >= 0 && keepAt[i + 1] === keepAt[i]) return;
    if (sentenceMode) { if (/[.!?]$/.test(w.text) || i === list.length - 1) { split(cur).forEach(push); cur = []; } return; }
    const max = style === 'bold' ? 1 : 3;
    if (/[.,;:!?]$/.test(w.text) || cur.length >= max || len(cur) >= 14 || i === list.length - 1) { push(cur); cur = []; }
  });
  if (cur.length) push(cur);
  // Each caption stays until the next one starts (or 0.6 s after its last word).
  captions.forEach((c, i) => { const n = captions[i + 1]; c.to = n ? Math.min(n.from, Math.max(c.to + F(0.25), c.from + F(0.5))) : Math.min(durationInFrames, c.to + F(0.6)); });
}
const captionY = plan.captionY ?? (SENTENCE_STYLES.includes(style) ? 0.78 : 0.7);
const safeTop = (H - W * 5 / 4) / 2, safeBottom = H - safeTop;
if (captionY * H - 90 < safeTop || captionY * H + 90 > safeBottom) errors.push(`captionY ${captionY} puts captions outside the 4:5 area`);
// plan.captionYAt [{"at", "until", "y"}]: captions that start in that stretch sit at y instead, where the thing to look at
// moves around the frame
for (const z of plan.captionYAt ?? []) {
  if (z.y * H - 90 < safeTop || z.y * H + 90 > safeBottom) errors.push(`captionYAt ${z.y} puts captions outside the 4:5 area`);
  for (const c of captions) if (c.from >= F(z.at) && c.from < F(z.until)) c.y = z.y;
}

// ---- look: words to frames ----
let look = plan.look ? JSON.parse(JSON.stringify(plan.look)) : undefined;
if (look) {
  const at = (o, what) => F(when(o, what));
  const PRODUCT = {test: (txt) => namesProduct(txt)};
  if (look.headline) { const h = look.headline; h.from = at(h, 'headline'); h.y ??= 0.3; h.dur = F(h.dur ?? 2.5); delete h.word; delete h.at; if (PRODUCT.test(h.text) && h.from < F(PF)) errors.push('headline names the product before productFreeUntil'); }
  for (const key of ['stamps', 'titles', 'features', 'accents']) for (const s of look[key] ?? []) { s.from = F(Math.max(0, when(s, key) - (s.word ? (s.lead ?? 0) : 0))); delete s.lead; if (key === 'stamps') { s.x ??= 0.08; s.y ??= 0.22; } else if (key === 'titles') { s.x ??= 0.5; s.y ??= 0.33; } else if (key === 'features') { s.y ??= 0.24; } s.dur = F(s.dur ?? 2); delete s.word; delete s.at; delete s.nth;
    const txt = [s.text, s.sub, s.label].filter(Boolean).join(' '); if (PRODUCT.test(txt) && s.from < F(PF)) errors.push(`${key} "${txt}" names the product before ${PF}s`); }
  // progress: a story progress bar; its chapter marks by word or time, kept relative to the bar's start
  if (look.progress) { const pr = look.progress, from = pr.word || pr.at !== undefined ? F(when(pr, 'progress')) : 0, dur = pr.dur ? F(pr.dur) : durationInFrames - from;
    look.progress = {from, dur, ...(pr.color ? {color: pr.color} : {}), ...(pr.size ? {size: pr.size} : {}), marks: (pr.marks ?? []).map((m, i) => { const a = F(when(m, `progress mark ${i + 1}`)); if (PRODUCT.test(m.text) && a < F(PF)) errors.push(`progress mark "${m.text}" names the product before ${PF}s`); return {text: m.text, from: Math.max(0, a - from)}; })}; }
  // timer: {"word": "pull", "to": "connected", "seconds": 41} (the real time read off the stopwatch on camera)
  if (look.timer) { const tm = look.timer; const a = when(tm, 'timer') - (tm.word ? (tm.lead ?? 0) : 0); const b = tm.to ? (wordTime(tm.to, tm.toNth ?? 1, a + 0.2) ?? a + 4) : a + (tm.dur ?? 4);
    if (!(tm.seconds > 0)) errors.push('timer needs "seconds": the real setup time from the stopwatch');
    if (tm.seconds >= 60) warnings.push(`the timed setup took ${tm.seconds}s: don't say "under a minute" in this video`);
    look.timer = {from: F(a), dur: Math.max(F(1), F(b) - F(a)), seconds: tm.seconds, ...(tm.hold ? {hold: F(tm.hold)} : {}), ...(tm.x ? {x: tm.x} : {}), ...(tm.y ? {y: tm.y} : {}), ...(tm.style ? {style: tm.style} : {}), ...(tm.steps ? {steps: tm.steps} : {})}; }
  // End cue over the CTA line: from the start of the last
  // sentence (or a given word) to the end of the video.
  if (look.cta) {
    const c = look.cta;
    let a = c.word || c.at !== undefined ? when(c, 'cta') : null;
    if (a === null) { const k = words.slice(0, -1).map((w) => /[.?!]$/.test(w.text)).lastIndexOf(true); a = words[k + 1]?.start ?? Math.max(0, voiceEnd - 4); }
    if (bannedIn(c.text)) errors.push(`end cue "${c.text}": banned by the brief (${bannedIn(c.text)})`);
    look.cta = {from: F(Math.max(0, a - 0.1)), dur: durationInFrames - F(Math.max(0, a - 0.1)), variant: c.variant ?? 'pill', text: c.text, ...(c.color ? {color: c.color} : {}), ...(c.y ? {y: c.y} : {}), ...(c.capY ? {capY: c.capY} : {})};
  }
  // Motion kit: punch zooms by word or time, as in broll-build
  if (look.punch) look.punch = look.punch.map((pu, i) => ({from: at(pu, `punch ${i + 1}`), ...(pu.dur ? {dur: F(pu.dur)} : {}), ...(pu.amount ? {amount: pu.amount} : {})}));
  if (look.rec?.until && typeof look.rec.until === 'string') look.rec = {until: F(when({word: look.rec.until}, 'rec'))};
  // disclaimer: fine print from a word or time to the end, as in broll-build
  if (look.disclaimer) { const dl = look.disclaimer, a = at(dl, 'disclaimer'); look.disclaimer = {text: dl.text, from: a, dur: durationInFrames - a, ...(dl.y ? {y: dl.y} : {})}; }
  if (look.before) look.before = {grade: look.before.grade ?? 'mono', until: beforeUntil};
}

// Every on-screen text against the brief's banned words.
for (const key of ['titles', 'stamps', 'features', 'accents']) for (const x of look?.[key] ?? []) { const txt = [x.text, x.sub, x.label, ...(x.stops ?? [])].filter(Boolean).join(' '); if (bannedIn(txt)) errors.push(`${key} "${txt}": banned by the brief (${bannedIn(txt)})`); }
if (look?.headline && bannedIn(look.headline.text)) errors.push(`headline "${look.headline.text}": banned by the brief`);
warnings.push(...checkKit(plan.look, plan.inserts ?? []));
if (errors.length) { console.error(JSON.stringify({errors, warnings}, null, 1)); process.exit(2); }

// ---- media into public/ ----
fs.rmSync(pubDir, {recursive: true, force: true});
fs.mkdirSync(path.join(pubDir, 'clips'), {recursive: true});
const link = (a, b) => { try { fs.linkSync(a, b); } catch { fs.copyFileSync(a, b); } };
fs.mkdirSync(path.join(pubDir, 'takes'), {recursive: true});
takes.forEach((tk, ti) => link(fs.realpathSync(path.join(root, tk.file)), path.join(root, 'public', takeSrc(ti))));
const voice = plan.voice ?? 'voice-19lufs.mp3';
link(path.join(dir, voice), path.join(pubDir, voice));
for (const c of [...ins.map((x) => x.c), ...splitClips]) { const dst = path.join(pubDir, 'clips', path.basename(pubSrc(c))); if (!fs.existsSync(dst)) link(fs.realpathSync(path.join(root, c.file)), dst); }

// plan.beds: music under the take, the broll-build way:
// [{"file": "music/acme/music-a01.mp3", "at": 0, "volume": 0.18, "fadeIn": 0.3, "fadeOut": 1.4}]
const ambience = [];
for (const [i, b] of (plan.beds ?? []).entries()) {
  const src = path.join(root, b.file);
  if (!fs.existsSync(src)) { console.error(`bed ${i + 1}: ${b.file} not found`); process.exit(2); }
  fs.mkdirSync(path.join(pubDir, 'ambience'), {recursive: true});
  const name = `bed${i + 1}-${path.basename(src)}`;
  link(fs.realpathSync(src), path.join(pubDir, 'ambience', name));
  const from = F(b.at ?? 0);
  // "until" (seconds) ends a bed early: a sound effect that plays only under some shots
  const to = b.until != null ? Math.min(durationInFrames, F(b.until)) : durationInFrames;
  ambience.push({src: `broll-edits/${folder}/ambience/${name}`, from, dur: to - from, volume: b.volume ?? 0.2, fadeIn: F(b.fadeIn ?? 0.3), fadeOut: F(b.fadeOut ?? 1.4)});
}
// plan.stickers: transparent pictures popped onto the video:
// [{"file": "assets/drawings/sign.png", "word" | "at", "nth", "dur": 1.2, "x": 0.5, "y": 0.4, "width": 520, "rotate": -4}]
const stickers = [];
for (const [i, st] of (plan.stickers ?? []).entries()) {
  const src = path.join(root, st.file);
  if (!fs.existsSync(src)) { console.error(`sticker ${i + 1}: ${st.file} not found`); process.exit(2); }
  fs.mkdirSync(path.join(pubDir, 'stickers'), {recursive: true});
  const dst = path.join(pubDir, 'stickers', path.basename(src));
  if (!fs.existsSync(dst)) link(fs.realpathSync(src), dst);
  stickers.push({src: `broll-edits/${folder}/stickers/${path.basename(src)}`, from: F(when(st, `sticker ${i + 1}`)), dur: F(st.dur ?? 1.5), x: st.x ?? 0.5, y: st.y ?? 0.35, width: st.width ?? 520, ...(st.rotate ? {rotate: st.rotate} : {})});
}
if (errors.length) { console.error(JSON.stringify({errors, warnings}, null, 1)); process.exit(2); }
const edit = {width: W, height: H, fps, durationInFrames, voice: `broll-edits/${folder}/${voice}`, captionY,
  shots: shots.map(({aroll: _a, ...s}) => s), captions, ...(look ? {look} : {}), ...(stickers.length ? {stickers} : {}), ...(ambience.length ? {ambience} : {})};
fs.writeFileSync(path.join(dir, 'edit.json'), JSON.stringify(edit, null, 1));
console.log(JSON.stringify({
  seconds: +(durationInFrames / fps).toFixed(2), shots: shots.length, jumpCuts: cuts.length, pieces: pieces.length, captions: captions.length,
  firstProduct: (() => { const w = words.find((x) => namesProduct(x.text)); const s = ins.find((x) => x.product); return {word: w ? `${w.text} ${w.start}s` : 'none', picture: s ? `${(s.from / fps).toFixed(2)}s ${s.c.id}` : 'none'}; })(),
  inserts: ins.map((x) => `${(x.from / fps).toFixed(2)}-${((x.from + x.dur) / fps).toFixed(2)}s ${x.o.type} ${x.c.id} from ${x.inSec}s${x.rate < 1 ? ` @${x.rate}x` : ''}`),
  warnings,
}, null, 1));
