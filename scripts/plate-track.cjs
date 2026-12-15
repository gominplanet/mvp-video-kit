// Track a licence plate through a talking-head take, for a takeMask blur that follows it.
// 1. Frames, small and gray (the bundled ffmpeg has no fps filter or rawvideo, so PNGs):
//    ffmpeg -t 26 -i "<take>" -vf scale=360:640 -pix_fmt gray <dir>/%04d.png   (and the same without -pix_fmt for colour)
// 2. node scripts/plate-track.cjs <gray dir> <seedFrame> <cx> <cy> <hw> <hh> <track.json>
//    seed = a frame where the plate is sharp; cx, cy = the plate (plus a little bumper) centre at 360x640; hw, hh = half size.
//    Each frame's score: under ~0.55 the plate is clearly tracked; higher means hidden or partly hidden. Check by eye.
// 3. node scripts/plate-mask.cjs <colour dir> <track.json> '[[from,to],...]' <takemask.json>  -> plan "takeMask".
const sharp = require(process.cwd() + '/node_modules/sharp');
const fs = require('fs'), path = require('path');
const [dir, seedS, cxS, cyS, hwS, hhS, out] = process.argv.slice(2);
(async () => {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
  const frames = [];
  let W, H;
  for (const f of files) { const {data, info} = await sharp(path.join(dir, f)).greyscale().raw().toBuffer({resolveWithObject: true}); W = info.width; H = info.height; frames.push(data); }
  const hw = +hwS, hh = +hhS, N = (2 * hw) * (2 * hh);
  const patch = (fr, cx, cy) => { const p = new Float32Array(N); let k = 0, m = 0; for (let y = cy - hh; y < cy + hh; y++) for (let x = cx - hw; x < cx + hw; x++) { const v = fr[y * W + x]; p[k++] = v; m += v; } m /= N; let sd = 0; for (let i = 0; i < N; i++) { p[i] -= m; sd += p[i] * p[i]; } return {p, sd: Math.sqrt(sd / N)}; };
  const inside = (cx, cy) => cx - hw >= 0 && cx + hw <= W && cy - hh >= 0 && cy + hh <= H;
  const score = (fr, cx, cy, T) => { let m = 0; for (let y = cy - hh; y < cy + hh; y++) for (let x = cx - hw; x < cx + hw; x++) m += fr[y * W + x]; m /= N; let s = 0, k = 0; for (let y = cy - hh; y < cy + hh; y++) for (let x = cx - hw; x < cx + hw; x++) s += Math.abs(fr[y * W + x] - m - T.p[k++]); return s / N / T.sd; };
  const seed = +seedS; const seedT = patch(frames[seed], +cxS, +cyS);
  const res = new Array(frames.length);
  res[seed] = {cx: +cxS, cy: +cyS, s: 0};
  const run = (dirn) => {
    let T = {p: Float32Array.from(seedT.p), sd: seedT.sd}, cx = +cxS, cy = +cyS, lost = 0;
    for (let i = seed + dirn; i >= 0 && i < frames.length; i += dirn) {
      const R = lost ? 60 : 16; let best = 1e9, bx = cx, by = cy;
      const tmpl = lost ? seedT : T;
      for (let y = cy - R; y <= cy + R; y++) for (let x = cx - R; x <= cx + R; x++) { if (!inside(x, y)) continue; const s = score(frames[i], x, y, tmpl); if (s < best) { best = s; bx = x; by = y; } }
      res[i] = {cx: bx, cy: by, s: +best.toFixed(3)};
      if (best < 0.55) { cx = bx; cy = by; lost = 0; const P = patch(frames[i], bx, by); for (let k = 0; k < N; k++) T.p[k] = 0.9 * T.p[k] + 0.1 * P.p[k] * (seedT.sd / (P.sd || 1)); }
      else lost++;
    }
  };
  run(1); run(-1);
  fs.writeFileSync(out, JSON.stringify({W, H, hw, hh, res}));
  const line = res.map((r, i) => i % 15 === 0 ? `${(i / 30).toFixed(1)}:${r.cx},${r.cy},${r.s}` : null).filter(Boolean).join('  ');
  console.log(line);
})();
