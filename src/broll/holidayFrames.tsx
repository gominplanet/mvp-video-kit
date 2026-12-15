// Holiday frames for app recordings: the same app-on-screen inserts, dressed for the holidays. The recording itself is never
// changed: only the phone's surroundings are. Used as a shot's "frame", like the kit frames in kit.tsx:
//   xmas-ornament   the phone hangs from a pine garland on a ribbon and swings like an ornament
//   xmas-lights     a string of lights wrapped around the phone, twinkling, with snow
//   xmas-candy      a candy-cane case on a Christmas-sweater knit
//   xmas-unwrap     a wrapped gift tears open and the phone comes out
//   xmas-stocking   the phone rises out of a knitted stocking; the label is embroidered on the cuff
// frameLabel: a short feature name (a gift tag; on the stocking, embroidery). frameColor: "#main,#second".
// Everything that matters sits inside the centred 4:5 area (y 285-1635 of 1920).
import React, {useMemo} from 'react';
import {AbsoluteFill, Easing, interpolate, random, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {BowSvg, FONTS, useKit, type FrameProps} from './kit';

const C = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const two = (c: string | undefined, d: string) => { const [a, b] = (c ?? d).split(','); return [a, b ?? a]; };
const uid = (s: string) => s.replace(/[^a-zA-Z0-9]/g, '');

// The phone: same body as the kit's iPhone, so the holiday frames and the usual ones read as one phone.
const bezel = (w: number) => w * 0.03;
const phoneH = (w: number, aspect?: number) => w / (aspect ?? 0.4615) + bezel(w) * 2;
const Phone: React.FC<{w: number; aspect?: number; children: React.ReactNode}> = ({w, aspect, children}) => (
  <div style={{width: w + bezel(w) * 2, height: phoneH(w, aspect), borderRadius: w * 0.12, background: '#0d0d0f', padding: bezel(w), boxSizing: 'border-box', boxShadow: '0 40px 80px rgba(0,0,0,0.5), inset 0 0 0 3px #2a2a2e'}}>
    <div style={{position: 'relative', width: '100%', height: '100%', borderRadius: w * 0.095, overflow: 'hidden', background: '#000'}}>{children}</div>
  </div>
);

// Out-of-focus tree lights on a dark colour, or the take itself, darkened and blurred.
const Bokeh: React.FC<{under?: React.ReactNode; c1: string; c2: string; seed: string}> = ({under, c1, c2, seed}) => {
  const f = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const cols = ['#ffd27a', '#ffb347', '#fff1c9', '#ff7a6b', '#9be7a8'];
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: `radial-gradient(circle at 50% 38%, ${c1}, ${c2} 78%)`}}>
      {under ? <AbsoluteFill style={{filter: 'blur(14px) brightness(0.5) saturate(1.15)', transform: 'scale(1.06)'}}>{under}</AbsoluteFill> : null}
      {Array.from({length: 34}, (_, i) => {
        const s = width * (0.05 + random(`${seed}s${i}`) * 0.11), tw = 0.5 + 0.5 * Math.sin(f / 14 + random(`${seed}p${i}`) * 6.28);
        return <div key={i} style={{position: 'absolute', left: random(`${seed}x${i}`) * width - s / 2, top: random(`${seed}y${i}`) * height - s / 2 + Math.sin(f / 50 + i) * 8, width: s, height: s, borderRadius: '50%',
          background: `radial-gradient(circle, ${cols[i % cols.length]} 0%, ${cols[i % cols.length]} 55%, transparent 72%)`, opacity: (under ? 0.12 : 0.16) + tw * 0.22, filter: `blur(${width * 0.004}px)`}} />;
      })}
    </AbsoluteFill>
  );
};

const Flakes: React.FC<{n: number; seed: string; front?: boolean}> = ({n, seed, front}) => {
  const f = useCurrentFrame();
  const {width, height, fps} = useVideoConfig();
  const t = f / fps;
  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      {Array.from({length: n}, (_, i) => {
        const z = random(`${seed}z${i}`), s = width * ((front ? 0.008 : 0.005) + z * 0.011), v = height * (0.05 + z * 0.1);
        const y = ((random(`${seed}y${i}`) * height * 1.2 + v * t) % (height * 1.2)) - height * 0.1;
        return <div key={i} style={{position: 'absolute', left: random(`${seed}x${i}`) * width + Math.sin(t * (0.6 + z) + i) * width * 0.025, top: y, width: s, height: s, borderRadius: '50%', opacity: 0.5 + z * 0.4,
          background: 'radial-gradient(circle, #fff 0%, rgba(255,255,255,0.85) 45%, rgba(255,255,255,0) 72%)'}} />;
      })}
    </AbsoluteFill>
  );
};

// The feature name on a kraft gift tag with a string hole.
const Tag: React.FC<{text: string; delay?: number; color?: string; ink?: string}> = ({text, delay = 8, color = '#f7ecd6', ink = '#8c1420'}) => {
  const f = useCurrentFrame();
  const {fps, width} = useVideoConfig();
  const kit = useKit();
  const p = spring({frame: f - delay, fps, config: {damping: 10, stiffness: 170, mass: 0.7}});
  const size = Math.min(width * 0.062, (width * 0.66) / (text.length * kit.w));
  const h = size * 1.75;
  if (!text.trim()) return <div style={{height: h}} />; // frameLabel " ": the label's room stays free (a stopwatch goes there)
  return (
    <div style={{display: 'inline-flex', alignItems: 'center', height: h, padding: `0 ${size * 0.75}px 0 ${size * 1.55}px`, position: 'relative', transform: `scale(${p}) rotate(${-2 + (1 - p) * -12}deg)`, filter: 'drop-shadow(0 10px 16px rgba(0,0,0,0.45))'}}>
      <div style={{position: 'absolute', inset: 0, background: `linear-gradient(180deg, rgba(255,255,255,0.35), rgba(0,0,0,0.06)), ${color}`, clipPath: `polygon(${h * 0.42}px 0, 100% 0, 100% 100%, ${h * 0.42}px 100%, 0 68%, 0 32%)`}} />
      <div style={{position: 'absolute', left: h * 0.28, top: h / 2 - size * 0.16, width: size * 0.32, height: size * 0.32, borderRadius: '50%', background: '#5a4126', boxShadow: `0 0 0 ${size * 0.07}px #d8b56a`}} />
      <span style={{position: 'relative', fontFamily: kit.display, fontWeight: 800, fontSize: size, lineHeight: 1, color: ink, whiteSpace: 'nowrap'}}>{text}</span>
    </div>
  );
};

// ---------- ORNAMENT ----------
const GREENS = ['#0f3d24', '#17532f', '#1f6b3b', '#2f8a4d', '#4ba366'];
const Garland: React.FC<{y: number}> = ({y}) => {
  const f = useCurrentFrame();
  const {width} = useVideoConfig();
  const at = (x: number) => y + Math.sin((x / width) * Math.PI) * width * 0.035;
  const needles = useMemo(() => GREENS.map((_, g) => {
    let d = '', tips = '';
    for (let i = 0; i < 46; i++) {
      const r = (k: string) => random(`g${g}${k}${i}`);
      const x = -50 + ((i + r('x')) / 46) * (width + 100), y0 = at(x) + (r('y') - 0.5) * 46;
      const a = (r('a') < 0.5 ? 0 : Math.PI) + (r('b') - 0.5) * 2.3, len = 95 + r('l') * 70; // the twig
      const frost = g > 2 && r('f') < 0.4;
      for (let k = 0; k <= 15; k++) {
        const u = k / 15, bx = x + Math.cos(a) * len * u, by = y0 + Math.sin(a) * len * u, nl = 40 - u * 16;
        for (const side of [1, -1]) {
          const an = a + side * (0.62 + random(`n${g}-${i}-${k}-${side}`) * 0.3), ex = bx + Math.cos(an) * nl, ey = by + Math.sin(an) * nl;
          d += `M${bx.toFixed(1)} ${by.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}`;
          if (frost && u > 0.45) tips += `M${(bx + Math.cos(an) * nl * 0.5).toFixed(1)} ${(by + Math.sin(an) * nl * 0.5).toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}`;
        }
      }
    }
    return {d, tips};
  }), [width, y]); // eslint-disable-line react-hooks/exhaustive-deps
  const balls = [[0.09, 70, '#b3122a'], [0.27, 56, '#e4e7ec'], [0.74, 58, '#d9a83c'], [0.92, 74, '#b3122a']] as const;
  return (
    <svg width={width} height={y + 260} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible', filter: 'drop-shadow(0 14px 16px rgba(0,0,0,0.45))'}}>
      {needles.map((n, g) => <path key={g} d={n.d} stroke={GREENS[g]} strokeWidth={6 - g * 0.5} strokeLinecap="round" fill="none" />)}
      {needles.map((n, g) => (n.tips ? <path key={`t${g}`} d={n.tips} stroke="#eef5f6" strokeOpacity={0.6} strokeWidth={3.6} strokeLinecap="round" fill="none" /> : null))}
      {Array.from({length: 13}, (_, i) => {
        const x = ((i + 0.5) / 13) * width, yy = at(x) + (random(`gl${i}`) - 0.5) * 70, tw = 0.55 + 0.45 * Math.sin(f / 7 + i * 1.9);
        return <g key={i}><circle cx={x} cy={yy} r={26} fill="#ffcf70" opacity={0.28 * tw} /><circle cx={x} cy={yy} r={8} fill="#fff3cf" opacity={0.6 + 0.4 * tw} /></g>;
      })}
      {balls.map(([bx, r, c], i) => {
        const x = bx * width, yy = at(x) + 72, sw = Math.sin(f / 19 + i * 2) * 2.5;
        return (
          <g key={i} transform={`rotate(${sw} ${x} ${yy - r - 20})`}>
            <rect x={x - 9} y={yy - r - 14} width={18} height={18} rx={4} fill="#d8b56a" />
            <circle cx={x} cy={yy} r={r} fill={c} />
            <circle cx={x} cy={yy} r={r} fill="rgba(0,0,0,0.25)" clipPath={undefined} style={{mixBlendMode: 'multiply'}} opacity={0.25} />
            <ellipse cx={x - r * 0.35} cy={yy - r * 0.38} rx={r * 0.26} ry={r * 0.17} fill="#fff" opacity={0.65} transform={`rotate(-35 ${x - r * 0.35} ${yy - r * 0.38})`} />
          </g>
        );
      })}
    </svg>
  );
};
const Ornament: React.FC<FrameProps> = ({screen, under, color, label, aspect}) => {
  const f = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const [c1, c2] = two(color, '#1d4a33,#071a12');
  const drop = spring({frame: f, fps, config: {damping: 13, stiffness: 95}});
  const swing = Math.sin(f / 11) * 5.5 * Math.exp(-f / 34) + Math.sin(f / 26) * 1.1;
  const w = width * (label ? 0.44 : 0.47), gy = height * 0.165, top = height * (label ? 0.272 : 0.24), px = width / 2;
  return (
    <AbsoluteFill style={{overflow: 'hidden'}}>
      <Bokeh under={under} c1={c1} c2={c2} seed="orn" />
      <div style={{position: 'absolute', left: 0, top: 0, width, height, transformOrigin: `${px}px ${gy}px`, transform: `translateY(${(1 - drop) * -height * 0.75}px) rotate(${swing}deg)`}}>
        <svg width={width} height={top + 20} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}}>
          <path d={`M${px} ${gy - 30} C${px - 46} ${gy + 40} ${px - 34} ${top - 44} ${px} ${top - 34} C${px + 34} ${top - 44} ${px + 46} ${gy + 40} ${px} ${gy - 30}`} fill="none" stroke="#c8102e" strokeWidth={13} />
          <rect x={px - 46} y={top - 40} width={92} height={46} rx={10} fill="#d8b56a" /><rect x={px - 46} y={top - 40} width={92} height={14} rx={7} fill="#f3dc9b" />
          {Array.from({length: 7}, (_, i) => <rect key={i} x={px - 42 + i * 13} y={top - 24} width={4} height={28} fill="rgba(90,60,10,0.35)" />)}
        </svg>
        <div style={{position: 'absolute', left: px - w / 2 - bezel(w), top}}><Phone w={w} aspect={aspect}>{screen}</Phone></div>
      </div>
      <Garland y={gy} />
      {label ? <div style={{position: 'absolute', left: 0, right: 0, top: height * 0.197, display: 'flex', justifyContent: 'center', transformOrigin: `50% ${gy - height * 0.197}px`, transform: `rotate(${swing}deg)`}}><Tag text={label} delay={12} /></div> : null}
      <Flakes n={26} seed="orn" front />
    </AbsoluteFill>
  );
};

// ---------- LIGHTS ----------
// A point at distance s along a rounded rectangle's edge (clockwise from the top left), and its outward angle.
const onEdge = (s: number, w: number, h: number, r: number) => {
  const a = w - 2 * r, b = h - 2 * r, q = (Math.PI * r) / 2, L = 2 * (a + b) + 4 * q;
  let t = ((s % L) + L) % L;
  const arc = (cx: number, cy: number, from: number) => { const an = from + (t / q) * (Math.PI / 2); return {x: cx + Math.cos(an) * r, y: cy + Math.sin(an) * r, a: an}; };
  if (t < a) return {x: r + t, y: 0, a: -Math.PI / 2}; t -= a;
  if (t < q) return arc(w - r, r, -Math.PI / 2); t -= q;
  if (t < b) return {x: w, y: r + t, a: 0}; t -= b;
  if (t < q) return arc(w - r, h - r, 0); t -= q;
  if (t < a) return {x: w - r - t, y: h, a: Math.PI / 2}; t -= a;
  if (t < q) return arc(r, h - r, Math.PI / 2); t -= q;
  if (t < b) return {x: 0, y: h - r - t, a: Math.PI}; t -= b;
  return arc(r, r, Math.PI);
};
const Lights: React.FC<FrameProps> = ({screen, under, color, label, aspect}) => {
  const f = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const [c1, c2] = two(color, '#1f3557,#070d1a');
  const rise = spring({frame: f, fps, config: {damping: 14, stiffness: 115}});
  const w = width * (label ? 0.47 : 0.5), pw = w + bezel(w) * 2, ph = phoneH(w, aspect);
  const pad = 20, W = pw + pad * 2, H = ph + pad * 2, R = w * 0.12 + pad;
  const L = 2 * (W - 2 * R + H - 2 * R) + 2 * Math.PI * R, n = Math.round(L / 92);
  const cols = ['#ff3b3b', '#ffd34d', '#3ddc84', '#5ec8ff', '#ff8fc8'];
  const wire = Array.from({length: 241}, (_, i) => { const p = onEdge((i / 240) * L, W, H, R), k = Math.sin((i / 240) * n * Math.PI) * 7; return `${i ? 'L' : 'M'}${(p.x + Math.cos(p.a) * k).toFixed(1)} ${(p.y + Math.sin(p.a) * k).toFixed(1)}`; }).join(' ');
  return (
    <AbsoluteFill style={{overflow: 'hidden'}}>
      <Bokeh under={under} c1={c1} c2={c2} seed="lit" />
      <Flakes n={40} seed="lit" />
      <AbsoluteFill style={{display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: width * 0.045}}>
        {label ? <Tag text={label} /> : null}
        <div style={{flex: 'none', position: 'relative', width: W, height: H, transform: `translateY(${(1 - rise) * height * 0.6 + Math.sin(f / 22) * 5}px) rotate(${-2 + Math.sin(f / 40) * 0.8}deg)`}}>
          <div style={{position: 'absolute', left: pad, top: pad}}><Phone w={w} aspect={aspect}>{screen}</Phone></div>
          <svg width={W} height={H} style={{position: 'absolute', inset: 0, overflow: 'visible'}}><path d={wire} fill="none" stroke="#16351f" strokeWidth={7} /><path d={wire} fill="none" stroke="#3b7a4c" strokeWidth={2.5} strokeDasharray="9 9" /></svg>
          {Array.from({length: n}, (_, i) => {
            const p = onEdge(((i + 0.5) / n) * L, W, H, R), c = cols[i % cols.length];
            const on = interpolate(f, [6 + i * 0.5, 9 + i * 0.5], [0, 1], C), tw = on * (0.62 + 0.38 * Math.sin(f / 6 - i * 1.3));
            const b = 23;
            return (
              <div key={i} style={{position: 'absolute', left: p.x, top: p.y, transform: `rotate(${(p.a * 180) / Math.PI - 90 + (random(`lb${i}`) - 0.5) * 34}deg)`, transformOrigin: '0 0'}}>
                <div style={{position: 'absolute', left: -b * 0.34, top: -3, width: b * 0.68, height: 13, borderRadius: 3, background: '#1b4527'}} />
                <div style={{position: 'absolute', left: -b / 2, top: 8, width: b, height: b * 1.6, borderRadius: '45% 45% 50% 50% / 30% 30% 70% 70%', background: `radial-gradient(circle at 38% 30%, #fff 0%, ${c} 42%)`, filter: `brightness(${0.5 + tw * 0.65})`, boxShadow: `0 0 ${34 * tw}px ${13 * tw}px ${c}`}} />
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
      <Flakes n={14} seed="litf" front />
    </AbsoluteFill>
  );
};

// ---------- CANDY ----------
// A knitted Christmas sweater: one tile of V stitches, 18 wide. r red, w cream, . the base colour.
const KNIT = [
  '..................', '.w..w..w..w..w..w.', '..................', 'rrrrrrrrrrrrrrrrrr', 'wrrwrrwrrwrrwrrwrr', 'rrrrrrrrrrrrrrrrrr', '..................',
  '........w.........', '.......www........', '......wwwww.......', '.......www......r.', '......wwwww....rrr', '.....wwwwwww....r.', '......wwwww.......', '.....wwwwwww......', '....wwwwwwwww.....', '........r.........', '........r.........',
  '..................', 'wwwwwwwwwwwwwwwwww', 'w.ww.ww.ww.ww.ww.w', 'wwwwwwwwwwwwwwwwww', '..................',
  '....w.......w.....', '..w.w.w...w.w.w...', '...www.....www....', '.wwwwwww.wwwwwww..', '...www.....www....', '..w.w.w...w.w.w...', '....w.......w.....', '..................',
];
const Sweater: React.FC<{base: string; pop: string}> = ({base, pop}) => {
  const {width, height} = useVideoConfig();
  const id = uid(`knit${React.useId()}`), cw = 40, ch = 34;
  const tile = useMemo(() => {
    const d: Record<string, string> = {'.': '', r: '', w: ''};
    KNIT.forEach((row, y) => row.split('').forEach((c, x) => {
      const X = x * cw, Y = y * ch, m = X + cw / 2;
      d[c] += `M${X + 5} ${Y + 1}L${m - 1} ${Y + ch * 0.82}M${X + cw - 5} ${Y + 1}L${m + 1} ${Y + ch * 0.82}`;
    }));
    return d;
  }, []);
  return (
    <svg width={width} height={height} style={{position: 'absolute', inset: 0}}>
      <defs><pattern id={id} width={cw * 18} height={ch * KNIT.length} patternUnits="userSpaceOnUse" x={(width - cw * 18) / 2 - cw * 8.5 + cw * 9} y={-60}>
        <rect width={cw * 18} height={ch * KNIT.length} fill="#000" opacity={0.28} />
        {([['.', base], ['r', pop], ['w', '#f6ecd9']] as const).map(([k, c]) => <g key={k}><path d={tile[k]} stroke={c} strokeWidth={15.5} strokeLinecap="round" /><path d={tile[k]} stroke="#fff" strokeOpacity={0.13} strokeWidth={5} strokeLinecap="round" transform="translate(-2 -2)" /></g>)}
      </pattern></defs>
      <rect width={width} height={height} fill={base} /><rect width={width} height={height} fill={`url(#${id})`} />
    </svg>
  );
};
const Candy: React.FC<FrameProps> = ({screen, color, label, aspect}) => {
  const f = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const [base, pop] = two(color, '#14502f,#c8102e');
  const p = spring({frame: f, fps, config: {damping: 13, stiffness: 120}});
  const bow = spring({frame: f - 9, fps, config: {damping: 8, stiffness: 190, mass: 0.6}});
  const w = width * (label ? 0.47 : 0.5), rim = 30;
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: base}}>
      <AbsoluteFill style={{transform: `scale(${1.08 - 0.02 * Math.min(1, f / 90)})`}}><Sweater base={base} pop={pop} /></AbsoluteFill>
      <AbsoluteFill style={{background: 'radial-gradient(circle at 50% 48%, rgba(0,0,0,0.12), rgba(0,0,0,0.55) 95%)'}} />
      <AbsoluteFill style={{display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: width * 0.03}}>
        {label ? <Tag text={label} /> : null}
        <div style={{flex: 'none', position: 'relative', padding: rim, borderRadius: w * 0.12 + rim, transform: `translateY(${(1 - p) * height * 0.6 + Math.sin(f / 24) * 5}px) rotate(${(1 - p) * 14 + 1.5}deg)`,
          background: 'repeating-linear-gradient(45deg, #fff 0 34px, #d3122b 34px 68px, #fff 68px 80px, #d3122b 80px 88px)', backgroundPosition: `${f * 0.9}px 0`,
          boxShadow: '0 44px 90px rgba(0,0,0,0.6), inset 0 7px 10px rgba(255,255,255,0.75), inset 0 -9px 14px rgba(0,0,0,0.32), inset 7px 0 10px rgba(255,255,255,0.35), inset -7px 0 12px rgba(0,0,0,0.22)'}}>
          <Phone w={w} aspect={aspect}>{screen}</Phone>
          <div style={{position: 'absolute', right: -width * 0.085, top: -width * 0.085, transform: `rotate(${24 + Math.sin(f / 5) * 5 * Math.exp(-f / 24)}deg) scale(${bow})`}}><BowSvg size={width * 0.25} color="#1d8a4a" /></div>
        </div>
      </AbsoluteFill>
      <Flakes n={16} seed="cdy" front />
    </AbsoluteFill>
  );
};

// ---------- UNWRAP ----------
const Paper: React.FC<{side: 1 | -1; c1: string; c2: string}> = ({side, c1, c2}) => {
  const {width, height} = useVideoConfig();
  const id = uid(`pap${React.useId()}`), mid = width / 2;
  const edge = useMemo(() => Array.from({length: 33}, (_, i) => [mid + (random(`tear${i}`) - 0.5) * 92, (i / 32) * height] as const), [height, mid]);
  const line = edge.map(([x, y]) => `L${x.toFixed(1)} ${y.toFixed(1)}`).join('');
  const out = side < 0 ? -60 : width + 60;
  const body = `M${out} 0${line}L${out} ${height}Z`;
  return (
    <svg width={width} height={height} style={{position: 'absolute', inset: 0, overflow: 'visible', filter: 'drop-shadow(0 0 26px rgba(0,0,0,0.55))'}}>
      <defs><pattern id={id} width={180} height={180} patternUnits="userSpaceOnUse">
        {[[45, 45, 1], [135, 135, 0.72]].map(([x, y, k], j) => (
          <g key={j} transform={`translate(${x} ${y}) scale(${k})`} stroke="#fff" strokeWidth={5} strokeLinecap="round" opacity={0.92}>
            {[0, 60, 120, 180, 240, 300].map((a) => <path key={a} transform={`rotate(${a})`} d="M0 0V-34M0 -20L-9 -29M0 -20L9 -29" fill="none" />)}
          </g>
        ))}
        <circle cx={135} cy={45} r={7} fill={c2} /><circle cx={45} cy={135} r={7} fill={c2} />
      </pattern></defs>
      <path d={body} fill="#fff" transform={`translate(${-side * 15} 0)`} />
      <path d={body} fill={c1} /><path d={body} fill={`url(#${id})`} />
      <rect x={side < 0 ? -60 : mid + 46} y={height / 2 - 48} width={mid + 14} height={96} fill={c2} />
      <rect x={side < 0 ? -60 : mid + 46} y={height / 2 - 48} width={mid + 14} height={20} fill="#fff" opacity={0.28} />
    </svg>
  );
};
const Unwrap: React.FC<FrameProps> = ({screen, under, color, label, aspect}) => {
  const f = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const [c1, c2] = two(color, '#b80f2a,#e8c26a');
  const open = interpolate(f, [9, 24], [0, 1], {...C, easing: Easing.in(Easing.cubic)});
  const squash = 1 + Math.sin(Math.min(1, f / 9) * Math.PI) * 0.09;
  const p = spring({frame: f - 12, fps, config: {damping: 11, stiffness: 120}});
  const w = width * (label ? 0.48 : 0.52);
  return (
    <AbsoluteFill style={{overflow: 'hidden'}}>
      <Bokeh under={under} c1="#2a6b48" c2="#0a2a1a" seed="unw" />
      <AbsoluteFill style={{opacity: Math.min(1, p) * 0.5, background: `repeating-conic-gradient(from ${f * 0.35}deg at 50% 50%, rgba(255,232,170,0.4) 0 9deg, transparent 9deg 24deg)`, maskImage: 'radial-gradient(circle, #000 20%, transparent 72%)', WebkitMaskImage: 'radial-gradient(circle, #000 20%, transparent 72%)'}} />
      <AbsoluteFill style={{display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: width * 0.035}}>
        {label ? <Tag text={label} delay={24} /> : null}
        <div style={{flex: 'none', transform: `translateY(${Math.sin(f / 22) * 6}px) scale(${0.72 + 0.28 * p}) rotate(${(1 - p) * -7}deg)`}}><Phone w={w} aspect={aspect}>{screen}</Phone></div>
      </AbsoluteFill>
      <Flakes n={20} seed="unw" front />
      {f < 27 ? (
        <>
          {([-1, 1] as const).map((s) => <AbsoluteFill key={s} style={{transform: `translateX(${s * open * width * 0.78}px) rotate(${s * open * 9}deg)`, transformOrigin: '50% 100%'}}><Paper side={s} c1={c1} c2={c2} /></AbsoluteFill>)}
          <div style={{position: 'absolute', left: width / 2 - 48, top: 0, width: 96, height, background: `linear-gradient(90deg, rgba(255,255,255,0.3) 0 20%, transparent 20%), ${c2}`, transform: `translateY(${open * height}px)`}} />
          <div style={{position: 'absolute', left: '50%', top: '50%', transform: `translate(-50%, -50%) translateY(${-open * height * 0.75}px) rotate(${open * 60}deg) scale(${squash})`}}><BowSvg size={width * 0.56} color={c2} /></div>
        </>
      ) : null}
    </AbsoluteFill>
  );
};

// ---------- STOCKING ----------
const Stocking: React.FC<FrameProps> = ({screen, under, color, label, aspect}) => {
  const f = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const [cuff, bg] = two(color, '#f3e9d6,#5b0f1c');
  const id = uid(`rib${React.useId()}`);
  const p = spring({frame: f - 3, fps, config: {damping: 12, stiffness: 85}});
  const sway = Math.sin(f / 28) * 0.7;
  const w = width * 0.52, top = height * 0.157, cy = height * 0.735, x0 = width * 0.1, x1 = width * 0.9, ch = height * 0.125;
  const size = label ? Math.min(width * 0.092, (width * 0.68) / (label.length * 0.56)) : 0;
  const stitch = interpolate(f, [12, 30], [0, 100], C);
  return (
    <AbsoluteFill style={{overflow: 'hidden'}}>
      <Bokeh under={under} c1={bg} c2="#16060a" seed="sto" />
      <Flakes n={30} seed="sto" />
      <AbsoluteFill style={{transform: `rotate(${sway}deg)`, transformOrigin: '50% 0'}}>
        <svg width={width} height={height} style={{position: 'absolute', inset: 0, overflow: 'visible'}}><path d={`M${x0 + 26} ${cy + 10} Q${width / 2} ${cy - 46} ${x1 - 26} ${cy + 10} L${x1 - 26} ${cy + 60} H${x0 + 26}Z`} fill="#8d8069" /></svg>
        <div style={{position: 'absolute', left: width / 2 - w / 2 - bezel(w), top, transform: `translateY(${(1 - p) * height * 0.62}px) rotate(${Math.sin(f / 9) * 3 * Math.exp(-f / 22)}deg)`}}><Phone w={w} aspect={aspect}>{screen}</Phone></div>
        <svg width={width} height={height} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
          <defs>
            <pattern id={`${id}r`} width={46} height={26} patternUnits="userSpaceOnUse" x={x0}>
              <rect width={46} height={26} fill={cuff} /><rect x={33} width={13} height={26} fill="#000" opacity={0.17} /><rect x={5} width={9} height={26} fill="#fff" opacity={0.4} />
              <path d="M2 3L17 20L32 3" fill="none" stroke="#000" strokeOpacity={0.12} strokeWidth={4.5} strokeLinecap="round" />
            </pattern>
            <pattern id={`${id}c`} width={176} height={150} patternUnits="userSpaceOnUse" x={width / 2 - 88} y={cy + ch}>
              <rect width={176} height={150} fill={cuff} />
              <path d="M88 0L132 75L88 150L44 75Z" fill="none" stroke="#000" strokeOpacity={0.16} strokeWidth={22} /><path d="M86 -4L130 71M42 71L86 146M86 -4L42 71M130 71L86 146" fill="none" stroke="#fff" strokeOpacity={0.5} strokeWidth={10} strokeLinecap="round" />
              {[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M4 ${i * 30 + 4}L15 ${i * 30 + 22}L26 ${i * 30 + 4}M150 ${i * 30 + 4}L161 ${i * 30 + 22}L172 ${i * 30 + 4}`} fill="none" stroke="#000" strokeOpacity={0.15} strokeWidth={5} strokeLinecap="round" />)}
            </pattern>
            <linearGradient id={`${id}s`}><stop offset="0" stopColor="#000" stopOpacity="0.42" /><stop offset="0.16" stopColor="#000" stopOpacity="0" /><stop offset="0.84" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity="0.42" /></linearGradient>
          </defs>
          <g style={{filter: 'drop-shadow(0 -8px 18px rgba(0,0,0,0.45))'}}>
            {[`url(#${id}c)`, `url(#${id}s)`].map((fill, i) => <path key={i} d={`M${x0 + 34} ${cy + ch - 20} H${x1 - 34} V${height + 40} H${x0 + 34}Z`} fill={fill} />)}
            {[`url(#${id}r)`, `url(#${id}s)`].map((fill, i) => <path key={i} d={`M${x0} ${cy + 26} Q${x0} ${cy} ${x0 + 30} ${cy + 4} Q${width / 2} ${cy + 46} ${x1 - 30} ${cy + 4} Q${x1} ${cy} ${x1} ${cy + 26} V${cy + ch - 22} Q${x1} ${cy + ch} ${x1 - 26} ${cy + ch + 2} Q${width / 2} ${cy + ch + 34} ${x0 + 26} ${cy + ch + 2} Q${x0} ${cy + ch} ${x0} ${cy + ch - 22}Z`} fill={fill} />)}
          </g>
        </svg>
        {label ? <div style={{position: 'absolute', left: 0, right: 0, top: cy + ch / 2 + 16 - size * 0.6, textAlign: 'center', fontFamily: FONTS.shrikhand.f, fontSize: size, lineHeight: 1.2, color: '#1c1a1a', clipPath: `inset(-20% ${100 - stitch}% -20% 0)`, textShadow: '0 2px 0 rgba(255,255,255,0.6)'}}>{label}</div> : null}
      </AbsoluteFill>
      <Flakes n={12} seed="stof" front />
    </AbsoluteFill>
  );
};

export const HOLIDAY_FRAMES: Record<string, React.FC<FrameProps>> = {'xmas-ornament': Ornament, 'xmas-lights': Lights, 'xmas-candy': Candy, 'xmas-unwrap': Unwrap, 'xmas-stocking': Stocking};
