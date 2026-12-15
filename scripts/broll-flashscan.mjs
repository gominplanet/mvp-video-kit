// Flash scan of a rendered B-roll video. Every frame is checked with the same cut test as broll-index.mjs; any
// piece shorter than 8 frames between two picture changes is listed, as are cuts the edit did not plan.
// Look at each one (scripts/broll-preview.mjs or a frame grab): fast pans, strobes and party lights
// can be false alarms; a frame of another scene is not.
// Usage: node scripts/broll-flashscan.mjs renders/<folder>-4k.mp4 edits/<folder>/edit.json
import {spawn} from 'node:child_process';
import fs from 'node:fs';
const B = 'node_modules/@remotion/compositor-' + process.platform + '-' + process.arch + ({win32: '-msvc', linux: '-gnu'}[process.platform] ?? '') + '';
const W = 48, H = 80, N = W * H * 3, w = 24, h = 40, n2 = w * h * 3;
function analyse(buf, rate) {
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
const [file, editFile] = process.argv.slice(2);
const edit = JSON.parse(fs.readFileSync(editFile, 'utf8'));
const buf = await new Promise((res, rej) => { const p = spawn(B + '/ffmpeg', ['-nostdin', '-v', 'error', '-threads', '4', '-i', file, '-an', '-vf', 'scale=48:80:flags=area,format=rgb24', '-c:v', 'rawvideo', '-f', 'image2pipe', 'pipe:1'], {env: {...process.env, DYLD_LIBRARY_PATH: B}, stdio: ['ignore', 'pipe', 'ignore']}); const c = []; p.stdout.on('data', (d) => c.push(d)); p.on('close', () => res(Buffer.concat(c))); });
const fps = edit.fps ?? 30, MIN = 8;
const r = analyse(buf, fps);
const planned = edit.shots.map((s) => s.from / fps);
const freezes = edit.shots.filter((s) => s.freeze != null).map((s) => (s.from + s.freeze) / fps);
const ev = [...r.cuts.map((t) => ({t, k: 'cut'})), ...r.light.map((t) => ({t, k: 'light'}))].sort((a, b) => a.t - b.t);
const near = (t, L, tol = 0.05) => L.some((x) => Math.abs(x - t) <= tol);
const flags = [];
for (let i = 0; i + 1 < ev.length; i++) {
  const a = ev[i], b = ev[i + 1], len = Math.round((b.t - a.t) * fps);
  if (len >= MIN) continue;
  if (near(a.t, freezes, 0.4) || near(b.t, freezes, 0.4)) continue; // the planned white flash on a freeze
  flags.push({from: +a.t.toFixed(3), to: +b.t.toFixed(3), frames: len, kinds: a.k + '/' + b.k, plannedCut: near(a.t, planned) || near(b.t, planned)});
}
const unplanned = r.cuts.filter((t) => !near(t, planned, 0.07) && !near(t, freezes, 0.4));
console.log(JSON.stringify({file: file.split('/').pop(), frames: r.frames, cuts: r.cuts.length, planned: planned.length, flashes: flags, unplannedCuts: unplanned}));
