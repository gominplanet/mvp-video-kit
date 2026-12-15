// Plate blur boxes for th-plan "takeMask": follow the plate-track.cjs track inside the given stretches
// (in seconds, picked by eye: only where the plate shows), and stop each box at the speaker's face, so it never sits on
// a cheek as the plate slides behind it. Assumes the face is to the LEFT of the plate (as in 207); flip the scan otherwise.
// usage: node scripts/plate-mask.cjs <colour PNG dir, 360x640> <track.json> '[[0,4.43],[5.25,8.6]]' <takemask.json>
const sharp = require(process.cwd() + '/node_modules/sharp'); const fs = require('fs'), path = require('path');
const [dir, trackF, winS, out] = process.argv.slice(2);
const tr = JSON.parse(fs.readFileSync(trackF)).res; const files = fs.readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
const W = 7.4, H = 3.0; // % of the frame
const windows = JSON.parse(winS);
const skin = (r, g, b) => r > 110 && r - g > 22 && r - b > 32 && r < 252;
(async () => {
  const masks = [];
  for (const [a, b] of windows) {
    const rows = [];
    for (let f = Math.round(a * 30); f <= Math.round(b * 30); f++) {
      const {data, info} = await sharp(path.join(dir, files[f])).removeAlpha().raw().toBuffer({resolveWithObject: true});
      const w0 = info.width, h0 = info.height; const px = (x, y) => { const i = (y * w0 + x) * 3; return [data[i], data[i + 1], data[i + 2]]; };
      const sm = [tr[Math.max(0, f - 1)], tr[f], tr[f + 1]]; const cx = sm.reduce((s, p) => s + p.cx, 0) / 3, cy = sm.reduce((s, p) => s + p.cy, 0) / 3;
      const hw = W / 100 * w0 / 2, hh = H / 100 * h0 / 2; let L = cx - hw * 1.7; const R = cx + hw; // reach left to the face; skin trims it
      let edge = -1;
      // the plate's own rows only; only skin joined to the face (a run starting at the box's left edge); the plate's own red emblem must not count
      for (let y = Math.round(cy) - 3; y <= Math.round(cy) + 4; y++) { if (y < 0 || y >= h0) continue; let x = Math.max(0, Math.floor(L) - 2); if (!skin(...px(x, y))) continue; while (x + 1 < w0 && x + 1 <= Math.ceil(R) && skin(...px(x + 1, y))) x++; edge = Math.max(edge, x); }
      if (edge >= L) L = edge + 2;
      const wPx = Math.max(0, R - L);
      rows.push({t: f / 30, x: L / w0 * 100, y: (cy - hh) / h0 * 100, w: wPx < 4 ? 0 : wPx / w0 * 100});
    }
    // smooth the left edge a little so the box doesn't flicker
    const sm = rows.map((r, i) => { const n = rows.slice(Math.max(0, i - 1), i + 2); const right = n.reduce((s, q) => s + q.x + q.w, 0) / n.length; const left = n.reduce((s, q) => s + q.x, 0) / n.length; return {...r, x: left, w: r.w === 0 ? 0 : Math.max(0, right - left)}; });
    const track = sm.map((r) => [+r.t.toFixed(3), +r.x.toFixed(2), +r.y.toFixed(2), +r.w.toFixed(2)]);
    masks.push({x: track[0][1], y: track[0][2], w: W, h: H, from: a, to: b, tone: 'dark', track});
    console.log(a, b, 'clipped frames:', sm.filter((r) => r.w > 0 && r.w < W - 0.2).length, 'hidden:', sm.filter((r) => r.w === 0).length, 'of', sm.length);
  }
  fs.writeFileSync(out, JSON.stringify(masks));
})();
