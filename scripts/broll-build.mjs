// Turn a shot plan into a frame-exact edit for the BrollEdit composition: the creator's own clips cut to a voiceover.
//
// Input, in edits/<brand>/<folder>/:
//   plan.json   written by Claude after reading the voiceover and footage/<brand>/catalog.json:
//     { "brand": "acme", "width": 1080, "height": 1920, "fps": 30, "voice": "voice-19lufs.mp3",
//       "captions": true, "tail": 0.8,
//       "product": {"name": "acme", "words": ["Acme"]},          // only needed with productFreeUntil
//       "productFreeUntil": 0,                                    // seconds; a brief's "no product before X s"
//       "bannedWords": ["guaranteed", "/\\bcure[sd]?\\b/"],     // from brands/<brand>/brief.md: never said or shown
//       "mustSay": [{"name": "sets up in a minute", "any": ["minute"]}], // required points
//       "unique": false,                                          // true: no footage shared with this brand's other edits
//       "captionReplace": {"Acmee": "Acme"}, "captionKeep": ["Acme Pro Max"],
//       "beds": [{"file": "music/acme/music-a01.mp3", "volume": 0.18}],
//       "lines": [ { "text": "The line as spoken.",
//                    "shots": [ {"clip": "<catalog id>", "in": 1.2, "share": 1,
//                                "zoom": "in" | "out" | [1, 1.035], "focus": [50, 50],
//                                "fit": "blur" | "contain", "background": "#fff"} ] } ],
//       "look": { ... the look kit, see docs/look-kit.md ... } }
//     "in" (seconds into the clip) is optional: without it the best stretch is centred.
//     "focus" picks the part kept in frame (x%, y%) when a clip is cropped or zoomed.
//   words.json  the voiceover's word times ({words: [{text, start, end}], audio_duration_secs}).
//
// Rules enforced here:
//   - Captions and titles stay inside the centred 4:5 area (the same file also runs as a Meta/Instagram ad).
//   - No horizontal clips; no shot under 0.9 s; no jump cut inside one take; each scene once per video.
//   - Every shot stops before the next cut inside its clip (no stray frame of the next scene).
//   - bannedWords are refused in the voice and in every caption, title, chip, accent and end cue.
//   - With productFreeUntil, nothing showing or naming the product starts before that time.
//   - Own footage is picture only (its sound is muted); sound comes from the voice and the beds.
//
// Each line runs from its first spoken word to the next line's first word (cut 2 frames early); its shots split
// that time by "share". A clip that is too short is slowed to 0.8x at most, then time moves to the other shots of
// the line. Writes edit.json and links the clips and the voice into public/broll-edits/<folder>/ for Remotion.
//
// Usage: node scripts/broll-build.mjs <edit-folder> --edits edits/<brand> --index footage/<brand>/.index/index.json

import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {checkKit, isAndroid, WORD_TIMED, SENTENCE_STYLES} from './kit-names.mjs';

const root = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const folder = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
if (!folder) { console.error('usage: node scripts/broll-build.mjs <edit-folder> --edits edits/<brand> --index footage/<brand>/.index/index.json'); process.exit(1); }
const editsDir = path.resolve(root, opt('edits') ?? 'edits');
const editDir = path.join(editsDir, folder);
const plan = JSON.parse(fs.readFileSync(path.join(editDir, 'plan.json'), 'utf8'));
const wordsFile = JSON.parse(fs.readFileSync(path.join(editDir, 'words.json'), 'utf8'));
const indexPath = path.resolve(root, opt('index') ?? 'footage/.index/index.json');
const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
const catFile = path.join(path.dirname(path.dirname(indexPath)), 'catalog.json');
const catalog = fs.existsSync(catFile) ? JSON.parse(fs.readFileSync(catFile, 'utf8')) : {};
const clips = new Map(index.clips.map((c) => [c.id, c]));
const fps = plan.fps ?? 30;
const W = plan.width ?? 1080, H = plan.height ?? 1920;
const F = (s) => Math.round(s * fps);
const warnings = [], errors = [];
const productFreeUntil = plan.productFreeUntil ?? 0;
const aiVolume = plan.aiVolume ?? 0.3;
// AI sound effects are levelled to one loudness (plan.aiLufs, default -30 LUFS at volume 1) so no
// clip jumps out; plan.aiVolume then scales them all. Clips without a measured loudness use aiVolume.
const aiLufs = plan.aiLufs ?? -30;

// 1. Line up each script line with its words, by letters spoken (robust to "don't" or "20").
const norm = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
const words = wordsFile.words.filter((w) => norm(w.text));
const voiceEnd = wordsFile.audio_duration_secs ?? words.at(-1).end;
// bannedWords (from the brand's brief.md): plain words or phrases match whole words, case-insensitive; "/.../" is a regex.
const banned = (plan.bannedWords ?? []).map((b) => b.startsWith('/') && b.lastIndexOf('/') > 0 ? new RegExp(b.slice(1, b.lastIndexOf('/')), b.slice(b.lastIndexOf('/') + 1) || 'i') : new RegExp(`\\b${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'));
const bannedIn = (txt) => banned.find((rx) => rx.test(txt ?? ''));
{
  const said = wordsFile.words.map((w) => w.text).join(' ');
  for (const rx of banned) if (rx.test(said)) errors.push(`the voice says something banned by the brief (${rx}): "${said.match(rx)[0]}"`);
  const productWords = (plan.product?.words ?? []).map(norm);
  for (const w of words) if (w.start < productFreeUntil && productWords.includes(norm(w.text))) errors.push(`the voice says "${w.text}" at ${w.start}s: no product before ${productFreeUntil}s (plan.productFreeUntil)`);
}
const totalLetters = plan.lines.reduce((s, l) => s + norm(l.text).length, 0);
const wordLetters = words.reduce((s, w) => s + norm(w.text).length, 0);
if (Math.abs(totalLetters - wordLetters) > Math.max(6, totalLetters * 0.05)) warnings.push(`script has ${totalLetters} letters, the voice ${wordLetters}: check the script matches the take`);
const lineStart = [];
{
  let wi = 0, spoken = 0, target = 0;
  for (const line of plan.lines) {
    lineStart.push(words[Math.min(wi, words.length - 1)].start);
    target += norm(line.text).length * (wordLetters / totalLetters);
    while (wi < words.length && spoken + norm(words[wi].text).length / 2 < target) spoken += norm(words[wi++].text).length;
  }
}
lineStart[0] = 0;
const totalSec = voiceEnd + (plan.tail ?? 0.8);
const durationInFrames = F(totalSec);

// Material from an in-point to the next cut inside the clip. Cuts come from broll-index.mjs at frame accuracy;
// every cut after the in-point counts, the shot stops CUT_PAD before it, and an in-point that sits
// just before a cut (a flash of the old scene) or just after one (the old scene's last frame) is refused.
const CUT_PAD = 0.07;
function material(c, from, where, steadyOk = false) {
  if (c.kind === 'image') return 1e6;
  const cuts = c.cuts ?? [];
  const prev = [...cuts].reverse().find((t) => t <= from + 0.001);
  if (prev !== undefined && from - prev < 0.05) errors.push(`${where}: ${c.id} starts ${(from - prev).toFixed(2)}s after a cut at ${prev}s; start at ${(prev + 0.06).toFixed(2)}s or later`);
  // Unsteady camera: broll-index records those stretches as `unsteady` [start, end]; they end a shot like a cut.
  // (camera footage only: an app screen recording changes screens, and AI clips have no handheld camera)
  // A shot marked steadyOk was looked at: the flagged movement is the subject's (a hand, a dancer) or the lights.
  const unsteady = steadyOk || c.source === 'ai' || c.id.startsWith('screenrecording') ? [] : c.unsteady ?? [];
  const shaky = unsteady.find(([a, b]) => from >= a - 0.001 && from < b);
  if (shaky) errors.push(`${where}: ${c.id} starts while the camera moves or loses focus (${shaky[0]}-${shaky[1]}s); start at ${(shaky[1] + 0.05).toFixed(2)}s or elsewhere`);
  const nextShaky = unsteady.map(([a]) => a).find((a) => a > from + 0.001);
  const nextCut = cuts.find((t) => t > from + 0.001) ?? c.duration;
  const next = Math.min(nextCut, nextShaky ?? Infinity);
  if (nextCut < c.duration && nextCut === next && next - from < 0.4) errors.push(`${where}: ${c.id} starts ${(next - from).toFixed(2)}s before a cut at ${next}s (a flash of the old scene); start at ${(next + CUT_PAD).toFixed(2)}s or later`);
  // A lighting change (or an overlay leaving the picture) right after the in-point can read as a flash too.
  const lit = (c.light ?? []).find((t) => t > from + 0.001 && t < Math.min(next, from + 0.45));
  if (lit !== undefined) warnings.push(`${where}: ${c.id} has a sudden light or overlay change ${(lit - from).toFixed(2)}s after its start (${lit}s); check it is not a flash`);
  return Math.max(0.2, next - CUT_PAD - from);
}

// Looks: every video gets its own look (docs/look-kit.md). A shot may carry a second clip:
//   "phone": {"clip": <footage id>, "in": 2}  the shot (an app screen recording) plays in a phone frame over it
//   "split": {"clip": <id>, "in": 0, "focus": [50, 30]}  the shot on top, this clip in the bottom half ("slide": false: no slide-in,
//            so no white half at the cut)
//   "snapshot": {"label": "Kyoto", "rotate": -3}  the shot as a framed snapshot over a blurred copy
// Look kit: a shot with "phone" may also set "frame" (tilt | flat | pip | duo |
// stage | pair), "frameColor", "frameLabel", "device" (iphone | android) and, for pair, "pair": {"clip": <Android
// recording>, "in"}; any shot may set "grade". An Android body only holds a recording made on an Android phone.
const layerClips = new Set();
const namesProductNow = (txt) => (plan.product?.words ?? []).some((pw) => new RegExp(`\\b${pw}\\b`, 'i').test(txt));
function layers(ps, li, t, need) {
  const out = {};
  for (const key of ['phone', 'split', 'pair']) {
    const L = ps[key];
    if (!L) continue;
    const c = clips.get(L.clip);
    if (!c) { errors.push(`line ${li + 1}: no clip "${L.clip}" for ${key}`); continue; }
    if (c.orientation === 'horizontal') errors.push(`line ${li + 1}: ${c.id} (${key}) is horizontal`);
    if (catalog[c.id]?.product && t < F(productFreeUntil)) errors.push(`line ${li + 1}: ${c.id} (${key}) shows the product before ${productFreeUntil}s`);
    const inSec = c.kind === 'image' ? 0 : L.in ?? 0.3;
    const avail = material(c, inSec, `line ${li + 1} (${key})`, !!L.steadyOk);
    const rate = c.kind === 'image' ? 1 : +Math.min(1, avail / need).toFixed(3);
    if (rate < 0.6) errors.push(`line ${li + 1}: ${c.id} (${key}) would play at ${rate}x; pick another in-point`);
    else if (rate < 0.8) warnings.push(`line ${li + 1}: ${c.id} (${key}) plays at ${rate}x`);
    layerClips.add(c.id);
    if (key === 'pair' && !isAndroid(c.id, catalog[c.id])) errors.push(`line ${li + 1}: the pair frame's second phone is Android: ${c.id} isn't an Android recording (tag it "android" in the catalog)`);
    out[key] = {clip: c.id, src: `broll-edits/${folder}/clips/${c.id}${path.extname(c.file).toLowerCase()}`, trimBefore: F(inSec), rate, ...(L.focus ? {focus: L.focus} : {}), ...(L.slide === false ? {slide: false} : {}), ...(c.kind === 'image' ? {kind: 'image'} : {}),
      ...(L.mask ? {mask: L.mask, size: [c.width, c.height]} : {})};
  }
  if (ps.frame === 'pair' && !ps.pair) errors.push(`line ${li + 1}: the pair frame needs "pair": {"clip": <an Android recording>}`);
  for (const k of ['frame', 'frameColor', 'frameLabel', 'device', 'grade', 'enter']) if (ps[k]) out[k] = ps[k]; // enter: motion kit entrance (zoom, whip, whipup, spin)
  if (ps.device === 'android' && ps.phone && !isAndroid(ps.clip, catalog[ps.clip])) errors.push(`line ${li + 1}: an Android phone body around ${ps.clip}, which isn't an Android recording`);
  if (ps.frameLabel && namesProductNow(ps.frameLabel) && t < F(productFreeUntil)) errors.push(`line ${li + 1}: frame label "${ps.frameLabel}" names the product before ${productFreeUntil}s`);
  if (ps.snapshot) out.snapshot = {...(ps.snapshot.label ? {label: ps.snapshot.label} : {}), rotate: ps.snapshot.rotate ?? (li % 2 ? 3 : -3)};
  return out;
}

// 2. Split each line's time between its shots.
const shots = [];
plan.lines.forEach((line, li) => {
  const a = li === 0 ? 0 : Math.max(0, F(lineStart[li]) - 2);
  const b = li + 1 < plan.lines.length ? Math.max(a + 1, F(lineStart[li + 1]) - 2) : durationInFrames;
  const picks = line.shots.map((s) => {
    const c = clips.get(s.clip);
    if (!c) throw new Error(`line ${li + 1}: no clip "${s.clip}" in the index`);
    if (c.orientation === 'horizontal') errors.push(`line ${li + 1}: ${c.id} is horizontal (house rule: never use horizontal clips)`);
    // "in": "cont" picks up exactly where the previous shot (same clip) ended: one continuous take split across lines.
    let start = s.in ?? null;
    if (s.in === 'cont') {
      const prev = shots.at(-1);
      if (!prev || prev.clip !== c.id) { errors.push(`line ${li + 1}: "cont" needs the previous shot to be ${c.id}`); start = null; }
      else start = +(prev.inSec + (prev.freeze != null ? prev.freeze : prev.dur) / fps * prev.rate).toFixed(3);
    }
    // Material available from "in" up to the clip end or the next cut inside it.
    const from = start ?? 0.1;
    let avail = c.kind === 'image' ? 1e6 : start === null ? Math.max(0.2, ((c.cuts ?? []).find((t) => t > 0.3) ?? c.duration) - CUT_PAD - 0.1) : material(c, from, `line ${li + 1}`, !!s.steadyOk);
    // A shot that freezes before the next cut only needs material up to the freeze.
    // "until": the shot must end before this source time (a camera move the shot was trimmed away from).
    if (s.until !== undefined && start !== null) avail = Math.min(avail, Math.max(0.2, s.until - CUT_PAD - from));
    const held = s.freezeAt !== undefined && c.kind !== 'image' && start !== null && s.freezeAt > from && s.freezeAt <= from + avail;
    return {s, c, start, avail: held ? 1e6 : avail, share: s.share ?? 1};
  });
  const span = b - a;
  let alloc = picks.map((p) => span * p.share / picks.reduce((x, q) => x + q.share, 0));
  for (let pass = 0; pass < 4; pass++) {
    // "speed": a shot may play faster than 1x (a 5 s sauce-writing shot in 2.6 s); it never slows then.
    const cap = picks.map((p) => F(p.avail / (p.s.speed > 1 ? p.s.speed : 0.8)));
    let spare = 0;
    alloc = alloc.map((d, i) => { if (d > cap[i]) { spare += d - cap[i]; return cap[i]; } return d; });
    const roomy = alloc.map((d, i) => cap[i] - d > 1 ? i : -1).filter((i) => i >= 0);
    if (spare < 1 || !roomy.length) {
      if (spare >= 1) {
        warnings.push(`line ${li + 1}: clips too short by ${(spare / fps).toFixed(1)}s even at 0.8x, so they run slower`);
        alloc = alloc.map((d) => d + spare / alloc.length);
      }
      break;
    }
    roomy.forEach((i) => { alloc[i] += spare / roomy.length; });
  }
  let t = a;
  picks.forEach((p, i) => {
    const dur = i === picks.length - 1 ? b - t : Math.round(alloc[i]);
    const need = dur / fps;
    const rate = p.s.speed > 1 ? +Math.min(p.s.speed, p.avail / need).toFixed(3) : +Math.min(1, p.avail / need).toFixed(3);
    const used = need * rate;
    const inSec = p.c.kind === 'image' ? 0 : p.start ?? Math.max(0.1, Math.min(p.c.duration - used - 0.08, ((p.c.cuts ?? []).find((x) => x > 0.3) ?? p.c.duration) / 2 - used / 2));
    // A shot may lower the floor a little with `minRate` (no lower than 0.55), for a short moment that has
    // no other take; the default floor stays 0.6.
    // Footage filmed at 50 fps or more may go to 0.5x with `minRate`: at 0.5x a 60 fps
    // clip still shows every real frame at 30 fps, so it is true slow motion, not stretched frames.
    const floor = Math.max((p.c.fps ?? 30) >= 50 ? 0.5 : 0.55, Math.min(0.6, p.s.minRate ?? 0.6));
    if (rate < floor) errors.push(`line ${li + 1}: ${p.c.id} would play at ${rate}x (too little clean material from ${p.start ?? 'its in-point'}s); pick another in-point or clip`);
    else if (rate < 0.8) warnings.push(`line ${li + 1}: ${p.c.id} plays at ${rate}x`);
    const product = catalog[p.c.id]?.product;
    if (product && t < F(productFreeUntil)) errors.push(`line ${li + 1}: ${p.c.id} shows the product (${product}) at ${(t / fps).toFixed(2)}s; house rule: no product before ${productFreeUntil}s`);
    const zoomMode = p.s.zoom ?? (p.c.kind === 'image' ? 'in' : undefined);
    const zoom = Array.isArray(zoomMode) ? zoomMode : zoomMode === 'in' ? [1, 1.07] : zoomMode === 'out' ? [1.07, 1] : undefined;
    const wide = p.c.width > p.c.height && H > W;
    // Sound: own footage never; AI clips keep their sound effects under the voice.
    let volume = 0;
    if (p.c.source === 'ai' && p.c.audio) volume = p.s.volume ?? +Math.min(1, (Number.isFinite(p.c.lufs) ? Math.pow(10, (aiLufs - p.c.lufs) / 20) : 1) * aiVolume * 2).toFixed(3);
    if (p.c.source !== 'ai' && p.s.volume) warnings.push(`line ${li + 1}: ${p.c.id} is own footage, its sound stays muted (house rule)`);
    shots.push({
      clip: p.c.id, source: p.c.source, line: li + 1, src: `broll-edits/${folder}/clips/${p.c.id}${path.extname(p.c.file).toLowerCase()}`,
      from: t, dur, trimBefore: F(inSec), rate, ...(zoom ? {zoom} : {}),
      ...(p.s.focus || wide ? {focus: p.s.focus ?? [50, 50]} : {}), ...(volume > 0 ? {volume} : {}),
      ...(p.s.fit === 'blur' || p.s.fit === 'contain' ? {fit: p.s.fit} : {}), ...(p.s.background ? {background: p.s.background} : {}), ...(p.c.kind === 'image' ? {kind: 'image'} : {}),
      ...(product ? {product} : {}),
      ...layers(p.s, li, t, need),
      ...(p.s.mask ? {mask: p.s.mask, size: [p.c.width, p.c.height]} : {}),
      // "rotate": 90 | -90 turns a shot filmed sideways upright
      ...(p.s.rotate ? {rotate: p.s.rotate, size: [p.c.width, p.c.height]} : {}),
      ...(p.s.freezeAt !== undefined ? (() => { const fz = Math.round((p.s.freezeAt - inSec) / rate * fps); if (fz < 4 || fz > dur - 6) { warnings.push(`line ${li + 1}: freezeAt ${p.s.freezeAt}s falls outside ${p.c.id}'s shot (${inSec.toFixed(2)}-${(inSec + used).toFixed(2)}s)`); return {}; } return {freeze: fz}; })() : {}),
      inSec: +inSec.toFixed(2), outSec: +(inSec + used).toFixed(2),
    });
    t += dur;
  });
});

// Shot rhythm: no shot under 0.9 s (it reads as a stray flash), and no jump cut
// inside one take (two shots in a row from the same clip and scene, less than 2.5 s apart).
shots.forEach((s, i) => {
  if (s.dur < Math.round(0.9 * fps)) errors.push(`${(s.from / fps).toFixed(2)}s: ${s.clip} lasts only ${(s.dur / fps).toFixed(2)}s; give it at least 0.9 s or drop it`);
  else if (s.dur < Math.round(1.2 * fps)) warnings.push(`${(s.from / fps).toFixed(2)}s: ${s.clip} lasts only ${(s.dur / fps).toFixed(2)}s`);
  const p = shots[i - 1];
  if (!p || p.clip !== s.clip) return;
  const c = clips.get(s.clip);
  const [lo, hi] = p.outSec <= s.inSec ? [p.outSec, s.inSec] : s.outSec <= p.inSec ? [s.outSec, p.inSec] : [null, null];
  const sameScene = lo === null || !(c.cuts ?? []).some((t) => t >= lo - 0.05 && t <= hi + 0.05);
  const pEnd = p.inSec + (p.freeze != null ? p.freeze : p.dur) / fps * p.rate;
  if (s.inSec >= pEnd - 0.05 && s.inSec <= pEnd + (p.freeze != null ? 0.3 : 0.07)) return; // the take simply continues (or resumes after a freeze)
  const moved = lo !== null && (c.unsteady ?? []).some(([a, b]) => b > lo - 0.05 && a < hi + 0.05); // the camera swung away between the two
  if (sameScene && !moved && (lo === null || hi - lo < 2.5)) errors.push(`${(s.from / fps).toFixed(2)}s: ${s.clip} follows itself from the same take (${p.inSec}-${p.outSec}s, then ${s.inSec}-${s.outSec}s): a jump cut; use another clip or a different scene`);
  else if (sameScene) warnings.push(`${(s.from / fps).toFixed(2)}s: ${s.clip} follows itself from the same take, ${(hi - lo).toFixed(1)}s later; check the framing changes enough not to read as a jump cut`);
});

// 3. Captions: 1 to 3 words at a time, broken at punctuation, each shown until the next.
const captions = [];
if (plan.captions !== false) {
  // Fix words the transcription spells differently from how they must read (brand names).
  const fix = (t) => Object.entries(plan.captionReplace ?? {}).reduce((x, [a, b]) => x.replace(new RegExp(`\\b${a}\\b`, 'gi'), b), t);
  const productWords = (plan.product?.words ?? []).map(norm);
  const list = [];
  for (const w0 of wordsFile.words) {
    if (!norm(w0.text)) continue;
    const w = {...w0, text: fix(w0.text)};
    if (w.start < productFreeUntil && productWords.includes(norm(w0.text))) { warnings.push(`caption word "${w0.text}" at ${w.start}s dropped: no product name before ${productFreeUntil}s`); continue; }
    list.push(w);
  }
  // Mark words that belong to a phrase which must stay in one caption (a product name).
  const keepId = new Array(list.length).fill(-1);
  (plan.captionKeep ?? []).forEach((phrase) => {
    const toks = phrase.split(/\s+/).map(norm);
    for (let i = 0; i + toks.length <= list.length; i++) {
      if (toks.every((t, k) => norm(list[i + k].text) === t)) for (let k = 0; k < toks.length; k++) keepId[i + k] = i;
    }
  });
  let cur = [];
  const karaoke = WORD_TIMED.includes(plan.look?.captionStyle); // word-timed styles: karaoke, wordbox, fill
  const sentence = SENTENCE_STYLES.includes(plan.look?.captionStyle);
  const oneWord = plan.look?.captionStyle === 'bold'; // one big word at a time
  const sentences = [];
  // Sentence subtitles: a sentence that fits (46 letters) stays whole; a longer one is cut at the
  // comma nearest its middle, or else at the word nearest its middle, and again if still too long.
  // plan.captionMax: shorter subtitles, e.g. 24 letters for one-line brand boxes
  const MAXC = plan.captionMax ?? 46, len = (ws) => ws.map((x) => x.text).join(' ').length;
  // Never cut inside a kept phrase.
  const idxOf = new Map(list.map((w, i) => [w, i]));
  const joined = (x, y) => { const a = keepId[idxOf.get(x)], b = keepId[idxOf.get(y)]; return a >= 0 && a === b; };
  const splitPhrase = (ws) => {
    if (len(ws) <= MAXC || ws.length < 2) return [ws];
    const total = len(ws);
    let best = -1, bestScore = Infinity;
    for (let k = 1; k < ws.length; k++) {
      if (joined(ws[k - 1], ws[k])) continue;
      const left = len(ws.slice(0, k)), score = Math.abs(left - total / 2) - (/[,;:]$/.test(ws[k - 1].text) ? total * 0.22 : 0);
      if (score < bestScore) { bestScore = score; best = k; }
    }
    if (best < 0) return [ws];
    return [...splitPhrase(ws.slice(0, best)), ...splitPhrase(ws.slice(best))];
  };
  const flush = () => { if (cur.length) captions.push({text: sentence ? cur.map((w) => w.text).join(' ') : cur.map((w) => w.text).join(' ').replace(/[.,;:!?]+$/g, ''), from: F(cur[0].start), end: cur.at(-1).end, ...(karaoke ? {words: cur.map((w) => F(w.start) - F(cur[0].start))} : {}), ...(cur[0].speaker ? {speaker: cur[0].speaker} : {})}); cur = []; };
  list.forEach((w, i) => {
    // Duets: a caption never holds two voices; a new speaker starts a new caption (and sentence).
    if (cur.length && w.speaker && cur.at(-1).speaker && w.speaker !== cur.at(-1).speaker) { if (sentence) { sentences.push(cur); cur = []; } else flush(); }
    const inKeep = keepId[i] >= 0;
    // A kept phrase starts its own caption, except that one short word before it ("a",
    // "the") joins it rather than flashing alone.
    // In sentence styles the words before it go back into the sentence list, so they still get the length split
    //.
    if (inKeep && keepId[i] === i && !(cur.length === 1 && cur[0].text.replace(/[^\w]/g, '').length <= 3)) { if (sentence) { if (cur.length) { sentences.push(cur); cur = []; } } else flush(); }
    cur.push(w);
    const nextSame = inKeep && keepId[i + 1] === keepId[i];
    if (nextSame) return;
    const chars = cur.map((x) => x.text).join(' ').length;
    if (sentence) { // collect a whole sentence; it is split into balanced phrases after the loop
      if (/[.!?]$/.test(w.text) || i === list.length - 1) { sentences.push(cur); cur = []; }
      return;
    }
    const shortBeforeKeep = keepId[i + 1] >= 0 && cur.length === 1 && w.text.replace(/[^\w]/g, '').length <= 3;
    if (oneWord) { if (!(cur.length === 1 && w.text.replace(/[^\w]/g, '').length <= 2 && i + 1 < list.length && !/[.,;:!?]$/.test(w.text))) flush(); return; }
    if (inKeep || /[.,;:!?]$/.test(w.text) || cur.length >= 3 || chars >= 14 || (keepId[i + 1] >= 0 && !shortBeforeKeep)) flush();
  });
  flush();
  if (sentence) for (const sw of sentences) for (const ph of splitPhrase(sw)) { cur = ph; flush(); }
  captions.sort((a, b) => a.from - b.from);
  captions.forEach((c, i) => { c.to = i + 1 < captions.length ? Math.min(captions[i + 1].from, F(c.end + 0.6)) : F(c.end + 0.6); delete c.end; });
}

// 4. Keep captions inside the centred 4:5 area (for Meta and Instagram ads).
const safeTop = (H - W * 5 / 4) / 2, safeBottom = H - safeTop;
const subStyle = SENTENCE_STYLES.includes(plan.look?.captionStyle);
const captionY = plan.captionY ?? (subStyle ? 0.79 : 0.7);
const capHalf = subStyle ? W * 0.05 * 1.3 * 1.25 : W * 0.074 * 1.12 * 1.2; // half of two lines
if (H > W * 5 / 4 && (captionY * H - capHalf < safeTop || captionY * H + capHalf > safeBottom)) errors.push(`captionY ${captionY} puts captions outside the 4:5 area (${Math.round(safeTop)}-${Math.round(safeBottom)} px)`);
// plan.captionYAt [{"at", "until", "y"}], as in th-build: captions that start in that stretch sit at y instead, where the
// thing to look at is low in the frame.
for (const z of plan.captionYAt ?? []) {
  if (H > W * 5 / 4 && (z.y * H - capHalf < safeTop || z.y * H + capHalf > safeBottom)) errors.push(`captionYAt ${z.y} puts captions outside the 4:5 area`);
  for (const c of captions) if (c.from >= F(z.at) && c.from < F(z.until)) c.y = z.y;
}

// 4b. Stickers: transparent PNG overlays from assets/stickers (use them sparingly: one per video at most). plan.stickers: [{"sticker": "<id in assets/stickers/stickers.json>",
// "word": "carousel" (first spoken word at or after "after" seconds, default 0) or "at": seconds,
// "dur": 2, "y": 0.32, "x": 0.5, "width": 820, "rotate": -3}]. A product sticker ("product": true in stickers.json)
// follows the no-product-before-16-s rule; the whole sticker must sit inside the 4:5 area.
const stickerFile = path.join(root, 'assets', 'stickers', 'stickers.json');
const stickerList = fs.existsSync(stickerFile) ? JSON.parse(fs.readFileSync(stickerFile, 'utf8')) : {};
const stickers = [];
// A drawn picture of our own works too, as in th-build: {"file": "assets/drawings/arrow-sign.png", ...} instead of "sticker"
//. Those are part of one gag, so they don't count as stickers.
for (const st of plan.stickers ?? []) if (st.file) { st.sticker = path.basename(st.file, '.png'); stickerList[st.sticker] = {file: path.relative(path.join(root, 'assets', 'stickers'), path.join(root, st.file)).replaceAll('\\', '/'), kind: 'overlay'}; }
const realStickers = (plan.stickers ?? []).filter((x) => stickerList[x.sticker]?.kind !== 'overlay');
if (realStickers.length > 1) warnings.push(`${realStickers.length} stickers: they are for sporadic use, one per video at most`);
if ((plan.stickers ?? []).length - realStickers.length > 3) warnings.push('more than three overlays: keep them for the one or two moments that matter');
for (const st of plan.stickers ?? []) {
  const def = stickerList[st.sticker];
  if (!def || st.sticker.startsWith('_')) { errors.push(`unknown sticker "${st.sticker}" (see assets/stickers/stickers.json)`); continue; }
  let at = st.at;
  if (at === undefined && st.word) {
    const w = wordsFile.words.find((x) => x.start >= (st.after ?? 0) && norm(x.text) === norm(st.word));
    if (!w) { errors.push(`sticker ${st.sticker}: word "${st.word}" not found`); continue; }
    at = w.start;
  }
  at = at ?? 0;
  const width = st.width ?? 820, x = st.x ?? 0.5, y = st.y ?? 0.32;
  const dims = (() => { try { const b = fs.readFileSync(path.join(root, 'assets', 'stickers', def.file)); return {w: b.readUInt32BE(16), h: b.readUInt32BE(20)}; } catch { return {w: 3, h: 1}; } })();
  const h = width * dims.h / dims.w;
  if (def.product && at < productFreeUntil) errors.push(`sticker ${st.sticker} names the product and starts at ${at.toFixed(2)}s, before ${productFreeUntil}s`);
  if (H > W * 5 / 4 && (y * H - h / 2 < safeTop || y * H + h / 2 > safeBottom || x * W - width / 2 < 0 || x * W + width / 2 > W)) errors.push(`sticker ${st.sticker} reaches outside the 4:5 area`);
  const from = F(at), dur = Math.min(F(st.dur ?? 2), durationInFrames - from);
  stickers.push({id: st.sticker, file: def.file, src: `broll-edits/${folder}/stickers/${st.sticker}.png`, from, dur, x, y, width, ...(st.rotate ? {rotate: st.rotate} : {})});
}

// 4d. Ambience bed (optional): a continuous room-tone bed under the whole video. Beds live in assets/ambience/<name>.mp3
// (looped, levelled to -30 LUFS). plan.ambience: [{"bed": "room"}, {"bed": "street", "at": 3.1}, ...] (default none);
// segments crossfade over 1 s; plan.ambienceVolume (default 0.5, about -36 LUFS) sets the level.
const bedDir = path.join(root, 'assets', 'ambience');
const bedPlan = !plan.ambience ? [] : plan.ambience.map((b) => ({...b, at: b.at ?? (b.word ? wordsFile.words.find((w) => norm(w.text) === norm(b.word) && w.start >= (b.after ?? 0))?.start : 0)}));
const ambience = [];
const xf = F(1);
bedPlan.forEach((b, i) => {
  const file = path.join(bedDir, `${b.bed}.mp3`);
  if (!fs.existsSync(file)) { errors.push(`ambience bed "${b.bed}" not found (${path.relative(root, file)})`); return; }
  if (b.at === undefined) { errors.push(`ambience bed "${b.bed}": word "${b.word}" not found`); return; }
  const start = Math.max(0, F(b.at) - (i ? Math.round(xf / 2) : 0));
  const next = bedPlan[i + 1];
  const end = next ? Math.min(durationInFrames, F(next.at ?? 0) + Math.round(xf / 2)) : durationInFrames;
  ambience.push({bed: b.bed, src: `broll-edits/${folder}/ambience/${b.bed}.mp3`, from: start, dur: Math.max(1, end - start), volume: b.volume ?? plan.ambienceVolume ?? 0.5, fadeIn: i ? xf : F(0.4), fadeOut: next ? xf : F(0.6)});
});
// 4d'. Beds that play side by side: a music bed under the whole video, a sound effect under some shots.
// plan.beds: [{"file": "music/acme/music-a01.mp3", "at": 0 | "word": "grill", "after": 9, "until": 20 | "untilWord": "tray",
//              "volume": 0.18, "fadeIn": 0.4, "fadeOut": 0.6}]   (a bed loops its file; "until" defaults to the end)
for (const [i, b] of (plan.beds ?? []).entries()) {
  const file = path.resolve(root, b.file ?? '');
  if (!b.file || !fs.existsSync(file)) { errors.push(`bed ${i + 1}: file "${b.file}" not found`); continue; }
  const wordAt = (w, after) => wordsFile.words.find((x) => x.start >= (after ?? 0) && norm(x.text) === norm(w))?.start;
  const a = b.at ?? (b.word ? wordAt(b.word, b.after) : 0);
  const z = b.until ?? (b.untilWord ? wordAt(b.untilWord, a) : totalSec);
  if (a === undefined || z === undefined) { errors.push(`bed ${i + 1}: word "${a === undefined ? b.word : b.untilWord}" not found`); continue; }
  const name = `bed${i + 1}-${path.basename(file)}`;
  ambience.push({bed: name, srcFile: file, src: `broll-edits/${folder}/ambience/${name}`, from: F(a), dur: Math.max(1, Math.min(durationInFrames, F(z)) - F(a)), volume: b.volume ?? 0.3, fadeIn: F(b.fadeIn ?? 0.4), fadeOut: F(b.fadeOut ?? 0.6)});
}

// Title overlays: frames and shapes go behind the text, the swoosh under it, icons beside it.
const TITLE_LAYOUT = {'marker-circle': 'behind', 'notification-banner': 'behind', 'speech-bubble': 'behind', 'thought-bubble': 'behind', 'instant-photo-frame': 'behind', 'masking-tape': 'slots', 'postage-stamp-frame': 'behind', 'boarding-pass': 'behind', 'passport-stamp': 'behind', 'comic-starburst': 'behind', 'viewfinder-brackets': 'behind', 'underline-swoosh': 'under'};
const DARK_TEXT = new Set(['notification-banner', 'speech-bubble', 'thought-bubble', 'masking-tape', 'boarding-pass', 'comic-starburst']);
// Overlays with one slot per word (centre x/y, inner width/height as fractions of the overlay
// square, rotation in degrees), measured on the PNG: the title's words go one per strip.
const TITLE_SLOTS = {'masking-tape': [{x: 0.468, y: 0.289, w: 0.52, h: 0.088, rot: -6.7}, {x: 0.494, y: 0.489, w: 0.52, h: 0.088, rot: 4.0}, {x: 0.504, y: 0.691, w: 0.52, h: 0.088, rot: -2.9}]};
const titleOverlays = [];
// 4e. Look: grade, grain, vignette, an opening headline and place stamps. Text that names the
// product follows the 16 s rule; text must sit inside the 4:5 area.
const at = (o, what) => {
  if (o.at !== undefined) return o.at;
  if (!o.word) return 0;
  const w = wordsFile.words.find((x) => x.start >= (o.after ?? 0) && norm(x.text) === norm(o.word));
  if (!w) errors.push(`${what}: word "${o.word}" not found`);
  return w ? w.start : 0;
};
const namesProduct = (txt) => (plan.product?.words ?? []).some((pw) => new RegExp(`\\b${pw}\\b`, 'i').test(txt));
const inSafe = (yc, half) => !(H > W * 5 / 4) || (yc * H - half >= safeTop && yc * H + half <= safeBottom);
let look;
if (plan.look) {
  look = {...(plan.look.grade ? {grade: plan.look.grade} : {}), ...(plan.look.grain ? {grain: plan.look.grain} : {}), ...(plan.look.vignette ? {vignette: plan.look.vignette} : {}), ...(plan.look.captionStyle ? {captionStyle: plan.look.captionStyle} : {}), ...(plan.look.window ? {window: true} : {}),
    ...(plan.look.font ? {font: plan.look.font} : {}), ...(plan.look.captionColor ? {captionColor: plan.look.captionColor} : {}), ...(plan.look.captionText ? {captionText: plan.look.captionText} : {}),
    ...(plan.look.captionScale ? {captionScale: plan.look.captionScale} : {})};
  // "before": the story half in black-and-white or sepia until a word (e.g. the first time the product is named) or a time;
  // the switch happens at the first cut at or after that moment.
  if (plan.look.before) {
    const t = F(at(plan.look.before, 'before'));
    const cut = shots.find((s) => s.from >= t - 2);
    look.before = {grade: plan.look.before.grade ?? 'mono', until: cut ? cut.from : t};
  }
  if (plan.look.headline) {
    const h = plan.look.headline, a = at(h, 'headline'), y = h.y ?? 0.25;
    if (namesProduct(h.text) && a < productFreeUntil) errors.push(`headline "${h.text}" names the product before ${productFreeUntil}s`);
    if (!inSafe(y, W * 0.098 * 1.08)) errors.push(`headline y ${y} reaches outside the 4:5 area`);
    look.headline = {text: h.text, from: F(a), dur: Math.min(F(h.dur ?? 2.5), durationInFrames - F(a)), y, ...(h.style ? {style: h.style} : {})};
  }
  if (plan.look.stamps) look.stamps = plan.look.stamps.map((st, i) => {
    const a = at(st, `stamp ${i + 1}`), y = st.y ?? 0.17;
    if (namesProduct(st.text) && a < productFreeUntil) errors.push(`stamp "${st.text}" names the product before ${productFreeUntil}s`);
    if (!inSafe(y + 0.02, W * 0.05)) errors.push(`stamp "${st.text}" y ${y} reaches outside the 4:5 area`);
    return {text: st.text, from: F(a), dur: Math.min(F(st.dur ?? 2.2), durationInFrames - F(a)), x: st.x ?? 0.08, y, ...(st.color ? {color: st.color} : {})};
  });
  // "titles": big
  // text with an optional overlay from assets/stickers/overlays (behind it, under it, or beside it).
  if (plan.look.titles) {
    if (plan.look.titles.length > 2) warnings.push(`${plan.look.titles.length} titles: one or two per video`);
    look.titles = plan.look.titles.map((t, i) => {
      const a = at(t, `title ${i + 1}`), y = t.y ?? 0.3;
      if (namesProduct(t.text) && a < productFreeUntil) errors.push(`title "${t.text}" names the product before ${productFreeUntil}s`);
      // stackbox: its real height, lines x box height, so the hook can sit near the top of the safe zone
      const half = t.style === 'stackbox' ? (t.text.split('\n').length * 1.6 - 0.16) * W * (t.size ?? 0.056) / 2 
        : t.style === 'sticker' && t.size ? Math.min(W * 0.2, (t.text.split('\n').length * 1.15 + 0.35) * W * t.size / 2) // a sticker with a size: its lines plus the outline and tilt
        : W * 0.2;
      if (!inSafe(y, half)) errors.push(`title "${t.text}" y ${y} reaches outside the 4:5 area`);
      let overlay;
      if (t.overlay) {
        const def = stickerList[t.overlay];
        if (!def || def.kind !== 'overlay') errors.push(`title "${t.text}": unknown overlay "${t.overlay}"`);
        else {
          const key = def.file.replace(/^overlays\/\d+-/, '').replace(/\.png$/, '');
          const layout = TITLE_LAYOUT[key] ?? 'side';
          titleOverlays.push({id: t.overlay, file: def.file});
          overlay = {src: `broll-edits/${folder}/stickers/${t.overlay}.png`, layout, dark: DARK_TEXT.has(key), ...(TITLE_SLOTS[key] ? {slots: TITLE_SLOTS[key]} : {})};
          if (TITLE_SLOTS[key] && t.text.trim().split(/\s+/).length > TITLE_SLOTS[key].length) warnings.push(`title "${t.text}": more words than the ${TITLE_SLOTS[key].length} strips of ${t.overlay}`);
        }
      }
      if (namesProduct([t.sub, t.label].filter(Boolean).join(' ')) && a < productFreeUntil) errors.push(`title "${t.text}": its sub or label names the product before ${productFreeUntil}s`);
      const kitKeys = Object.fromEntries(['style', 'color', 'accent', 'font', 'sub', 'label', 'turn'].filter((k) => t[k] !== undefined).map((k) => [k, t[k]]));
      return {text: t.text, from: F(a), dur: Math.min(F(t.dur ?? 2.2), durationInFrames - F(a)), x: t.x ?? 0.5, y, ...(t.rotate !== undefined || !t.style ? {rotate: t.rotate ?? (i % 2 ? 3 : -3)} : {}), ...(t.size ? {size: t.size} : {}), ...(overlay ? {overlay} : {}), ...kitKeys};
    });
  }
  // "features": white chips with a green tick (FeatureChip), and "cta": an end cue at the bottom of the 4:5 area,
  // both timed by word like the stamps.
  if (plan.look.features) look.features = plan.look.features.map((ft, i) => {
    const a = at(ft, `feature ${i + 1}`), y = ft.y ?? 0.2;
    if (!inSafe(y, W * 0.07)) errors.push(`feature "${ft.text}" y ${y} reaches outside the 4:5 area`);
    return {text: ft.text, from: F(a), dur: Math.min(F(ft.dur ?? 2.4), durationInFrames - F(a)), y, ...(ft.color ? {color: ft.color} : {})};
  });
  // disclaimer: fine print from a word or time to the end (the FDA line and the product's caution).
  if (plan.look.disclaimer) { const dl = plan.look.disclaimer, a = at(dl, 'disclaimer'); look.disclaimer = {text: dl.text, from: F(a), dur: durationInFrames - F(a), ...(dl.y ? {y: dl.y} : {})}; }
  if (plan.look.cta) {
    const c = plan.look.cta, a = at(c, 'cta');
    if (bannedIn(c.text)) errors.push(`end cue "${c.text}": banned by the brief (${bannedIn(c.text)})`);
    look.cta = {from: F(a), dur: c.dur ? Math.min(F(c.dur), durationInFrames - F(a)) : durationInFrames - F(a), variant: c.variant ?? 'pill', text: c.text, ...(c.color ? {color: c.color} : {}), ...(c.y ? {y: c.y} : {}), ...(c.capY ? {capY: c.capY} : {})};
  }
  // "rec": a camcorder REC overlay (red dot, timecode) until a word or a time, or the whole video.
  if (plan.look.rec) {
    const r = plan.look.rec === true ? {} : plan.look.rec;
    const t = r.word || r.at !== undefined ? F(at(r, 'rec')) : durationInFrames;
    const cut = r.word || r.at !== undefined ? shots.find((s) => s.from >= t - 2) : null;
    look.rec = {until: cut ? cut.from : t};
  }
  // Look kit accents (arrow, circle, spotlight, confetti, lower, chapter) and a story progress bar, timed by word.
  if (plan.look.accents) look.accents = plan.look.accents.map((ac, i) => {
    const a = at(ac, `accent ${i + 1}`);
    if (namesProduct([ac.text, ac.sub].filter(Boolean).join(' ')) && a < productFreeUntil) errors.push(`accent "${ac.text}" names the product before ${productFreeUntil}s`);
    const {word: _w, after: _a, at: _t, ...rest} = ac;
    return {...rest, from: F(a), dur: Math.min(F(ac.dur ?? 2), durationInFrames - F(a))};
  });
  // Motion kit: punch zooms timed by word; speaker names and colours for duets.
  if (plan.look.punch) look.punch = plan.look.punch.map((pu, i) => ({from: F(at(pu, `punch ${i + 1}`)), ...(pu.dur ? {dur: F(pu.dur)} : {}), ...(pu.amount ? {amount: pu.amount} : {})}));
  if (plan.look.speakers) {
    look.speakers = plan.look.speakers;
    if (plan.look.speakerTags === false) look.speakerTags = false;
    const ids = new Set(wordsFile.words.map((w) => w.speaker).filter(Boolean));
    for (const id of ids) if (!plan.look.speakers[id]) errors.push(`words.json has speaker "${id}" but look.speakers doesn't name it`);
    if (!ids.size) warnings.push('look.speakers is set but no word in words.json has a speaker');
  }
  if (plan.look.progress) {
    const pr = plan.look.progress, from = pr.word || pr.at !== undefined ? F(at(pr, 'progress')) : 0;
    look.progress = {from, dur: pr.dur ? F(pr.dur) : durationInFrames - from, ...(pr.color ? {color: pr.color} : {}),
      marks: (pr.marks ?? []).map((m, i) => { const a = at(m, `progress mark ${i + 1}`); if (namesProduct(m.text) && a < productFreeUntil) errors.push(`progress mark "${m.text}" names the product before ${productFreeUntil}s`); return {text: m.text, from: Math.max(0, F(a) - from)}; })};
  }
  // timer (as in th-build): {"at" | "word", "dur", "seconds": the real time shown, "hold", "x", "y", "style"}
  if (plan.look.timer) { const tm = plan.look.timer; look.timer = {from: F(at(tm, 'timer')), dur: F(tm.dur ?? 4), seconds: tm.seconds, ...(tm.hold ? {hold: F(tm.hold)} : {}), ...(tm.x ? {x: tm.x} : {}), ...(tm.y ? {y: tm.y} : {}), ...(tm.style ? {style: tm.style} : {})}; }
  warnings.push(...checkKit(plan.look, plan.lines.flatMap((l) => l.shots ?? [])));
  // Every on-screen text against the brief's banned words.
  for (const key of ['titles', 'stamps', 'features', 'accents']) for (const x of look[key] ?? []) { const txt = [x.text, x.sub, x.label, ...(x.stops ?? [])].filter(Boolean).join(' '); if (bannedIn(txt)) errors.push(`${key} "${txt}": banned by the brief (${bannedIn(txt)})`); }
  for (const x of [look.headline, look.disclaimer].filter(Boolean)) if (bannedIn(x.text)) errors.push(`"${x.text}": banned by the brief (${bannedIn(x.text)})`);
}
// mustSay (from brief.md): [{"name": "sets up in a minute", "any": ["minute", "seconds"]}]: each point must be said after
// productFreeUntil, or at least written in a look.features chip (a warning then: shown, not said).
{
  const said = ' ' + words.filter((w) => w.start >= productFreeUntil).map((w) => norm(w.text)).join(' ') + ' ';
  const chips = ' ' + (plan.look?.features ?? []).map((f) => f.text.toLowerCase().replace(/[^a-z0-9]+/g, ' ')).join(' ') + ' ';
  for (const m of plan.mustSay ?? []) {
    const hit = (txt) => (m.any ?? [m.name]).some((x) => txt.includes(' ' + x.toLowerCase().split(/\s+/).map(norm).join(' ') + ' '));
    if (!hit(said)) { if (hit(chips)) warnings.push(`"${m.name}" is only written on screen, not said`); else errors.push(`must say: "${m.name}" is never said (or written in a look.features chip)`); }
  }
}

// Unique footage (plan.unique: true, for brands that run a duplicate checker over everything delivered). No shot
// or layer may show footage that another active video shows: the same stretch of a clip, or frames that look
// the same (difference hashes in fingerprints.json beside the index, from scripts/broll-fingerprint.mjs; this also
// catches copies of a clip under another name). No scene twice inside one video either. edits/status.json
// lists the edit folders that don't count (held, withdrawn, never rendered).
{
  const fpFile = path.join(path.dirname(indexPath), 'fingerprints.json');
  const statusFile = path.join(editsDir, 'status.json');
  const FP = fs.existsSync(fpFile) ? JSON.parse(fs.readFileSync(fpFile, 'utf8')) : null;
  if (!FP && plan.unique === true) warnings.push('no fingerprints.json beside the index (node scripts/broll-fingerprint.mjs): only exact overlaps were checked');
  const status = fs.existsSync(statusFile) ? JSON.parse(fs.readFileSync(statusFile, 'utf8')) : {};
  const inactive = new Set(['held', 'withdrawn', 'unrendered', 'recutting'].flatMap((k) => status[k] ?? []).map(String));
  const num = (d) => (d.match(/^\d{4}-\d\d-\d\d-(\d{3})-/) ?? [])[1];
  const DUP = plan.dupThreshold ?? 10;
  const cache = new Map();
  const hashes = (id) => {
    if (!FP?.[id]) return null;
    if (!cache.has(id)) cache.set(id, FP[id].map((h) => [parseInt(h.slice(0, 8), 16), parseInt(h.slice(8), 16)]));
    return cache.get(id);
  };
  const pop = (x) => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24); };
  const span = (id, a, b) => {
    const h = hashes(id); if (!h) return {fr: [], i0: 0};
    let i0 = Math.max(0, Math.ceil(a * 2)), i1 = Math.min(h.length - 1, Math.floor(b * 2));
    if (i1 < i0) i0 = i1 = Math.min(h.length - 1, Math.max(0, Math.round(a + b)));
    return {fr: h.slice(i0, i1 + 1), i0};
  };
  // Closest frame pair of two stretches: [bits apart, index in X, index in Y].
  const nearest = (X, Y) => { let m = [65, 0, 0]; X.forEach((p, i) => Y.forEach((q, j) => { const d = pop(p[0] ^ q[0]) + pop(p[1] ^ q[1]); if (d < m[0]) m = [d, i, j]; })); return m; };
  // A 9x8 hash also matches unrelated frames with the same broad layout (sky over grass, steam, a dark
  // room), so a match 5-10 bits apart is checked on 36x64 thumbnails: the same picture correlates at 0.85
  // or more in grey.
  const thumbCache = new Map();
  const thumb = (id, t) => {
    const k = `${id}@${t}`;
    if (!thumbCache.has(k)) {
      const r = spawnSync(path.join(root, 'node_modules/@remotion/compositor-' + process.platform + '-' + process.arch + ({win32: '-msvc', linux: '-gnu'}[process.platform] ?? '') + '/ffmpeg' + (process.platform === 'win32' ? '.exe' : '')), ['-nostdin', '-v', 'error', '-ss', String(t), '-i', path.join(root, clips.get(id)?.file ?? ''), '-frames:v', '1', '-vf', 'scale=36:64:flags=area,format=gray', '-c:v', 'rawvideo', '-f', 'image2pipe', 'pipe:1'], {env: {...process.env, DYLD_LIBRARY_PATH: path.join(root, 'node_modules/@remotion/compositor-' + process.platform + '-' + process.arch + ({win32: '-msvc', linux: '-gnu'}[process.platform] ?? '') + '')}, maxBuffer: 1 << 20});
      thumbCache.set(k, r.stdout?.length === 36 * 64 ? r.stdout : null);
    }
    return thumbCache.get(k);
  };
  const corr = (a, b) => { const n = a.length; let ma = 0, mb = 0; for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n; let s = 0, va = 0, vb = 0; for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; s += x * y; va += x * x; vb += y * y; } return va && vb ? s / Math.sqrt(va * vb) : 0; };
  const looksSame = (p, q) => {
    if (!p.fr.length || !q.fr.length) return false;
    const [d, i, j] = nearest(p.fr, q.fr);
    if (d <= 4) return true;
    if (d > DUP) return false;
    const a = thumb(p.clip, p.i0 / 2 + i / 2), b = thumb(q.clip, q.i0 / 2 + j / 2);
    return !!(a && b && corr(a, b) >= 0.85);
  };
  const pieces = (list, f) => list.filter((s) => s.inSec !== undefined).flatMap((s, i) => [{clip: s.clip, a: s.inSec, b: s.outSec, at: s.from, i},
    ...['phone', 'split'].filter((k) => s[k]?.clip).map((k) => ({clip: s[k].clip, a: s[k].trimBefore / f, b: (s[k].trimBefore + s.dur * (s[k].rate ?? 1)) / f, at: s.from, i, layer: k}))]);
  const same = (p, q) => (p.clip === q.clip && p.a < q.b - 0.05 && q.a < p.b - 0.05) || looksSame(p, q);
  // plan.reuseOk: clip id prefixes that may repeat across videos (screen recordings of an app, say).
  const appOk = (id) => (plan.reuseOk ?? []).some((pre) => id.startsWith(pre));
  const mine = pieces(shots, fps).map((p) => ({...p, ...(appOk(p.clip) ? {fr: [], i0: 0} : span(p.clip, p.a, p.b))}));
  const others = [];
  for (const d of plan.unique === true ? fs.readdirSync(editsDir) : []) {
    const f = path.join(editsDir, d, 'edit.json');
    if (d === folder || !fs.existsSync(f) || inactive.has(d) || inactive.has(num(d) ?? '-')) continue;
    const e = JSON.parse(fs.readFileSync(f, 'utf8'));
    for (const p of pieces(e.shots ?? [], e.fps ?? 30)) others.push({...p, d, ...span(p.clip, p.a, p.b)});
  }
  const where = (p) => `${(p.at / fps).toFixed(2)}s: ${p.clip}${p.layer ? ` (${p.layer})` : ''} ${p.a.toFixed(2)}-${p.b.toFixed(2)}s`;
  for (const p of mine) {
    const hits = appOk(p.clip) ? [] : others.filter((o) => same(p, o));
    if (hits.length) errors.push(`${where(p)} shows footage already in ${[...new Set(hits.map((o) => num(o.d) ?? o.d))].join(', ')} (${hits[0].clip} ${hits[0].a.toFixed(2)}-${hits[0].b.toFixed(2)}s): every video needs its own footage (plan.unique)`);
  }
  mine.forEach((p, k) => mine.slice(k + 1).forEach((q) => {
    if (q.i === p.i) return; // a layer of the same shot
    if (q.clip === p.clip && Math.abs(q.i - p.i) === 1) return; // the same take in two shots in a row: the jump-cut rule above decides
    if (same(p, q)) errors.push(`${where(q)} repeats the scene at ${where(p)}: each scene once per video`);
  }));
}

// The shot list of every attempt, kept even when the plan is refused, so a fix can see each shot's time.
fs.writeFileSync(path.join(editDir, 'shots-draft.json'), JSON.stringify(shots.map((s) => ({clip: s.clip, line: s.line, from: s.from, dur: s.dur, inSec: s.inSec, outSec: s.outSec, rate: s.rate})), null, 1));
if (errors.length) { console.error(JSON.stringify({errors, warnings}, null, 1)); process.exit(2); }

// 5. Link the media into public/ (hard links, so no copies of big files; copy if that fails).
const pub = path.join(root, 'public', 'broll-edits', folder);
fs.rmSync(pub, {recursive: true, force: true});
fs.mkdirSync(path.join(pub, 'clips'), {recursive: true});
const link = (src, dst) => { try { fs.linkSync(src, dst); } catch { fs.copyFileSync(src, dst); } };
for (const id of new Set([...shots.map((s) => s.clip), ...layerClips])) {
  const c = clips.get(id);
  link(fs.realpathSync(path.join(root, c.file)), path.join(pub, 'clips', `${id}${path.extname(c.file).toLowerCase()}`));
}
if (stickers.length || titleOverlays.length) fs.mkdirSync(path.join(pub, 'stickers'), {recursive: true});
for (const t of titleOverlays) link(path.join(root, 'assets', 'stickers', t.file), path.join(pub, 'stickers', `${t.id}.png`));
for (const st of stickers) link(path.join(root, 'assets', 'stickers', st.file), path.join(pub, 'stickers', `${st.id}.png`));
if (ambience.length) fs.mkdirSync(path.join(pub, 'ambience'), {recursive: true});
for (const x of ambience) if (!fs.existsSync(path.join(root, 'public', x.src))) link(x.srcFile ?? path.join(bedDir, `${x.bed}.mp3`), path.join(root, 'public', x.src));
const media = {};
if (plan.voice) {
  link(path.join(editDir, plan.voice), path.join(pub, plan.voice));
  media.voice = `broll-edits/${folder}/${plan.voice}`;
}

const edit = {width: W, height: H, fps, durationInFrames, ...media, captionY, shots, captions, ...(look ? {look} : {}), ...(stickers.length ? {stickers: stickers.map(({id, file, ...k}) => ({...k, id}))} : {}), ...(ambience.length ? {ambience: ambience.map(({bed, srcFile, ...k}) => k)} : {})};
fs.writeFileSync(path.join(editDir, 'edit.json'), JSON.stringify(edit, null, 1));

// 6. Report: own/AI split and clips already used by other edits (for variety).
const usedElsewhere = {};
for (const d of fs.readdirSync(editsDir)) {
  const f = path.join(editsDir, d, 'edit.json');
  if (d === folder || !fs.existsSync(f)) continue;
  for (const s of JSON.parse(fs.readFileSync(f, 'utf8')).shots ?? []) for (const id of [s.clip, s.phone?.clip, s.split?.clip].filter(Boolean)) (usedElsewhere[id] ??= new Set()).add(d);
}
const secs = (src) => +(shots.filter((s) => (s.source === 'ai') === (src === 'ai')).reduce((x, s) => x + s.dur, 0) / fps).toFixed(1);
console.log(JSON.stringify({
  seconds: +(durationInFrames / fps).toFixed(2), shots: shots.length, captions: captions.length,
  ownSeconds: secs('own'), aiSeconds: secs('ai'),
  firstProduct: (() => { const s = shots.find((x) => x.product); return s ? `${(s.from / fps).toFixed(2)}s ${s.clip}` : 'none'; })(),
  lines: plan.lines.map((l, i) => `${(lineStart[i]).toFixed(2)}s ${l.text.slice(0, 40)}`),
  cuts: shots.map((s) => `${(s.from / fps).toFixed(2)}s ${s.source === 'ai' ? '[AI] ' : ''}${s.product ? '[P] ' : ''}${s.clip} ${s.inSec}-${s.outSec}s${s.rate < 1 ? ` @${s.rate}x` : ''}${s.volume ? ` sfx ${s.volume}` : ''}`),
  ambience: ambience.map((b) => `${(b.from / fps).toFixed(2)}s ${b.bed} for ${(b.dur / fps).toFixed(1)}s at ${b.volume}`),
  stickers: stickers.map((st) => `${(st.from / fps).toFixed(2)}s ${st.id} for ${(st.dur / fps).toFixed(1)}s`),
  usedInOtherEdits: [...new Set([...shots.map((s) => s.clip), ...layerClips])].filter((id) => usedElsewhere[id]).map((id) => `${id}: ${[...usedElsewhere[id]].join(', ')}`),
  layers: shots.filter((s) => s.phone || s.split || s.snapshot).map((s) => `${(s.from / fps).toFixed(2)}s ${s.phone ? 'phone over ' + s.phone.clip : s.split ? 'split with ' + s.split.clip : 'snapshot ' + (s.snapshot.label ?? '')}`),
  look: look ? Object.keys(look).join(', ') : 'none',
  warnings,
}, null, 1));
