// Index a brand's footage so Claude can find the right shots for a script.
//
//   node scripts/broll-index.mjs --dir footage/<brand>/h264 --out footage/<brand>/.index
//
// Clips in an "ai" subfolder count as AI clips (told apart from your own footage in every report); everything else is
// your own footage (its sound is never used in a B-roll edit).
// For every video (any depth, any of mp4 mov m4v mkv webm avi), it:
//   - probes it with Remotion's bundled ffprobe: duration, size as displayed (rotation
//     applied), fps, codec, whether it has sound and how loud (integrated LUFS);
//   - pulls frames with Remotion's bundled ffmpeg, one about every 1.5 s, 4 to 16 per clip;
//   - finds the cuts inside a clip (a long clip that holds several shots) at frame accuracy;
//   - lays the frames out with sharp as a contact sheet with timestamps.
// It writes <out>/sheets/<id>.jpg, batch sheets that put several clips on one image (<out>/batches/),
// <out>/index.json, and CATALOG.md in the folder above <out>.
//
// What each clip shows (summary, tags, usable moments) is written by Claude into
// catalog.json (next to CATALOG.md) after reading the sheets; this script never overwrites it and
// merges it into CATALOG.md. Re-running only processes new or changed files.
//
// Still images (png, jpg, webp) in the folder are indexed too, as "image" entries: the edit can
// hold them with a slow zoom. Files with the same bytes as one seen earlier (the ai folder first,
// then your own footage) are skipped and listed as duplicates, so each clip counts
// once, and a copy of an AI clip always counts as AI.
//
// Clip ids: own footage is named after its path inside the folder (beach/IMG_0042.MOV is
// beach-img-0042); AI clips get "ai-" and the file name without -720p (ai-ribbon-tie).
//
// Usage:
//   node scripts/broll-index.mjs --dir <folder>  index that folder (vertical clips only)
//   node scripts/broll-index.mjs --only all      also make sheets for horizontal and square clips
//
//   node scripts/broll-index.mjs --dir <folder> [--source own|ai] [--out <folder>]
//                                                index one other folder (for tests)
//   node scripts/broll-index.mjs --recut [id-prefix]   find cuts again with the current method for
//                                                clips indexed with an older one, and redo their sheets
//   node scripts/broll-index.mjs --look <id> <t1> <t2> ...   frames of one clip at chosen
//                                                times, for a closer look (.index/look/<id>.jpg)

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import sharp from 'sharp';

const run = promisify(execFile);
const root = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
// --dir <folder>: the footage to index (default footage/). Clips in an "ai" subfolder count as AI clips.
const baseDir = path.resolve(root, opt('dir') ?? 'footage');
const SOURCES = [{dir: path.join(baseDir, 'ai'), source: 'ai'}, {dir: baseDir, source: opt('source') ?? 'own', exclude: ['ai', 'originals']}];
const outDir = path.resolve(root, opt('out') ?? path.join(path.relative(root, baseDir), '.index'));
const catDir = path.dirname(outDir); // catalog.json and CATALOG.md live next to .index
const REJECTED = /-take\d/i;
const ONLY = opt('only') ?? 'vertical'; // vertical | horizontal | square | all
const RECUT = args.includes('--recut') ? (opt('recut')?.startsWith('--') ? '' : opt('recut') ?? '') : null; // id prefix, '' = all
const BIN = path.join(root, 'node_modules/@remotion/compositor-' + process.platform + '-' + process.arch + ({win32: '-msvc', linux: '-gnu'}[process.platform] ?? '') + '');
const env = {...process.env, DYLD_LIBRARY_PATH: BIN};
const ffprobe = (a) => run(path.join(BIN, 'ffprobe' + (process.platform === 'win32' ? '.exe' : '')), a, {env, maxBuffer: 64 << 20});
const ffmpeg = (a, o = {}) => run(path.join(BIN, 'ffmpeg' + (process.platform === 'win32' ? '.exe' : '')), ['-hide_banner', '-nostdin', ...a], {env, maxBuffer: 256 << 20, encoding: 'buffer', ...o});
const EXT = /\.(mp4|mov|m4v|mkv|webm|avi)$/i;
const IMG = /\.(png|jpe?g|webp)$/i;
const POOL = Math.max(2, os.cpus().length - 2); // clips at once; each runs at most 2 one-thread ffmpegs

const pool = async (items, fn, n = POOL) => {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({length: Math.min(n, items.length)}, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  }));
  return out;
};

const walk = (d, exclude = []) => fs.existsSync(d) ? fs.readdirSync(d, {withFileTypes: true}).flatMap((e) => {
  if (e.name.startsWith('.') || (e.isDirectory() && exclude.some((x) => x.toLowerCase() === e.name.toLowerCase()))) return [];
  const p = path.join(d, e.name);
  return e.isDirectory() ? walk(p) : EXT.test(e.name) || IMG.test(e.name) ? [p] : [];
}) : [];

const slug = (s) => s.toLowerCase().replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'clip';
const fmtT = (t) => (t < 60 ? `${t.toFixed(1)}s` : `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

async function probe(file) {
  const {stdout} = await ffprobe(['-v', 'error', '-show_entries',
    'stream=index,codec_type,codec_name,width,height,avg_frame_rate,r_frame_rate,nb_frames:stream_side_data=rotation:stream_tags=rotate:format=duration:format_tags=creation_time',
    '-of', 'json', file]);
  const j = JSON.parse(stdout);
  const v = j.streams.find((s) => s.codec_type === 'video');
  const a = j.streams.find((s) => s.codec_type === 'audio');
  if (!v) throw new Error('no video stream');
  const rot = Math.abs(Number(v.side_data_list?.find((s) => s.rotation !== undefined)?.rotation ?? v.tags?.rotate ?? 0)) % 180;
  const [w, h] = rot === 90 ? [v.height, v.width] : [v.width, v.height];
  const fr = (r) => { const [n, d] = String(r).split('/').map(Number); return d ? n / d : 0; };
  // Frames per second of the decoded frames, used to turn frame numbers into seconds. Some iPhone clips
  // report an avg_frame_rate far from their real, even 60 fps; count frames instead.
  const counted = Number(v.nb_frames) > 0 && Number(j.format.duration) > 0 ? Number(v.nb_frames) / Number(j.format.duration) : 0;
  const avg = counted && Math.abs(counted - fr(v.avg_frame_rate)) > counted * 0.1 ? counted : fr(v.avg_frame_rate);
  return {
    duration: +Number(j.format.duration).toFixed(3), width: w, height: h,
    orientation: w > h * 1.05 ? 'horizontal' : h > w * 1.05 ? 'vertical' : 'square',
    fps: +(fr(v.r_frame_rate) > 0 && fr(v.r_frame_rate) <= 120 ? fr(v.r_frame_rate) : fr(v.avg_frame_rate)).toFixed(3), avgFps: avg > 0 ? +avg.toFixed(3) : undefined, codec: v.codec_name,
    audio: a ? a.codec_name : null, created: j.format.tags?.creation_time ?? null,
  };
}

// Integrated loudness of the clip's own sound: about -70 or lower is silence.
async function loudness(file) {
  try {
    const {stderr} = await ffmpeg(['-threads', '1', '-i', file, '-vn', '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], {encoding: 'utf8'});
    const m = stderr.match(/"input_i"\s*:\s*"([-\d.inf]+)"/);
    return m ? (m[1].includes('inf') ? -99 : +m[1]) : null;
  } catch { return null; }
}

// Fast seek first; if that gives nothing (odd timestamps), decode up to the time instead.
async function grab(file, t, width) {
  const tail = ['-frames:v', '1', '-vf', `scale=${width}:-2`, '-f', 'image2pipe', '-vcodec', 'png', '-'];
  const fast = (await ffmpeg(['-v', 'error', '-threads', '1', '-ss', t.toFixed(3), '-i', file, ...tail])).stdout;
  if (fast.length) return fast;
  const slow = (await ffmpeg(['-v', 'error', '-threads', '1', '-i', file, '-ss', t.toFixed(3), ...tail])).stdout;
  if (!slow.length) throw new Error(`no frame at ${t}s`);
  return slow;
}

// Cuts at frame accuracy.
// Every frame is decoded at 48x80. A candidate is a frame whose difference from the one before (mean
// pixel change at 24x40, plus a 64-bin colour histogram) stands well above the 12 frames around it;
// it is a cut when the picture's edges change too (edge-map correlation under 0.5), and a lighting
// change (party lights, a strobe, a colour wash) when they don't. Times are the first frame of the
// new scene. A piece of a few frames between two cuts is a flash; the build keeps shots out of it.
const CUTS_V = 3;
const CW = 48, CH = 80, N = CW * CH * 3, w = 24, h = 40, n2 = w * h * 3;
function analyseCuts(buf, rate) {
  const W = CW, H = CH;
  const n = Math.floor(buf.length / N);
  const small = (i) => { const o = i * N, s = new Float64Array(n2); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) { const a = o + ((2 * y) * W + 2 * x) * 3 + c; s[(y * w + x) * 3 + c] = (buf[a] + buf[a + 3] + buf[a + W * 3] + buf[a + W * 3 + 3]) / 4; } return s; };
  const hist = (s) => { const t = new Float64Array(64); for (let i = 0; i < n2; i += 3) t[(s[i] >> 6) * 16 + (s[i + 1] >> 6) * 4 + (s[i + 2] >> 6)]++; return t; };
  const edges = (i) => { const o = i * N, L = new Float64Array(W * H), g = new Float64Array(W * H); for (let k = 0; k < W * H; k++) L[k] = 0.299 * buf[o + k * 3] + 0.587 * buf[o + k * 3 + 1] + 0.114 * buf[o + k * 3 + 2]; for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const k = y * W + x; g[k] = Math.hypot(L[k + 1] - L[k - 1], L[k + W] - L[k - W]); } return g; };
  const ecorr = (i) => { const a = edges(i - 1), b = edges(i); let ma = 0, mb = 0; for (let k = 0; k < a.length; k++) { ma += a[k]; mb += b[k]; } ma = ma / a.length || 1; mb = mb / b.length || 1; let sab = 0, sa = 0, sb = 0; for (let k = 0; k < a.length; k++) { const x = a[k] / ma - 1, y = b[k] / mb - 1; sab += x * y; sa += x * x; sb += y * y; } return sab / Math.sqrt(sa * sb + 1e-9); };
  let prev = small(0), prevH = hist(prev); const d = [0], hd = [0];
  for (let i = 1; i < n; i++) { const cur = small(i), curH = hist(cur); let s = 0; for (let k = 0; k < n2; k++) s += Math.abs(cur[k] - prev[k]); d.push(s / n2); let t = 0; for (let k = 0; k < 64; k++) t += Math.abs(curH[k] - prevH[k]); hd.push(t / (w * h * 2)); prev = cur; prevH = curH; }
  const cuts = [], light = [];
  for (let i = 1; i < n; i++) {
    const win = []; for (let j = Math.max(1, i - 6); j <= Math.min(n - 1, i + 6); j++) if (j !== i) win.push(d[j]);
    win.sort((x, y) => x - y);
    const score = d[i] / Math.max(2.5, win[Math.floor(win.length / 2)] ?? 0);
    if ((d[i] > 22 && score > 3.2) || (hd[i] > 0.45 && d[i] > 12 && score > 2.2)) {
      const e = ecorr(i), t = +(i / rate).toFixed(3);
      (e < 0.5 ? cuts : light).push(t); // a lighting change keeps the picture's edges; a cut does not
    }
  }
  return {frames: n, cuts, light};
}
async function findCuts(file, duration, fps) {
  if (duration < 0.5) return [];
  const buf = (await ffmpeg(['-v', 'error', '-threads', '2', '-i', file, '-an', '-vf', `scale=${CW}:${CH}:flags=area,format=rgb24`,
    '-fps_mode', 'passthrough', '-f', 'image2pipe', '-vcodec', 'rawvideo', '-'], {maxBuffer: 1536 << 20})).stdout;
  return analyseCuts(buf, fps || Math.floor(buf.length / N) / duration).cuts;
}

// Unsteady camera.
// Every frame at 96x160 grey: motion (4x4-block change from the frame before) and sharpness (edge
// strength). Unsteady = a motion spike well above the calmer side of the 3 s around it (a jerk, a whip,
// the start of a swing), sharpness under 62 % of that stretch's best (focus lost, motion blur), or the
// camera moving while the picture softens (drifting off the subject). Stored as [start, end] seconds;
// the build ends a shot before one, like a cut.
const STEADY_V = 1;
const smooth = (v, k) => { const o = new Float64Array(v.length); for (let i = 0; i < v.length; i++) { let s = 0, c = 0; for (let j = Math.max(0, i - k); j <= Math.min(v.length - 1, i + k); j++) { s += v[j]; c++; } o[i] = s / c; } return o; };
function analyseSteady(buf, fps, cuts = []) {
  const W = 96, H = 160, N = W * H;
  const n = Math.floor(buf.length / N); if (n < 8) return [];
  const m = new Float64Array(n), s = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let e = 0; const o = i * N; for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const k = o + y * W + x; e += Math.abs(buf[k + 1] - buf[k - 1]) + Math.abs(buf[k + W] - buf[k - W]); } s[i] = e / ((W - 2) * (H - 2));
    if (!i) continue; let d = 0, c = 0; const p = (i - 1) * N;
    for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) { let a = 0, b = 0; for (let yy = 0; yy < 4; yy++) for (let xx = 0; xx < 4; xx++) { a += buf[o + (y + yy) * W + x + xx]; b += buf[p + (y + yy) * W + x + xx]; } d += Math.abs(a - b) / 16; c++; } m[i] = d / c;
  }
  m[0] = m[1] ?? 0;
  const m3 = smooth(m, Math.max(1, Math.round(fps * 0.05))), s5 = smooth(s, Math.max(1, Math.round(fps * 0.1)));
  const R = Math.round(fps * 1.5), cutF = cuts.map((t) => Math.round(t * fps));
  const bad = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (cutF.some((f) => Math.abs(f - i) <= 2)) continue; // a cut is not a camera move
    const lo = Math.max(0, i - R), hi = Math.min(n - 1, i + R);
    // stay inside this scene: don't let the window cross a cut
    let a = lo, b = hi; for (const f of cutF) { if (f <= i && f > a) a = f; if (f > i && f <= b) b = f - 1; }
    const wm = Array.from(m3.slice(a, b + 1)).sort((x, y) => x - y), ws = Array.from(s5.slice(a, b + 1)).sort((x, y) => x - y);
    const med = (x, y) => { if (y < x) return Infinity; const v = Array.from(m3.slice(x, y + 1)).sort((p, q) => p - q); return v[Math.floor(v.length / 2)]; };
    const medM = Math.min(med(a, i - 2), med(i + 2, b), wm[Math.floor(wm.length / 2)]), p90S = ws[Math.floor(ws.length * 0.9)];
    if ((m3[i] > 2.2 && m3[i] > 3.5 * Math.max(0.35, medM)) || (p90S > 3 && s5[i] < 0.62 * p90S) || (m3[i] > 1.0 && m3[i] > 2.5 * Math.max(0.35, medM) && s5[i] < 0.8 * p90S)) bad[i] = 1;
  }
  const out = []; let st = -1;
  for (let i = 0; i <= n; i++) { if (i < n && bad[i]) { if (st < 0) st = i; } else if (st >= 0) { out.push([st, i - 1]); st = -1; } }
  const merged = [];
  for (const [a, b] of out) { const t0 = Math.max(0, a / fps - 0.06), t1 = b / fps + 0.06; if (merged.length && t0 - merged.at(-1)[1] < 0.2) merged.at(-1)[1] = t1; else merged.push([t0, t1]); }
  return merged.map(([a, b]) => [+a.toFixed(2), +b.toFixed(2)]);
}
async function findUnsteady(file, fps, cuts) {
  const buf = (await ffmpeg(['-v', 'error', '-threads', '2', '-i', file, '-an', '-vf', 'scale=96:160:flags=area,format=gray',
    '-fps_mode', 'passthrough', '-f', 'image2pipe', '-vcodec', 'rawvideo', '-'], {maxBuffer: 2047 << 20})).stdout;
  return analyseSteady(buf, fps || 30, cuts);
}

function frameTimes(duration, cuts) {
  const n = Math.max(4, Math.min(16, Math.round(duration / 1.5)));
  const t = Array.from({length: n}, (_, i) => +(duration * (i + 0.5) / n).toFixed(2));
  // Make sure every shot inside the clip gets at least one frame.
  const bounds = [0, ...cuts, duration];
  for (let i = 0; i + 1 < bounds.length; i++) {
    const [a, b] = [bounds[i], bounds[i + 1]];
    if (!t.some((x) => x > a && x < b)) t.push(+((a + b) / 2).toFixed(2));
  }
  return t.sort((a, b) => a - b).slice(0, 20);
}

// One contact sheet: a header line, then the frames in rows, each stamped with its time.
async function sheet(file, info, times, outFile, title) {
  const vertical = info.height >= info.width;
  const tw = vertical ? 150 : 300;
  const th = Math.round(tw * info.height / info.width);
  const perRow = vertical ? 8 : 4;
  const gap = 6, head = 34;
  const frames = await pool(times, async (t) => {
    try { return await sharp(await grab(file, t, tw * 2)).resize(tw, th, {fit: 'cover'}).toBuffer(); } catch { return null; }
  }, 2);
  const cols = Math.min(perRow, times.length);
  const rows = Math.ceil(times.length / perRow);
  const W = Math.max(cols * (tw + gap) + gap, 620), H = head + rows * (th + gap) + gap;
  const layers = [{input: Buffer.from(`<svg width="${W}" height="${head}" xmlns="http://www.w3.org/2000/svg"><text x="${gap}" y="23" font-family="Helvetica, Arial, sans-serif" font-size="17" font-weight="700" fill="#fff">${esc(title)}</text></svg>`), left: 0, top: 0}];
  frames.forEach((buf, i) => {
    const left = gap + (i % perRow) * (tw + gap), top = head + Math.floor(i / perRow) * (th + gap);
    if (buf) layers.push({input: buf, left, top});
    layers.push({input: Buffer.from(`<svg width="64" height="22" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="22" rx="4" fill="#000" fill-opacity="0.72"/><text x="6" y="16" font-family="Helvetica, Arial, sans-serif" font-size="14" font-weight="700" fill="#ffd400">${fmtT(times[i])}</text></svg>`), left: left + 3, top: top + th - 25});
  });
  await sharp({create: {width: W, height: H, channels: 3, background: '#1c1c1c'}}).composite(layers).jpeg({quality: 82}).toFile(outFile);
  return {width: W, height: H};
}

// Batch sheets: several clip sheets stacked on one image, at most 1560 px on each side.
async function batches(entries) {
  const bdir = path.join(outDir, 'batches');
  fs.rmSync(bdir, {recursive: true, force: true});
  fs.mkdirSync(bdir, {recursive: true});
  const groups = [];
  let cur = [], h = 0;
  for (const e of entries) {
    const scale = Math.min(1, 1560 / e.sheetSize.width);
    const eh = Math.round(e.sheetSize.height * scale) + 8;
    if (cur.length && (h + eh > 1560 || cur.length >= 5)) { groups.push(cur); cur = []; h = 0; }
    cur.push({e, scale, eh});
    h += eh;
  }
  if (cur.length) groups.push(cur);
  const list = [];
  for (const [gi, g] of groups.entries()) {
    const W = Math.max(...g.map((x) => Math.round(x.e.sheetSize.width * x.scale)));
    const H = g.reduce((s, x) => s + x.eh, 0);
    let top = 0;
    const layers = [];
    for (const x of g) {
      const buf = await sharp(path.join(outDir, x.e.sheet)).resize(Math.round(x.e.sheetSize.width * x.scale)).toBuffer();
      layers.push({input: buf, left: 0, top});
      top += x.eh;
    }
    const name = `batch-${String(gi + 1).padStart(3, '0')}.jpg`;
    await sharp({create: {width: W, height: H, channels: 3, background: '#444'}}).composite(layers).jpeg({quality: 85}).toFile(path.join(bdir, name));
    list.push({batch: `batches/${name}`, clips: g.map((x) => x.e.id)});
  }
  fs.writeFileSync(path.join(outDir, 'batches.json'), JSON.stringify(list, null, 1));
  return list;
}

function writeCatalogMd(entries) {
  const catFile = path.join(catDir, 'catalog.json');
  const cat = fs.existsSync(catFile) ? JSON.parse(fs.readFileSync(catFile, 'utf8')) : {};
  const lines = [`# B-roll catalog`, ``, `${entries.length} clips, ${fmtT(entries.reduce((s, e) => s + e.duration, 0))} in all. Made by scripts/broll-index.mjs; descriptions in catalog.json.`, ``];
  const byFolder = {};
  for (const e of entries.filter((x) => x.sheet)) (byFolder[`${e.source === 'ai' ? 'AI clips (Higgsfield)' : 'Own footage'}: ${path.dirname(e.file)}`] ??= []).push(e);
  for (const [folder, list] of Object.entries(byFolder)) {
    lines.push(`## ${folder}`, '');
    for (const e of list) {
      const c = cat[e.id];
      const meta = e.kind === 'image' ? `still image, ${e.width}x${e.height}` : `${fmtT(e.duration)}, ${e.width}x${e.height} ${e.orientation}, ${e.fps} fps${e.audio ? `, sound ${e.lufs ?? '?'} LUFS` : ', no sound'}${e.cuts.length ? `, cuts at ${e.cuts.map(fmtT).join(' ')}` : ''}`;
      lines.push(`- **${e.id}** (${path.basename(e.file)}) ${meta}`);
      if (c) {
        lines.push(`  ${c.summary}`);
        if (c.tags?.length) lines.push(`  Tags: ${c.tags.join(', ')}`);
        if (c.best) lines.push(`  Best part: ${c.best}`);
        if (c.avoid) lines.push(`  Watch out: ${c.avoid}`);
        if (c.product) lines.push(`  PRODUCT (${c.product}): never before 16 s in an edit`);
      } else lines.push(`  (not described yet)`);
    }
    lines.push('');
  }
  const skipped = entries.filter((x) => !x.sheet);
  if (skipped.length) {
    lines.push(`## Not used (${skipped.length}): ${[...new Set(skipped.map((x) => x.skipped))].join(', ')} clips, listed without sheets`, '');
    for (const e of skipped) lines.push(`- ${e.id} (${path.basename(e.file)}) ${e.kind === 'image' ? 'still image' : fmtT(e.duration)}, ${e.width}x${e.height} ${e.orientation}`);
    lines.push('');
  }
  fs.writeFileSync(path.join(catDir, 'CATALOG.md'), lines.join('\n'));
  return Object.keys(cat).length;
}

async function look(id, times) {
  const idx = JSON.parse(fs.readFileSync(path.join(outDir, 'index.json'), 'utf8'));
  const e = idx.clips.find((c) => c.id === id);
  if (!e) throw new Error(`no clip ${id}`);
  fs.mkdirSync(path.join(outDir, 'look'), {recursive: true});
  const out = path.join(outDir, 'look', `${id}.jpg`);
  await sheet(path.join(root, e.file), e, times.map(Number), out, `${id}  (closer look)`);
  console.log(out);
}

async function main() {
  if (args[0] === '--look') return look(args[1], args.slice(2));
  fs.mkdirSync(path.join(outDir, 'sheets'), {recursive: true});
  const idxFile = path.join(outDir, 'index.json');
  const old = fs.existsSync(idxFile) ? JSON.parse(fs.readFileSync(idxFile, 'utf8')).clips : [];
  const oldByFile = new Map(old.map((c) => [c.file, c]));
  const files = SOURCES.flatMap(({dir, source, exclude}) => walk(dir, exclude).sort()
    .filter((abs) => !(source === 'ai' && REJECTED.test(path.basename(abs))))
    .map((abs) => ({abs, source, inSource: path.relative(dir, abs).replaceAll('\\', '/')})));
  const head = (f) => { const fd = fs.openSync(f, 'r'); const b = Buffer.alloc(1 << 20); const n = fs.readSync(fd, b, 0, b.length, 0); fs.closeSync(fd); return b.subarray(0, n); };
  // Same bytes as a file seen earlier (sources are in priority order): skip as a duplicate.
  const seenBySize = new Map();
  const duplicates = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const size = fs.statSync(f.abs).size;
    const twin = (seenBySize.get(size) ?? []).find((a) => head(a).equals(head(f.abs)));
    if (twin) { duplicates.push(`${path.relative(root, f.abs)} = ${path.relative(root, twin)}`); files.splice(i--, 1); continue; }
    if (!seenBySize.has(size)) seenBySize.set(size, []);
    seenBySize.get(size).push(f.abs);
  }
  // Ids: a file keeps its id; a new file gets one from its name, and may take over the id of
  // a file that is gone (an AI clip moved into broll/AI keeps its id and its description).
  const baseId = ({source, inSource}) => source === 'ai'
    ? `ai-${slug(path.basename(inSource).replace(/-(720|1080|2160)p(?=\.)/i, ''))}`
    : slug(inSource.replace(/[\\/]/g, '-'));
  const used = new Set(files.map((f) => oldByFile.get(path.relative(root, f.abs))?.id).filter(Boolean));
  const jobs = files.map((f) => {
    const file = path.relative(root, f.abs).replaceAll('\\', '/');
    const st = fs.statSync(f.abs);
    const prev = oldByFile.get(file);
    let id = prev?.id;
    if (!id) { const base = baseId(f); id = base; let n = 2; while (used.has(id)) id = `${base}-${n++}`; used.add(id); }
    return {abs: f.abs, file, source: f.source, id, size: st.size, mtime: Math.round(st.mtimeMs), prev};
  });
  let done = 0, fresh = 0;
  const failed = [];
  const finished = new Map();
  const checkpoint = () => {
    const merged = jobs.map((j) => finished.get(j.file) ?? (j.prev && j.prev.size === j.size && j.prev.mtime === j.mtime ? j.prev : null)).filter(Boolean);
    fs.writeFileSync(idxFile, JSON.stringify({partial: true, clips: merged}, null, 1));
  };
  const entries = (await pool(jobs, async (j) => {
    const r = await work(j);
    if (r) finished.set(j.file, r);
    if (finished.size % 15 === 0) checkpoint();
    return r;
  })).filter(Boolean);
  async function work(j) {
    const wanted = (o) => ONLY === 'all' || o === ONLY;
    const recut = RECUT !== null && j.prev?.sheet && j.prev.kind !== 'image' && j.prev.cutsV !== CUTS_V && j.id.startsWith(RECUT);
    if (!recut && j.prev && j.prev.size === j.size && j.prev.mtime === j.mtime && (j.prev.sheet ? fs.existsSync(path.join(outDir, j.prev.sheet)) : !wanted(j.prev.orientation))) { done++; return j.prev; }
    const skip = (info) => ({id: j.id, source: j.source, kind: info.kind ?? 'video', file: j.file, size: j.size, mtime: j.mtime, ...info, lufs: null, cuts: [], frames: [], sheet: null, skipped: info.orientation});
    try {
      if (IMG.test(j.abs)) {
        const m = await sharp(j.abs).metadata();
        const info = {kind: 'image', duration: 0, width: m.width, height: m.height, orientation: m.width > m.height * 1.05 ? 'horizontal' : m.height > m.width * 1.05 ? 'vertical' : 'square', fps: 0, codec: m.format, audio: null, created: null};
        if (!wanted(info.orientation)) { done++; return skip(info); }
        const sheetRel = `sheets/${j.id}.jpg`;
        const w = m.width >= m.height ? 600 : Math.round(420 * m.width / m.height);
        const img = await sharp(j.abs).resize({width: w}).toBuffer();
        const ih = (await sharp(img).metadata()).height;
        const title = `[OWN] ${j.id}  ·  still image  ·  ${m.width}x${m.height}`;
        const W = Math.max(w + 12, 620), H = ih + 34 + 6;
        await sharp({create: {width: W, height: H, channels: 3, background: '#1c1c1c'}}).composite([
          {input: Buffer.from(`<svg width="${W}" height="34" xmlns="http://www.w3.org/2000/svg"><text x="6" y="23" font-family="Helvetica, Arial, sans-serif" font-size="17" font-weight="700" fill="#fff">${esc(title)}</text></svg>`), left: 0, top: 0},
          {input: img, left: 6, top: 34}]).jpeg({quality: 82}).toFile(path.join(outDir, sheetRel));
        fresh++;
        return {id: j.id, source: j.source, file: j.file, size: j.size, mtime: j.mtime, ...info, lufs: null, cuts: [], frames: [], sheet: sheetRel, sheetSize: {width: W, height: H}};
      }
      const info = await probe(j.abs);
      if (!wanted(info.orientation)) { done++; return skip(info); }
      const [lufs, cuts] = await Promise.all([info.audio ? loudness(j.abs) : null, findCuts(j.abs, info.duration, info.avgFps ?? info.fps)]);
      const unsteady = await findUnsteady(j.abs, info.avgFps ?? info.fps, cuts);
      const times = frameTimes(info.duration, cuts);
      const sheetRel = `sheets/${j.id}.jpg`;
      const title = `${j.source === 'ai' ? '[AI] ' : '[OWN] '}${j.id}  ·  ${fmtT(info.duration)}  ·  ${info.width}x${info.height}  ·  ${info.audio ? `sound ${lufs ?? '?'} LUFS` : 'no sound'}${cuts.length ? `  ·  cuts ${cuts.map(fmtT).join(' ')}` : ''}`;
      const sheetSize = await sheet(j.abs, info, times, path.join(outDir, sheetRel), title);
      fresh++;
      process.stderr.write(`\r${done + fresh}/${jobs.length} ${j.file.slice(0, 60).padEnd(60)}`);
      return {id: j.id, source: j.source, kind: 'video', file: j.file, size: j.size, mtime: j.mtime, ...info, lufs, cuts, cutsV: CUTS_V, unsteady, steadyV: STEADY_V, frames: times, sheet: sheetRel, sheetSize};
    } catch (err) {
      failed.push(`${j.file}: ${String(err.message).split('\n')[0]}`);
      return null;
    }
  }
  process.stderr.write('\n');
  // Drop sheets of files that are gone.
  const keep = new Set(entries.filter((e) => e.sheet).map((e) => path.basename(e.sheet)));
  for (const f of fs.readdirSync(path.join(outDir, 'sheets'))) if (!keep.has(f)) fs.rmSync(path.join(outDir, 'sheets', f));
  fs.writeFileSync(idxFile, JSON.stringify({sources: SOURCES.map((x) => ({dir: path.relative(root, x.dir).replaceAll('\\', '/'), source: x.source})), indexed: new Date().toISOString(), clips: entries}, null, 1));
  const b = await batches(entries.filter((e) => e.sheet));
  const described = writeCatalogMd(entries);
  console.log(JSON.stringify({clips: entries.length, sheeted: entries.filter((e) => e.sheet).length, skipped: entries.filter((e) => !e.sheet).length, new: fresh, unchanged: done, failed, duplicates, batches: b.length, described,
    seconds: +entries.reduce((s, e) => s + e.duration, 0).toFixed(1),
    orientation: entries.reduce((m, e) => ({...m, [e.orientation]: (m[e.orientation] ?? 0) + 1}), {})}, null, 1));
}

main().catch((e) => { console.error(e); process.exit(1); });
