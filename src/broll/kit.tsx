// Look kit for BrollEdit. Everything here is chosen per video in th-plan.json, so no two videos need to look alike:
//   look.font                 a type kit (display face for titles and pop captions, body face for small text)
//   look.titles[].style       slam | highlight | marker | typewriter | reveal | strike | neon | bubble | tape | pass |
//                             ink | echo | sticker | counter | burst  (no style: the original pop title)
//   inserts[].frame           tilt (the original phone) | flat | pip | duo | stage, with frameColor and frameLabel
//   look.accents              arrow | circle | spotlight | confetti | lower | chapter
//   look.progress             a story progress bar with chapter marks
//   look.captionStyle         adds wordbox | minimal | fill
// All sizes are fractions of the 1080-wide frame, so the 4K render (scale 2) stays sharp.
import React, {createContext, useContext} from 'react';
import {AbsoluteFill, Easing, interpolate, random, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {loadFont as lMontserrat} from '@remotion/google-fonts/Montserrat';
import {loadFont as lAnton} from '@remotion/google-fonts/Anton';
import {loadFont as lBebas} from '@remotion/google-fonts/BebasNeue';
import {loadFont as lArchivo} from '@remotion/google-fonts/ArchivoBlack';
import {loadFont as lBricolage} from '@remotion/google-fonts/BricolageGrotesque';
import {loadFont as lFraunces} from '@remotion/google-fonts/Fraunces';
import {loadFont as lDMSerif} from '@remotion/google-fonts/DMSerifDisplay';
import {loadFont as lMarker} from '@remotion/google-fonts/PermanentMarker';
import {loadFont as lSpaceMono} from '@remotion/google-fonts/SpaceMono';
import {loadFont as lBungee} from '@remotion/google-fonts/Bungee';
import {loadFont as lShrikhand} from '@remotion/google-fonts/Shrikhand';
import {loadFont as lTiltNeon} from '@remotion/google-fonts/TiltNeon';
import {loadFont as lBlackOps} from '@remotion/google-fonts/BlackOpsOne';
import {loadFont as lDMSans} from '@remotion/google-fonts/DMSans';
import {loadFont as lSpaceGrotesk} from '@remotion/google-fonts/SpaceGrotesk';
import {loadFont as lUnbounded} from '@remotion/google-fonts/Unbounded';
import {loadFont as lLilita} from '@remotion/google-fonts/LilitaOne';
import {loadFont as lBangers} from '@remotion/google-fonts/Bangers';
import {loadFont as lSyne} from '@remotion/google-fonts/Syne';
import {loadFont as lInter} from '@remotion/google-fonts/Inter';
import {loadFont as lPoppins} from '@remotion/google-fonts/Poppins';

const one = {weights: ['400' as const], subsets: ['latin' as const]};
// w: the average width of a capital letter in em, used to size a title to the frame without measuring it.
export const FONTS = {
  montserrat: {f: lMontserrat('normal', {weights: ['700', '800'], subsets: ['latin']}).fontFamily, w: 0.76},
  anton: {f: lAnton('normal', one).fontFamily, w: 0.5},
  bebas: {f: lBebas('normal', one).fontFamily, w: 0.42},
  archivo: {f: lArchivo('normal', one).fontFamily, w: 0.84},
  bricolage: {f: lBricolage('normal', {weights: ['800'], subsets: ['latin']}).fontFamily, w: 0.68},
  fraunces: {f: lFraunces('normal', {weights: ['800'], subsets: ['latin']}).fontFamily, w: 0.76},
  serif: {f: lDMSerif('normal', one).fontFamily, w: 0.66},
  marker: {f: lMarker('normal', one).fontFamily, w: 0.74},
  mono: {f: lSpaceMono('normal', {weights: ['700'], subsets: ['latin']}).fontFamily, w: 0.62},
  bungee: {f: lBungee('normal', one).fontFamily, w: 0.86},
  shrikhand: {f: lShrikhand('normal', one).fontFamily, w: 0.84},
  neon: {f: lTiltNeon('normal', one).fontFamily, w: 0.66},
  stencil: {f: lBlackOps('normal', one).fontFamily, w: 0.76},
  dmsans: {f: lDMSans('normal', {weights: ['700', '800'], subsets: ['latin']}).fontFamily, w: 0.7},
  grotesk: {f: lSpaceGrotesk('normal', {weights: ['700'], subsets: ['latin']}).fontFamily, w: 0.7},
  unbounded: {f: lUnbounded('normal', {weights: ['800'], subsets: ['latin']}).fontFamily, w: 1.02},
  lilita: {f: lLilita('normal', one).fontFamily, w: 0.6},
  bangers: {f: lBangers('normal', one).fontFamily, w: 0.56},
  syne: {f: lSyne('normal', {weights: ['800'], subsets: ['latin']}).fontFamily, w: 0.9},
  // Inter: a clean subtitle font
  inter: {f: lInter('normal', {weights: ['700', '800'], subsets: ['latin']}).fontFamily, w: 0.72},
  // Poppins: close to CapCut's "Classic" caption font
  poppins: {f: lPoppins('normal', {weights: ['700'], subsets: ['latin']}).fontFamily, w: 0.74},
};
export type FontName = keyof typeof FONTS;
// A video's type kit (look.font). Rotate them: the font alone makes two videos feel different.
export const KITS: Record<string, {display: FontName; body: FontName}> = {
  montserrat: {display: 'montserrat', body: 'montserrat'},
  anton: {display: 'anton', body: 'dmsans'},
  bebas: {display: 'bebas', body: 'dmsans'},
  archivo: {display: 'archivo', body: 'dmsans'},
  bricolage: {display: 'bricolage', body: 'bricolage'},
  fraunces: {display: 'fraunces', body: 'dmsans'},
  serif: {display: 'serif', body: 'dmsans'},
  marker: {display: 'marker', body: 'dmsans'},
  bungee: {display: 'bungee', body: 'grotesk'},
  shrikhand: {display: 'shrikhand', body: 'dmsans'},
  unbounded: {display: 'unbounded', body: 'grotesk'},
  grotesk: {display: 'grotesk', body: 'grotesk'},
  lilita: {display: 'lilita', body: 'dmsans'},
  bangers: {display: 'bangers', body: 'dmsans'},
  syne: {display: 'syne', body: 'dmsans'},
  inter: {display: 'inter', body: 'inter'},
  poppins: {display: 'poppins', body: 'poppins'},
};
export type Kit = {display: string; body: string; w: number; bw: number};
export const kitOf = (name?: string): Kit => {
  const k = KITS[name ?? 'montserrat'] ?? KITS.montserrat;
  return {display: FONTS[k.display].f, body: FONTS[k.body].f, w: FONTS[k.display].w, bw: FONTS[k.body].w};
};
export const KitCtx = createContext<Kit>(kitOf('montserrat'));
export const useKit = () => useContext(KitCtx);

const C = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const fadeOut = (f: number, dur: number, n = 8) => interpolate(f, [dur - n, dur], [1, 0], C);
const linesOf = (s: string) => s.split(/\n/);
const longest = (ls: string[]) => Math.max(3, ...ls.map((l) => l.length));
const fontFor = (name: string | undefined, dflt: FontName, kit: Kit) => (name === 'kit' ? {f: kit.display, w: kit.w} : FONTS[(name ?? dflt) as FontName] ?? FONTS[dflt]);
const shadow = (size: number) => `0 ${size * 0.05}px ${size * 0.18}px rgba(0,0,0,0.5)`;

export type KitTitleProps = {
  text: string; dur: number; x?: number; y?: number; rotate?: number; size?: number;
  style?: string; color?: string; accent?: string; font?: string; sub?: string; label?: string;
  // strike only: seconds after the title appears when the cross-out and the new line come in.
  // Default 0.23 s (frame 7 at 30 fps), the old fixed clock. Set it to the turning word, as in K55's hook.
  turn?: number;
};

// Places a title at (x, y) in fractions of the frame, centred, rotated and scaled.
const At: React.FC<{t: KitTitleProps; rotate: number; scale?: number; opacity?: number; dx?: number; dy?: number; style?: React.CSSProperties; children: React.ReactNode}> = ({t, rotate, scale = 1, opacity = 1, dx = 0, dy = 0, style, children}) => {
  const {width, height} = useVideoConfig();
  return (
    <div style={{position: 'absolute', left: width * (t.x ?? 0.5) + dx, top: height * (t.y ?? 0.33) + dy, transform: `translate(-50%, -50%) rotate(${rotate}deg) scale(${scale})`, opacity,
      display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', ...style}}>{children}</div>
  );
};

// SLAM: a huge condensed word drops onto the screen, shakes once, and throws two outline rings.
const Slam: React.FC<{t: KitTitleProps}> = ({t}) => {
  const f = useCurrentFrame();
  const {width} = useVideoConfig();
  const fo = fontFor(t.font, 'anton', useKit());
  const ls = linesOf(t.text.toUpperCase());
  const size = t.size ? width * t.size : Math.min(width * 0.26, (width * 0.86) / (longest(ls) * fo.w));
  const land = 5, a = f - land;
  const s = f < land ? interpolate(f, [0, land], [2.6, 1], {...C, easing: Easing.in(Easing.cubic)}) : 1 - 0.09 * Math.exp(-a / 2.6) * Math.cos(a * 1.25);
  const sh = a >= 0 && a < 9 ? (1 - a / 9) * size * 0.07 : 0;
  const e = fadeOut(f, t.dur, 6);
  const txt: React.CSSProperties = {fontFamily: fo.f, fontSize: size, lineHeight: 0.92, color: t.color ?? '#ffd400', whiteSpace: 'nowrap',
    WebkitTextStroke: `${Math.round(size * 0.07)}px #111`, paintOrder: 'stroke fill', textShadow: `0 ${size * 0.05}px 0 #111, 0 ${size * 0.08}px ${size * 0.25}px rgba(0,0,0,0.5)`};
  return (
    <At t={t} rotate={t.rotate ?? -4} scale={s * (0.85 + 0.15 * e)} opacity={Math.min(1, f / 1.5) * e} dx={sh * (random(`sx${f}`) - 0.5) * 2} dy={sh * (random(`sy${f}`) - 0.5) * 2}>
      <div style={{position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
        {[0, 3].map((d) => {
          const g = a - d;
          if (g < 0 || g > 12) return null;
          return (
            <div key={d} style={{position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', transform: `scale(${1 + g * 0.05})`, opacity: 0.6 * (1 - g / 12)}}>
              {ls.map((l, j) => <span key={j} style={{...txt, color: 'transparent', WebkitTextStroke: `${Math.max(2, size * 0.025)}px ${t.accent ?? '#fff'}`, textShadow: 'none'}}>{l}</span>)}
            </div>
          );
        })}
        {ls.map((l, j) => <span key={j} style={txt}>{l}</span>)}
      </div>
    </At>
  );
};

// HIGHLIGHT: each line gets a highlighter swipe behind it, the words appearing with the swipe.
const Highlight: React.FC<{t: KitTitleProps}> = ({t}) => {
  const f = useCurrentFrame();
  const {width} = useVideoConfig();
  const fo = fontFor(t.font, 'bricolage', useKit());
  const ls = linesOf(t.text);
  const size = t.size ? width * t.size : Math.min(width * 0.12, (width * 0.78) / (longest(ls) * fo.w * 0.9));
  return (
    <At t={t} rotate={t.rotate ?? -2} opacity={fadeOut(f, t.dur)} style={{filter: 'drop-shadow(0 10px 22px rgba(0,0,0,0.35))'}}>
      {ls.map((l, i) => {
        const p = interpolate(f - i * 5, [1, 10], [0, 1], {...C, easing: Easing.out(Easing.cubic)});
        return (
          <div key={i} style={{position: 'relative', margin: `${size * 0.04}px 0`, padding: `0 ${size * 0.22}px`}}>
            <div style={{position: 'absolute', left: 0, right: 0, top: '8%', bottom: '4%', background: t.color ?? '#ffe14a', transformOrigin: 'left center', transform: `scaleX(${p}) skewX(-8deg)`, borderRadius: size * 0.1}} />
            <span style={{position: 'relative', display: 'inline-block', fontFamily: fo.f, fontWeight: 800, fontSize: size, lineHeight: 1.12, color: t.accent ?? '#111', whiteSpace: 'nowrap', clipPath: `inset(-20% ${100 - p * 100}% -20% 0)`}}>{l}</span>
          </div>
        );
      })}
    </At>
  );
};

// MARKER: handwritten words write themselves on, then a wobbly underline draws under them.
const Marker: React.FC<{t: KitTitleProps}> = ({t}) => {
  const f = useCurrentFrame();
  const {width} = useVideoConfig();
  const fo = fontFor(t.font, 'marker', useKit());
  const ls = linesOf(t.text);
  const size = t.size ? width * t.size : Math.min(width * 0.15, (width * 0.9) / (longest(ls) * fo.w));
  const p = interpolate(f, [1, 13], [0, 1], {...C, easing: Easing.inOut(Easing.quad)});
  const q = interpolate(f, [12, 20], [0, 1], {...C, easing: Easing.out(Easing.quad)});
  return (
    <At t={t} rotate={t.rotate ?? -5} opacity={fadeOut(f, t.dur)}>
      <div style={{position: 'relative', paddingBottom: size * 0.32}}>
        <div style={{clipPath: `inset(-40% ${100 - p * 100}% -40% -10%)`}}>
          {ls.map((l, i) => <div key={i} style={{fontFamily: fo.f, fontSize: size, lineHeight: 1.05, color: t.color ?? '#fff', whiteSpace: 'nowrap', textShadow: `0 ${size * 0.04}px 0 rgba(0,0,0,0.55), 0 ${size * 0.06}px ${size * 0.2}px rgba(0,0,0,0.45)`}}>{l}</div>)}
        </div>
        <svg width="100%" height={size * 0.32} viewBox="0 0 100 20" preserveAspectRatio="none" style={{position: 'absolute', left: 0, bottom: 0, overflow: 'visible', clipPath: `inset(-50% ${100 - q * 100}% -50% 0)`}}>
          <path d="M2 13 C 20 5, 42 17, 60 10 S 88 6, 98 9" fill="none" stroke={t.accent ?? '#ff4d6d'} strokeWidth={size * 0.09} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
    </At>
  );
};

// TYPEWRITER: letters type out on a paper strip with a blinking cursor; an optional coloured tab above.
const Typewriter: React.FC<{t: KitTitleProps}> = ({t}) => {
  const f = useCurrentFrame();
  const {width, fps} = useVideoConfig();
  const fo = fontFor(t.font, 'mono', useKit());
  const ls = linesOf(t.text);
  const size = t.size ? width * t.size : Math.min(width * 0.075, (width * 0.74) / (longest(ls) * 0.62));
  const total = ls.reduce((n, l) => n + l.length, 0);
  const n = Math.max(0, Math.floor((f - 4) / 1.25));
  const on = n < total || Math.floor(f / 8) % 2 === 0;
  const pop = spring({frame: f, fps, config: {damping: 16, stiffness: 160}});
  const cursor = (
    <span style={{position: 'relative', display: 'inline-block', width: 0}}>
      <span style={{position: 'absolute', left: size * 0.03, top: -size * 0.84, width: size * 0.55, height: size * 0.98, background: t.accent ?? '#ff2e63', opacity: on ? 1 : 0}} />
    </span>
  );
  let k = 0;
  return (
    <At t={t} rotate={t.rotate ?? -2} scale={0.9 + 0.1 * pop} opacity={Math.min(1, pop * 2) * fadeOut(f, t.dur)}>
      {t.label ? <div style={{alignSelf: 'flex-start', fontFamily: fo.f, fontWeight: 700, fontSize: size * 0.5, letterSpacing: size * 0.08, color: '#fff', background: t.accent ?? '#ff2e63',
        padding: `${size * 0.14}px ${size * 0.34}px`, borderRadius: `${size * 0.14}px ${size * 0.14}px 0 0`}}>{t.label}</div> : null}
      <div style={{background: t.color ?? '#fffdf5', padding: `${size * 0.45}px ${size * 0.6}px`, borderRadius: t.label ? `0 ${size * 0.14}px ${size * 0.14}px ${size * 0.14}px` : size * 0.14, boxShadow: '0 16px 36px rgba(0,0,0,0.4)', textAlign: 'left'}}>
        {ls.map((l, i) => (
          <div key={i} style={{fontFamily: fo.f, fontWeight: 700, fontSize: size, lineHeight: 1.3, color: '#141414', whiteSpace: 'pre'}}>
            {n === 0 && i === 0 ? cursor : null}
            {l.split('').map((ch) => { const idx = k++; return <React.Fragment key={idx}><span style={{opacity: idx < n ? 1 : 0}}>{ch}</span>{idx === Math.min(n, total) - 1 ? cursor : null}</React.Fragment>; })}
          </div>
        ))}
      </div>
    </At>
  );
};

// REVEAL: tall words rise out of an invisible line one after another, with a coloured rule; they sink away at the end.
const Reveal: React.FC<{t: KitTitleProps}> = ({t}) => {
  const f = useCurrentFrame();
  const {width, fps} = useVideoConfig();
  const fo = fontFor(t.font, 'bebas', useKit());
  const ls = linesOf(t.text.toUpperCase());
  const size = t.size ? width * t.size : Math.min(width * 0.22, (width * 0.86) / (longest(ls) * fo.w));
  let k = 0;
  const nw = ls.reduce((n, l) => n + l.split(' ').length, 0);
  const rule = spring({frame: f - 3 - nw * 3, fps, config: {damping: 200, stiffness: 120}}) * (1 - interpolate(f, [t.dur - 10, t.dur - 4], [0, 1], C));
  return (
    <At t={t} rotate={t.rotate ?? 0}>
      {ls.map((l, i) => (
        <div key={i} style={{display: 'flex', gap: size * 0.2, justifyContent: 'center'}}>
          {l.split(' ').map((w) => {
            const j = k++;
            const p = spring({frame: f - 1 - j * 3, fps, config: {damping: 200, stiffness: 110}});
            const q = interpolate(f, [Math.min(t.dur - 7, t.dur - 11 + j), Math.min(t.dur, t.dur - 5 + j)], [0, 1], {...C, easing: Easing.in(Easing.cubic)});
            return (
              <span key={j} style={{display: 'inline-block', overflow: 'hidden', lineHeight: 0.94, padding: '0.06em 0.03em 0'}}>
                <span style={{display: 'inline-block', transform: `translateY(${(1 - p) * 110 - q * 110}%)`, fontFamily: fo.f, fontSize: size, color: t.color ?? '#fff',
                  WebkitTextStroke: `${size * 0.02}px rgba(0,0,0,0.65)`, paintOrder: 'stroke fill', textShadow: `0 ${size * 0.03}px ${size * 0.06}px rgba(0,0,0,0.6)`}}>{w}</span>
              </span>
            );
          })}
        </div>
      ))}
      <div style={{width: width * 0.46, height: Math.max(6, size * 0.07), marginTop: size * 0.08, borderRadius: 99, background: t.accent ?? '#ff2e63', transform: `scaleX(${rule})`, boxShadow: '0 4px 12px rgba(0,0,0,0.4)'}} />
    </At>
  );
};

// STRIKE: the first word appears, a red marker line crosses it out, and the second word (sub) lands under it.
const Strike: React.FC<{t: KitTitleProps}> = ({t}) => {
  const f = useCurrentFrame();
  const {width, fps} = useVideoConfig();
  const kit = useKit();
  const fa = fontFor(t.font ?? 'kit', 'montserrat', kit);
  const A = t.text.toUpperCase(), B = t.sub ?? '';
  const sa = Math.min(width * 0.15, (width * 0.8) / (Math.max(3, A.length) * fa.w));
  const sb = Math.min(width * 0.17, (width * 0.8) / (Math.max(3, B.length) * FONTS.marker.w));
  const popA = spring({frame: f, fps, config: {damping: 12, stiffness: 170}});
  const T = t.turn != null ? Math.max(1, Math.round(t.turn * fps)) : 7;  // the turn: cross-out, then the new line
  const q = interpolate(f, [T, T + 6], [0, 1], {...C, easing: Easing.out(Easing.quad)});
  const popB = spring({frame: f - T - 7, fps, config: {damping: 10, stiffness: 190, mass: 0.7}});
  return (
    <At t={t} rotate={t.rotate ?? -3} opacity={fadeOut(f, t.dur)}>
      <div style={{position: 'relative', transform: `scale(${0.7 + 0.3 * popA})`, opacity: Math.min(1, popA * 2)}}>
        <span style={{fontFamily: fa.f, fontWeight: 800, fontSize: sa, lineHeight: 1.05, color: '#fff', whiteSpace: 'nowrap', opacity: 1 - 0.3 * q, WebkitTextStroke: `${sa * 0.13}px #000`, paintOrder: 'stroke fill', textShadow: shadow(sa)}}>{A}</span>
        <svg width="112%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" style={{position: 'absolute', left: '-6%', top: 0, overflow: 'visible', clipPath: `inset(-50% ${100 - q * 100}% -50% 0)`}}>
          <path d="M1 62 L99 40" stroke="rgba(0,0,0,0.45)" strokeWidth={sa * 0.2} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <path d="M1 62 L99 40" stroke="#ff2d2d" strokeWidth={sa * 0.13} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      {B ? <div style={{transform: `rotate(-7deg) scale(${popB})`, marginTop: -sa * 0.04}}>
        <span style={{fontFamily: FONTS.marker.f, fontSize: sb, lineHeight: 1.05, color: t.color ?? '#ffe14a', whiteSpace: 'nowrap', textShadow: `0 ${sb * 0.05}px 0 rgba(0,0,0,0.6), ${shadow(sb)}`}}>{B}</span>
      </div> : null}
    </At>
  );
};

// NEON: a sign that powers on with two soft flickers, then hums; the tube frame glows in the same colour.
const Neon: React.FC<{t: KitTitleProps}> = ({t}) => {
  const f = useCurrentFrame();
  const {width} = useVideoConfig();
  const fo = fontFor(t.font, 'neon', useKit());
  const ls = linesOf(t.text.toUpperCase());
  const size = t.size ? width * t.size : Math.min(width * 0.15, (width * 0.68) / (longest(ls) * fo.w));
  const c = t.color ?? '#ff3df2';
  const g = f < 10 ? interpolate(f, [0, 2, 3, 5, 6, 10], [0, 0.85, 0.35, 1, 0.6, 1], C) : 0.95 + 0.05 * Math.sin(f * 0.7);
  const glow = `0 0 ${size * 0.02}px #fff, 0 0 ${size * 0.07 * g}px ${c}, 0 0 ${size * 0.16 * g}px ${c}, 0 0 ${size * 0.34 * g}px ${c}`;
  return (
    <At t={t} rotate={t.rotate ?? -2} opacity={fadeOut(f, t.dur)}>
      <div style={{padding: `${size * 0.22}px ${size * 0.5}px`, borderRadius: size * 0.4, border: `${size * 0.045}px solid rgba(255,255,255,${0.45 + 0.5 * g})`, background: 'rgba(12,4,20,0.42)',
        boxShadow: `0 0 ${size * 0.12 * g}px ${c}, 0 0 ${size * 0.3 * g}px ${c}, inset 0 0 ${size * 0.12 * g}px ${c}`}}>
        {ls.map((l, i) => <div key={i} style={{fontFamily: fo.f, fontSize: size, lineHeight: 1.08, color: '#fff6ff', textShadow: glow, whiteSpace: 'nowrap', opacity: 0.45 + 0.55 * g}}>{l}</div>)}
      </div>
    </At>
  );
};

// BUBBLE: a comment-reply card (the brief's Comment Reply format): a generic avatar, a grey header, the question.
const Bubble: React.FC<{t: KitTitleProps}> = ({t}) => {
  const f = useCurrentFrame();
  const {width, fps} = useVideoConfig();
  const fo = fontFor(t.font, 'dmsans', useKit());
  const size = t.size ? width * t.size : width * 0.058;
  const p = spring({frame: f, fps, config: {damping: 13, stiffness: 170, mass: 0.8}});
  return (
    <At t={t} rotate={t.rotate ?? -2} scale={0.6 + 0.4 * p} opacity={Math.min(1, p * 1.6) * fadeOut(f, t.dur)} style={{alignItems: 'stretch', textAlign: 'left', width: width * 0.8}}>
      <div style={{position: 'relative', background: '#fff', borderRadius: width * 0.045, padding: `${width * 0.035}px ${width * 0.045}px ${width * 0.04}px`, boxShadow: '0 18px 40px rgba(0,0,0,0.4)'}}>
        <div style={{display: 'flex', alignItems: 'center', gap: width * 0.02, marginBottom: width * 0.018}}>
          <div style={{width: width * 0.07, height: width * 0.07, borderRadius: '50%', background: `linear-gradient(135deg, ${t.color ?? '#ff7a59'}, ${t.accent ?? '#7b61ff'})`, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
            <svg width="62%" height="62%" viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="4.3" fill="#fff" /><path d="M3.5 21.5c1.2-4.6 4.6-6.8 8.5-6.8s7.3 2.2 8.5 6.8z" fill="#fff" /></svg>
          </div>
          <span style={{fontFamily: FONTS.dmsans.f, fontWeight: 700, fontSize: width * 0.034, color: '#8a8f98'}}>{t.label ?? 'Reply to a comment'}</span>
        </div>
        <div style={{fontFamily: fo.f, fontWeight: 800, fontSize: size, lineHeight: 1.2, color: '#111'}}>{t.text}</div>
        <div style={{position: 'absolute', left: width * 0.08, bottom: -width * 0.028, width: width * 0.065, height: width * 0.065, background: '#fff', transform: 'rotate(45deg)', borderRadius: width * 0.008}} />
      </div>
    </At>
  );
};

// TAPE: a label-maker strip slides in and the embossed letters punch in one by one.
const Tape: React.FC<{t: KitTitleProps}> = ({t}) => {
  const f = useCurrentFrame();
  const {width, fps} = useVideoConfig();
  const fo = fontFor(t.font, 'mono', useKit());
  const s = t.text.toUpperCase();
  const size = t.size ? width * t.size : Math.min(width * 0.08, (width * 0.78) / (Math.max(4, s.length) * 0.62 * 1.12));
  const slide = spring({frame: f, fps, config: {damping: 18, stiffness: 150}});
  return (
    <At t={t} rotate={t.rotate ?? -3} dx={-(1 - slide) * width} opacity={fadeOut(f, t.dur)} style={{filter: 'drop-shadow(0 12px 18px rgba(0,0,0,0.45))'}}>
      <div style={{background: `linear-gradient(180deg, rgba(255,255,255,0.12), rgba(255,255,255,0) 40%, rgba(0,0,0,0.18)), ${t.color ?? '#141414'}`, padding: `${size * 0.32}px ${size * 0.7}px`,
        clipPath: 'polygon(0 12%, 1.6% 0, 98.4% 0, 100% 12%, 100% 88%, 98.4% 100%, 1.6% 100%, 0 88%)'}}>
        <span style={{fontFamily: fo.f, fontWeight: 700, fontSize: size, letterSpacing: size * 0.12, color: t.accent ?? '#fff', whiteSpace: 'pre', textShadow: `0 ${-size * 0.03}px 0 rgba(0,0,0,0.6), 0 ${size * 0.03}px 0 rgba(255,255,255,0.3)`}}>
          {s.split('').map((ch, i) => { const a = f - 5 - i * 1.1; return <span key={i} style={{display: 'inline-block', opacity: a >= 0 ? 1 : 0, transform: `scale(${a >= 0 ? interpolate(a, [0, 3], [1.35, 1], C) : 1})`}}>{ch === ' ' ? ' ' : ch}</span>; })}
        </span>
      </div>
    </At>
  );
};

// PASS: a boarding pass slides up: coloured header, the title big, fields from sub ("FROM:HOME · TO:GATE"), a barcode stub.
const Pass: React.FC<{t: KitTitleProps}> = ({t}) => {
  const f = useCurrentFrame();
  const {width, height, fps} = useVideoConfig();
  const w = width * 0.86, h = w * 0.44, mainW = w * 0.73;
  const big = linesOf(t.text.toUpperCase());
  const bs = Math.min(h * 0.42 / big.length, (mainW * 0.86) / (longest(big) * FONTS.grotesk.w));
  const fields = (t.sub ?? '').split('·').map((x) => x.trim()).filter(Boolean).map((x) => { const [k, ...v] = x.split(':'); return v.length ? {k: k.trim(), v: v.join(':').trim()} : {k: '', v: k.trim()}; });
  const p = spring({frame: f, fps, config: {damping: 15, stiffness: 120}});
  const c = t.color ?? '#1d6fff';
  const g = FONTS.grotesk.f;
  return (
    <At t={t} rotate={(t.rotate ?? -4) + (1 - p) * 14} dy={(1 - p) * height * 0.4} opacity={Math.min(1, p * 2) * fadeOut(f, t.dur)} style={{filter: 'drop-shadow(0 22px 40px rgba(0,0,0,0.45))'}}>
      <div style={{width: w, height: h, display: 'flex', borderRadius: w * 0.035, overflow: 'hidden', background: '#fbfbf8'}}>
        <div style={{width: mainW, display: 'flex', flexDirection: 'column'}}>
          <div style={{height: h * 0.2, background: c, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: `0 ${w * 0.04}px`}}>
            <span style={{fontFamily: g, fontWeight: 700, fontSize: h * 0.085, letterSpacing: h * 0.025, color: '#fff'}}>{t.label ?? 'BOARDING PASS'}</span>
            <svg width={h * 0.12} height={h * 0.12} viewBox="0 0 24 24" style={{transform: 'rotate(90deg)'}}><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" fill="#fff" /></svg>
          </div>
          <div style={{flex: 1, padding: `${h * 0.06}px ${w * 0.04}px ${h * 0.07}px`, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', textAlign: 'left'}}>
            <div>{big.map((l, i) => <div key={i} style={{fontFamily: g, fontWeight: 700, fontSize: bs, lineHeight: 1.0, color: '#101418', whiteSpace: 'nowrap'}}>{l}</div>)}</div>
            <div style={{display: 'flex', gap: w * 0.05}}>
              {fields.map((fl, i) => (
                <div key={i}>
                  <div style={{fontFamily: g, fontWeight: 700, fontSize: h * 0.058, color: '#8a929c', letterSpacing: 1}}>{fl.k}</div>
                  <div style={{fontFamily: g, fontWeight: 700, fontSize: h * 0.092, color: '#101418', whiteSpace: 'nowrap'}}>{fl.v}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div style={{flex: 1, borderLeft: `${Math.max(3, w * 0.006)}px dashed #c3c9d1`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: h * 0.05}}>
          <div style={{display: 'flex', alignItems: 'stretch', height: h * 0.56, gap: w * 0.004}}>
            {Array.from({length: 26}, (_, i) => <div key={i} style={{width: w * 0.003 * (1 + Math.floor(random(`bar${i}`) * 3.5)), background: '#141414'}} />)}
          </div>
          <span style={{fontFamily: g, fontWeight: 700, fontSize: h * 0.07, color: '#101418', letterSpacing: 2}}>{t.accent ?? 'ZONE 1'}</span>
        </div>
      </div>
    </At>
  );
};

// INK: a passport stamp thuds down: double border, rough edges and missing ink, an optional date line (sub).
const Ink: React.FC<{t: KitTitleProps}> = ({t}) => {
  const f = useCurrentFrame();
  const {width} = useVideoConfig();
  const fo = fontFor(t.font, 'stencil', useKit());
  const W0 = 600, H0 = t.sub ? 300 : 240;
  const s = t.text.toUpperCase();
  const fs = Math.min(t.sub ? 140 : 150, 500 / (Math.max(3, s.length) * fo.w));
  const w = width * (t.size ?? 0.62);
  const ink = t.color ?? '#e0262f';
  const k = f < 4 ? interpolate(f, [0, 4], [1.8, 0.95], {...C, easing: Easing.in(Easing.quad)}) : 1 - 0.05 * Math.exp(-(f - 4) / 2);
  const id = `ink${Math.round(random(`${t.text}${t.sub ?? ''}`) * 1e7)}`;
  return (
    <At t={t} rotate={t.rotate ?? -12} scale={k} opacity={interpolate(f, [0, 3], [0, 0.94], C) * fadeOut(f, t.dur)} style={{filter: 'drop-shadow(0 0 10px rgba(255,255,255,0.35))'}}>
      <svg width={w} height={(w * H0) / W0} viewBox={`0 0 ${W0} ${H0}`} style={{overflow: 'visible'}}>
        <defs>
          <filter id={id} x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves={2} seed={7} result="warp" />
            <feDisplacementMap in="SourceGraphic" in2="warp" scale={7} xChannelSelector="R" yChannelSelector="G" result="rough" />
            <feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves={2} seed={3} result="speck" />
            <feColorMatrix in="speck" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  7 0 0 0 -2.05" result="mask" />
            <feComposite in="rough" in2="mask" operator="in" />
          </filter>
        </defs>
        <g filter={`url(#${id})`}>
          <rect x={12} y={12} width={W0 - 24} height={H0 - 24} rx={28} fill="none" stroke={ink} strokeWidth={14} />
          <rect x={34} y={34} width={W0 - 68} height={H0 - 68} rx={14} fill="none" stroke={ink} strokeWidth={5} />
          <text x={W0 / 2} y={t.sub ? H0 * 0.44 : H0 * 0.52} textAnchor="middle" dominantBaseline="central" fontFamily={fo.f} fontSize={fs} fill={ink} letterSpacing={fs * 0.04}>{s}</text>
          {t.sub ? <text x={W0 / 2} y={H0 * 0.76} textAnchor="middle" dominantBaseline="central" fontFamily={FONTS.mono.f} fontWeight={700} fontSize={46} fill={ink} letterSpacing={5}>{t.sub.toUpperCase()}</text> : null}
        </g>
      </svg>
    </At>
  );
};

// ECHO: the word filled in the middle, outline copies sliding out above and below it.
const Echo: React.FC<{t: KitTitleProps}> = ({t}) => {
  const f = useCurrentFrame();
  const {width, fps} = useVideoConfig();
  const fo = fontFor(t.font, 'archivo', useKit());
  const s = t.text.toUpperCase();
  const size = t.size ? width * t.size : Math.min(width * 0.17, (width * 0.86) / (Math.max(3, s.length) * fo.w));
  const lh = size * 0.95;
  const p = spring({frame: f - 2, fps, config: {damping: 14, stiffness: 120}});
  const col = t.color ?? '#fff';
  return (
    <At t={t} rotate={t.rotate ?? 0} opacity={fadeOut(f, t.dur)} style={{width, height: lh * 5}}>
      {[-2, -1, 1, 2, 0].map((k) => {
        const y = k * lh * p + (k ? Math.sin(f * 0.12 + k) * size * 0.03 : 0);
        const st: React.CSSProperties = k === 0 ? {color: col, WebkitTextStroke: `${size * 0.06}px #111`, paintOrder: 'stroke fill', textShadow: shadow(size)} : {color: 'transparent', WebkitTextStroke: `${Math.max(2, size * 0.022)}px ${t.accent ?? col}`, opacity: 1 - Math.abs(k) * 0.32};
        return <div key={k} style={{position: 'absolute', left: '50%', top: '50%', transform: `translate(-50%, calc(-50% + ${y}px))`, fontFamily: fo.f, fontSize: size, lineHeight: 1, whiteSpace: 'nowrap', ...st}}>{s}</div>;
      })}
    </At>
  );
};

// STICKER: a die-cut word sticker (chunky colour, thick white edge) that slaps on with a wobble.
const StickerWord: React.FC<{t: KitTitleProps}> = ({t}) => {
  const f = useCurrentFrame();
  const {width, fps} = useVideoConfig();
  const fo = fontFor(t.font, 'shrikhand', useKit());
  const ls = linesOf(t.text);
  const size = t.size ? width * t.size : Math.min(width * 0.16, (width * 0.76) / (longest(ls) * fo.w));
  const p = spring({frame: f, fps, config: {damping: 9, stiffness: 170, mass: 0.7}});
  const e = fadeOut(f, t.dur, 6);
  return (
    <At t={t} rotate={(t.rotate ?? -7) - (1 - p) * 25 + Math.sin(f * 0.13) * 1.2} scale={p * (0.85 + 0.15 * e)} opacity={e} style={{filter: 'drop-shadow(0 0 1.5px rgba(0,0,0,0.6)) drop-shadow(0 14px 18px rgba(0,0,0,0.35))'}}>
      {ls.map((l, i) => <span key={i} style={{fontFamily: fo.f, fontSize: size, lineHeight: 1.08, color: t.color ?? '#ff4f8b', WebkitTextStroke: `${size * 0.2}px ${t.accent ?? '#fff'}`, paintOrder: 'stroke fill', whiteSpace: 'nowrap'}}>{l}</span>)}
    </At>
  );
};

// COUNTER: digits roll up like an odometer to the number, with a label (sub) under it.
const Counter: React.FC<{t: KitTitleProps}> = ({t}) => {
  const f = useCurrentFrame();
  const {width, fps} = useVideoConfig();
  const fo = fontFor(t.font, 'grotesk', useKit());
  const size = t.size ? width * t.size : width * 0.2;
  const ch = size * 1.1;
  const pop = spring({frame: f, fps, config: {damping: 14, stiffness: 160}});
  let j = 0;
  const cols = t.text.split('').map((c, i) => {
    if (!/\d/.test(c)) return <span key={i} style={{height: ch, lineHeight: `${ch}px`}}>{c}</span>;
    const jj = j++, d = +c, target = (1 + jj) * 10 + d;
    const p = interpolate(f, [2, 18 + jj * 5], [0, 1], {...C, easing: Easing.out(Easing.cubic)});
    return (
      <span key={i} style={{display: 'inline-block', height: ch, overflow: 'hidden'}}>
        <span style={{display: 'flex', flexDirection: 'column', transform: `translateY(${-p * target * ch}px)`}}>
          {Array.from({length: target + 1}, (_, n) => <span key={n} style={{height: ch, lineHeight: `${ch}px`}}>{n % 10}</span>)}
        </span>
      </span>
    );
  });
  return (
    <At t={t} rotate={t.rotate ?? -2} scale={0.8 + 0.2 * pop} opacity={Math.min(1, pop * 2) * fadeOut(f, t.dur)}>
      <div style={{background: 'rgba(12,12,14,0.86)', borderRadius: size * 0.3, padding: `${size * 0.06}px ${size * 0.35}px ${size * 0.16}px`, boxShadow: '0 16px 36px rgba(0,0,0,0.45)', display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
        <div style={{fontFamily: fo.f, fontWeight: 700, fontSize: size, color: '#fff', display: 'flex', fontVariantNumeric: 'tabular-nums'}}>{cols}</div>
        {t.sub ? <div style={{fontFamily: fo.f, fontWeight: 700, fontSize: size * 0.22, letterSpacing: size * 0.04, color: t.color ?? '#ffd400', marginTop: -size * 0.04, ...(t.sub.includes('\n') ? {whiteSpace: 'pre', lineHeight: 1.15} : {})}}>{t.sub}</div> : null}
      </div>
    </At>
  );
};

// BURST: a comic starburst spins behind a punchy word.
const Burst: React.FC<{t: KitTitleProps}> = ({t}) => {
  const f = useCurrentFrame();
  const {width, fps} = useVideoConfig();
  const fo = fontFor(t.font, 'bangers', useKit());
  const ls = linesOf(t.text.toUpperCase());
  const R = width * (t.size ?? 0.3);
  const size = Math.min(R * 0.62, (R * 1.5) / (longest(ls) * fo.w));
  const p = spring({frame: f, fps, config: {damping: 10, stiffness: 200, mass: 0.7}});
  const e = fadeOut(f, t.dur, 6);
  const N = 16;
  const pts = Array.from({length: N * 2}, (_, i) => { const a = (i * Math.PI) / N - Math.PI / 2; const r = i % 2 ? R * 0.74 : R * (1 + 0.08 * (random(`bu${i}`) - 0.5)); return `${R * 1.1 + Math.cos(a) * r},${R * 1.1 + Math.sin(a) * r}`; }).join(' ');
  return (
    <At t={t} rotate={t.rotate ?? -6} scale={p * (0.85 + 0.15 * e)} opacity={e}>
      <div style={{position: 'relative', width: R * 2.2, height: R * 2.2, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
        <svg width={R * 2.2} height={R * 2.2} style={{position: 'absolute', inset: 0, transform: `rotate(${f * 0.5}deg)`, filter: 'drop-shadow(0 12px 20px rgba(0,0,0,0.4))', overflow: 'visible'}}>
          <polygon points={pts} fill={t.color ?? '#ffd400'} stroke="#141414" strokeWidth={R * 0.045} strokeLinejoin="round" />
        </svg>
        <div style={{position: 'relative'}}>
          {ls.map((l, i) => <div key={i} style={{fontFamily: fo.f, fontSize: size, lineHeight: 0.95, color: t.accent ?? '#ff3b30', WebkitTextStroke: `${size * 0.1}px #141414`, paintOrder: 'stroke fill', whiteSpace: 'nowrap', textShadow: `${size * 0.04}px ${size * 0.05}px 0 #141414`}}>{l}</div>)}
        </div>
      </div>
    </At>
  );
};

// CUTOUT: a full-frame colour panel with the word knocked out of it, so the footage plays
// inside the letters; the letters settle from big to their size, and at the end the panel blows up and fades away
// to give the footage back. color: the panel; accent: the sub line's ink; font: condensed faces show the most footage.
const safeId = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, '');
const Cutout: React.FC<{t: KitTitleProps}> = ({t}) => {
  const f = useCurrentFrame();
  const {width, height, fps} = useVideoConfig();
  const kit = useKit();
  const id = safeId(`cut${React.useId()}`);
  const ls = linesOf(t.text.toUpperCase());
  const fnt = fontFor(t.font, 'anton', kit);
  const size = t.size ? width * t.size : Math.min(width * 0.52, (width * 0.94) / (longest(ls) * fnt.w * 1.04), (height * 0.42) / ls.length);
  const settle = spring({frame: f, fps, config: {damping: 16, stiffness: 120}});
  const ts = 1.9 - 0.9 * settle;
  const outK = interpolate(f, [t.dur - 9, t.dur], [0, 1], {...C, easing: Easing.in(Easing.cubic)});
  const cy = height * (t.y ?? 0.46), lh = size * 0.94, top = cy - ((ls.length - 1) * lh) / 2;
  const panel = t.color ?? '#ffd400';
  const ink = t.accent ?? '#141414';
  const text = (extra: React.SVGProps<SVGTextElement>) => ls.map((l, i) => <text key={i} x={width / 2} y={top + i * lh} textAnchor="middle" dominantBaseline="central" style={{fontFamily: fnt.f, fontWeight: 800, fontSize: size}} {...extra}>{l}</text>);
  return (
    <AbsoluteFill style={{opacity: Math.min(interpolate(f, [0, 6], [0, 1], {...C, easing: Easing.out(Easing.quad)}), 1 - outK), transform: `scale(${1 + outK * 0.9})`}}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{position: 'absolute', inset: 0}}>
        <defs>
          <mask id={id} maskUnits="userSpaceOnUse" x={0} y={0} width={width} height={height}>
            <rect width={width} height={height} fill="#fff" />
            <g transform={`translate(${width / 2} ${cy}) scale(${ts}) translate(${-width / 2} ${-cy})`}>{text({fill: '#000'})}</g>
          </mask>
        </defs>
        <rect width={width} height={height} fill={panel} mask={`url(#${id})`} />
        <g transform={`translate(${width / 2} ${cy}) scale(${ts}) translate(${-width / 2} ${-cy})`}>{text({fill: 'none', stroke: 'rgba(255,255,255,0.85)', strokeWidth: size * 0.012})}</g>
      </svg>
      {t.sub ? <div style={{position: 'absolute', left: 0, right: 0, top: top + (ls.length - 0.5) * lh + size * 0.12, textAlign: 'center', opacity: interpolate(f, [8, 14], [0, 1], C),
        fontFamily: kit.body, fontWeight: 800, fontSize: width * 0.05, letterSpacing: width * 0.006, color: ink, textTransform: 'uppercase'}}>{t.sub}</div> : null}
    </AbsoluteFill>
  );
};


// ---------- holiday kit ----------
// GIFTTAG: a paper gift tag on a twine loop swings in from above and settles, with a small line (sub, e.g. "TO: YOU")
// over the main words. color: the tag (kraft by default); accent: the twine and the hole's eyelet.
const GiftTag: React.FC<{t: KitTitleProps}> = ({t}) => {
  const f = useCurrentFrame();
  const {width, height, fps} = useVideoConfig();
  const kit = useKit();
  const fo = fontFor(t.font, 'serif', kit);
  const ls = linesOf(t.text);
  const tw = width * (t.size ?? 0.62), th = tw * (0.42 + 0.16 * Math.max(0, ls.length - 1)) + (t.sub ? tw * 0.1 : 0);
  const size = Math.min(tw * 0.2, (tw * 0.74) / (longest(ls) * fo.w * 0.92));
  const cx = width * (t.x ?? 0.5), cy = height * (t.y ?? 0.3);
  const drop = spring({frame: f, fps, config: {damping: 12, stiffness: 110}});
  const swing = (t.rotate ?? -4) + 16 * Math.exp(-f / 14) * Math.cos(f / 4.2) + Math.sin(f / 22) * 1.5;
  const e = fadeOut(f, t.dur, 8);
  const tag = t.color ?? '#d9b07c', twine = t.accent ?? '#d6202f';
  const lum = (h: string) => { const m = h.replace('#', '').match(/../g); return m ? (0.299 * parseInt(m[0], 16) + 0.587 * parseInt(m[1], 16) + 0.114 * parseInt(m[2], 16)) / 255 : 1; };
  const ink = lum(tag) < 0.5 ? '#fff8ec' : '#3a2414';
  const hole = tw * 0.06;
  const pin = cy - th / 2 - height * 0.12; // the twine's top, off the tag
  return (
    <AbsoluteFill style={{opacity: e}}>
      <div style={{position: 'absolute', left: cx, top: pin - height * 0.25 * (1 - drop), transformOrigin: '0 0', transform: `rotate(${swing}deg)`}}>
        <svg width={tw} height={height * 0.12 + tw * 0.1} style={{position: 'absolute', left: -tw / 2, top: 0, overflow: 'visible'}}>
          <path d={`M${tw / 2} 0 L${tw / 2 - tw * 0.05} ${height * 0.12 + hole * 1.4} M${tw / 2} 0 L${tw / 2 + tw * 0.05} ${height * 0.12 + hole * 1.4}`} stroke={twine} strokeWidth={width * 0.006} strokeLinecap="round" strokeDasharray={`${width * 0.012} ${width * 0.008}`} />
          <path d={`M${tw / 2} 0 L${tw / 2 - tw * 0.05} ${height * 0.12 + hole * 1.4} M${tw / 2} 0 L${tw / 2 + tw * 0.05} ${height * 0.12 + hole * 1.4}`} stroke="#fff" strokeWidth={width * 0.006} strokeLinecap="round" strokeDasharray={`${width * 0.008} ${width * 0.012}`} strokeDashoffset={-width * 0.012} />
        </svg>
        <div style={{position: 'absolute', left: -tw / 2, top: height * 0.12, width: tw, height: th, background: `linear-gradient(160deg, ${tag}, ${tag} 60%, rgba(0,0,0,0.08))`, backgroundColor: tag,
          clipPath: `polygon(${tw * 0.16}px 0, ${tw - tw * 0.16}px 0, 100% ${tw * 0.12}px, 100% 100%, 0 100%, 0 ${tw * 0.12}px)`, boxShadow: '0 20px 40px rgba(0,0,0,0.45)',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', paddingTop: hole * 1.6, boxSizing: 'border-box', filter: 'drop-shadow(0 14px 22px rgba(0,0,0,0.4))'}}>
          <div style={{position: 'absolute', left: tw / 2 - hole / 2, top: hole * 0.5, width: hole, height: hole, borderRadius: '50%', background: '#2a1a10', boxShadow: `0 0 0 ${hole * 0.28}px ${twine}`}} />
          {t.sub ? <div style={{fontFamily: kit.body, fontWeight: 800, fontSize: tw * 0.058, letterSpacing: tw * 0.012, color: twine, textTransform: 'uppercase', marginBottom: tw * 0.01}}>{t.sub}</div> : null}
          {ls.map((l, i) => <div key={i} style={{fontFamily: fo.f, fontWeight: 800, fontSize: size, lineHeight: 1.02, color: ink, whiteSpace: 'nowrap'}}>{l}</div>)}
        </div>
      </div>
    </AbsoluteFill>
  );
};

// RIBBON: a satin ribbon band unrolls across the frame with the words on it, a bow pops onto its left end, and at the
// end the band rolls away to the right. color: the ribbon; accent: the words.
const RibbonBand: React.FC<{t: KitTitleProps}> = ({t}) => {
  const f = useCurrentFrame();
  const {width, height, fps} = useVideoConfig();
  const kit = useKit();
  const fo = fontFor(t.font ?? 'kit', 'anton', kit);
  const ls = linesOf(t.text.toUpperCase());
  const size = t.size ? width * t.size : Math.min(width * 0.17, (width * 0.74) / (longest(ls) * fo.w));
  const bh = size * (1.45 + 0.95 * (ls.length - 1)) + (t.sub ? size * 0.55 : 0);
  const cy = height * (t.y ?? 0.3);
  const rib = t.color ?? '#c8102e', gold = '#e8c26a';
  const open = interpolate(f, [0, 10], [0, 1], {...C, easing: Easing.out(Easing.cubic)});
  const close = interpolate(f, [t.dur - 8, t.dur], [0, 1], {...C, easing: Easing.in(Easing.cubic)});
  const bow = spring({frame: f - 8, fps, config: {damping: 9, stiffness: 180, mass: 0.6}});
  const wave = (x: number) => Math.sin(x / width * Math.PI * 2 + f / 10) * bh * 0.04;
  const N = 24, pts: string[] = [];
  for (let i = 0; i <= N; i++) { const x = (i / N) * width; pts.push(`${x},${cy - bh / 2 + wave(x)}`); }
  for (let i = N; i >= 0; i--) { const x = (i / N) * width; pts.push(`${x},${cy + bh / 2 + wave(x)}`); }
  const clipL = close * width, clipR = open * width;
  const bx = width * 0.085, by = cy + wave(bx);
  return (
    <AbsoluteFill>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{position: 'absolute', inset: 0, filter: 'drop-shadow(0 14px 18px rgba(0,0,0,0.4))'}}>
        <defs>
          <linearGradient id="ribsheen" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.28" /><stop offset="0.45" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity="0.22" />
          </linearGradient>
          <clipPath id="ribclip"><rect x={clipL} y={0} width={Math.max(0, clipR - clipL)} height={height} /></clipPath>
        </defs>
        <g clipPath="url(#ribclip)">
          <polygon points={pts.join(' ')} fill={rib} />
          <polygon points={pts.join(' ')} fill="url(#ribsheen)" />
          <polyline points={pts.slice(0, N + 1).join(' ')} fill="none" stroke={gold} strokeWidth={width * 0.007} transform={`translate(0 ${bh * 0.08})`} />
          <polyline points={pts.slice(N + 1).join(' ')} fill="none" stroke={gold} strokeWidth={width * 0.007} transform={`translate(0 ${-bh * 0.08})`} />
        </g>
      </svg>
      <div style={{position: 'absolute', left: clipL, width: Math.max(0, clipR - clipL), top: cy - bh / 2, height: bh, overflow: 'hidden'}}>
        <div style={{position: 'absolute', left: -clipL, width, top: 0, height: bh, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', paddingLeft: width * 0.13, boxSizing: 'border-box'}}>
          {ls.map((l, i) => <div key={i} style={{fontFamily: fo.f, fontWeight: 800, fontSize: size, lineHeight: 0.98, color: t.accent ?? '#fff', whiteSpace: 'nowrap', textShadow: `0 ${size * 0.04}px 0 rgba(0,0,0,0.25)`}}>{l}</div>)}
          {t.sub ? <div style={{fontFamily: kit.body, fontWeight: 800, fontSize: size * 0.32, letterSpacing: size * 0.05, color: gold, marginTop: size * 0.06}}>{t.sub}</div> : null}
        </div>
      </div>
      <div style={{position: 'absolute', left: bx, top: by, transform: `translate(-50%, -50%) scale(${Math.max(0, bow) * (1 - close)}) rotate(-8deg)`}}><BowSvg size={bh * 1.55} color={rib} /></div>
    </AbsoluteFill>
  );
};

// STACKBOX: the hook as two short stacked lines, each on its own box, in the same
// font and size as the captions. A line starting with "!" sits on the red box with white text; the others on a white box
// with black text. *word* in a white line turns red (the highlight: one or two words at most). accent: the red, #EC1D1D
// or #B61B1C, one per video. No rotation; a quick fade-in, like CapCut's default text.
const StackBox: React.FC<{t: KitTitleProps}> = ({t}) => {
  const f = useCurrentFrame();
  const {width} = useVideoConfig();
  const kit = useKit();
  const fam = t.font ? fontFor(t.font, 'poppins', kit).f : kit.display;
  const size = width * (t.size ?? 0.056);
  const red = t.accent ?? '#EC1D1D';
  const o = interpolate(f, [0, 4], [0, 1], C) * fadeOut(f, t.dur, 6);
  const sc = interpolate(f, [0, 5], [0.94, 1], {...C, easing: Easing.out(Easing.cubic)});
  return (
    <At t={t} rotate={0} scale={sc} opacity={o} style={{gap: size * 0.16}}>
      {linesOf(t.text).map((l, i) => {
        const onRed = l.startsWith('!');
        const parts = (onRed ? l.slice(1) : l).split(/(\*[^*]+\*)/).filter(Boolean);
        return (
          <div key={i} style={{background: onRed ? red : '#FFFFFF', borderRadius: size * 0.16, padding: `${size * 0.08}px ${size * 0.32}px ${size * 0.1}px`, whiteSpace: 'nowrap',
            fontFamily: fam, fontWeight: 700, fontSize: size, lineHeight: 1.25, color: onRed ? '#FFFFFF' : '#000000', boxShadow: '0 4px 14px rgba(0,0,0,0.18)'}}>
            {parts.map((x, j) => (x.startsWith('*') && x.endsWith('*') && x.length > 2 ? <span key={j} style={{color: red}}>{x.slice(1, -1)}</span> : <span key={j}>{x}</span>))}
          </div>
        );
      })}
    </At>
  );
};

export const TITLE_STYLES: Record<string, React.FC<{t: KitTitleProps}>> = {
  slam: Slam, highlight: Highlight, marker: Marker, typewriter: Typewriter, reveal: Reveal, strike: Strike, neon: Neon, bubble: Bubble,
  tape: Tape, pass: Pass, ink: Ink, echo: Echo, sticker: StickerWord, counter: Counter, burst: Burst, cutout: Cutout,
  gifttag: GiftTag, ribbon: RibbonBand, stackbox: StackBox,
};
export const KitTitle: React.FC<{t: KitTitleProps}> = ({t}) => {
  const S = TITLE_STYLES[t.style ?? ''];
  return S ? <S t={t} /> : null;
};

// ---------- frames for app recordings (inserts[].frame) ----------
// `screen` is the recording with its privacy masks, filling its parent; `under` is the take, filling its parent.
// device: iphone (rounded, the original look) or android (a generic flat phone with a punch-hole camera and no brand).
// Use the Android body only around a recording made on an Android phone: an iPhone recording shows iOS inside it.
// aspect: the recording's width / height, so the screen box matches it and the privacy masks stay on their spot.
export type FrameProps = {kind: string; screen: React.ReactNode; screen2?: React.ReactNode; under?: React.ReactNode; color?: string; label?: string; device?: string; aspect?: number};
const colors = (c: string | undefined, d: string) => { const [a, b] = (c ?? d).split(','); return [a, b ?? a]; };
const Phone: React.FC<{w: number; device?: string; aspect?: number; children: React.ReactNode}> = ({w, device, aspect, children}) => {
  if (device === 'android') {
    const bez = w * 0.022, h = w / (aspect ?? 0.45);
    const btn = (top: number, len: number): React.CSSProperties => ({position: 'absolute', right: -w * 0.014, top: h * top, width: w * 0.016, height: h * len, borderRadius: w * 0.01, background: 'linear-gradient(90deg, #1c1d21, #3a3d44)'});
    return (
      <div style={{position: 'relative', width: w + bez * 2, height: h + bez * 2, borderRadius: w * 0.075, background: 'linear-gradient(145deg, #2c2e33, #121316)', padding: bez, boxSizing: 'border-box', boxShadow: '0 40px 80px rgba(0,0,0,0.5), inset 0 0 0 2px #41444c'}}>
        <div style={btn(0.17, 0.08)} /><div style={btn(0.3, 0.15)} />
        <div style={{position: 'relative', width: '100%', height: '100%', borderRadius: w * 0.056, overflow: 'hidden', background: '#000'}}>
          {children}
          <div style={{position: 'absolute', left: '50%', top: w * 0.032, width: w * 0.042, height: w * 0.042, marginLeft: -w * 0.021, borderRadius: '50%', background: '#050506', boxShadow: 'inset 0 0 0 2px #1f2126'}} />
        </div>
      </div>
    );
  }
  const bez = w * 0.03, h = w / (aspect ?? 0.4615);
  return (
    <div style={{width: w + bez * 2, height: h + bez * 2, borderRadius: w * 0.12, background: '#0d0d0f', padding: bez, boxSizing: 'border-box', boxShadow: '0 40px 80px rgba(0,0,0,0.5), inset 0 0 0 3px #2a2a2e'}}>
      <div style={{position: 'relative', width: '100%', height: '100%', borderRadius: w * 0.095, overflow: 'hidden', background: '#000'}}>{children}</div>
    </div>
  );
};

// FLAT: the phone swings in from the right, straight, with a glare sweeping across its glass.
const FlatFrame: React.FC<FrameProps> = ({screen, under, device, aspect}) => {
  const f = useCurrentFrame();
  const {fps, width} = useVideoConfig();
  const p = spring({frame: f, fps, config: {damping: 15, stiffness: 110}});
  const glare = interpolate(f, [8, 28], [-130, 130], C);
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#000'}}>
      {under ? <AbsoluteFill style={{filter: 'brightness(0.5) saturate(1.05)'}}>{under}</AbsoluteFill> : null}
      <AbsoluteFill style={{display: 'flex', alignItems: 'center', justifyContent: 'center', perspective: 1800}}>
        <div style={{transform: `translateX(${(1 - p) * width * 0.8}px) translateY(${Math.sin(f / 24) * 5}px) rotateY(${(1 - p) * -35}deg)`}}>
          <Phone w={width * 0.56} device={device} aspect={aspect}>
            {screen}
            <div style={{position: 'absolute', inset: 0, background: 'linear-gradient(115deg, rgba(255,255,255,0) 42%, rgba(255,255,255,0.22) 50%, rgba(255,255,255,0) 58%)', transform: `translateX(${glare}%)`}} />
          </Phone>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// PIP: the recording full screen, the speaker in a round bubble at the top of the 4:5 area (more of us on screen).
const PipFrame: React.FC<FrameProps & {pos?: string}> = ({screen, under, color, pos, aspect}) => {
  const f = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const bh = width / (aspect ?? 0.4615);
  const zoom = interpolate(f, [0, 10], [1.06, 1], {...C, easing: Easing.out(Easing.cubic)});
  const b = spring({frame: f - 3, fps, config: {damping: 12, stiffness: 160}});
  const safeTop = (height - width * 1.25) / 2, d = width * 0.34;
  const left = pos?.includes('r') ? width * 0.94 - d : width * 0.06;
  const top = pos?.startsWith('b') ? height - safeTop - d - width * 0.03 : safeTop + width * 0.04;
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#000'}}>
      <div style={{position: 'absolute', left: 0, top: (height - bh) / 2, width, height: bh, transform: `scale(${zoom})`}}>{screen}</div>
      {under ? <div style={{position: 'absolute', left, top, width: d, height: d, borderRadius: '50%', overflow: 'hidden', border: `${width * 0.012}px solid ${color ?? '#fff'}`, boxShadow: '0 16px 36px rgba(0,0,0,0.5)', transform: `scale(${b})`}}>
        <div style={{position: 'absolute', inset: 0}}>{under}</div>
      </div> : null}
    </AbsoluteFill>
  );
};

// DUO: the take slides into the left half and the phone rises in a coloured right half.
const DuoFrame: React.FC<FrameProps> = ({screen, under, color, device, aspect}) => {
  const f = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const p = spring({frame: f, fps, config: {damping: 18, stiffness: 120}});
  const lw = width * (1 - 0.5 * p);
  const [c1, c2] = colors(color, '#ffb703,#fb5607');
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#000'}}>
      <div style={{position: 'absolute', left: 0, top: 0, bottom: 0, width: lw, overflow: 'hidden'}}>
        <div style={{position: 'absolute', top: 0, bottom: 0, left: (lw - width) / 2, width}}>{under}</div>
      </div>
      <div style={{position: 'absolute', top: 0, bottom: 0, left: lw, right: 0, background: `linear-gradient(160deg, ${c1}, ${c2})`, borderLeft: `${width * 0.008}px solid #fff`, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden'}}>
        <div style={{position: 'absolute', inset: 0, backgroundImage: 'radial-gradient(rgba(255,255,255,0.24) 2.5px, transparent 3px)', backgroundSize: '34px 34px'}} />
        <div style={{flex: 'none', transform: `translateY(${(1 - p) * height * 0.3}px) rotate(${3 * (1 - p)}deg)`}}><Phone w={width * 0.4} device={device} aspect={aspect}>{screen}</Phone></div>
      </div>
    </AbsoluteFill>
  );
};

// STAGE: the phone on a colour gradient with a drifting dot grid and an optional label chip (works for full inserts too).
// A blank label (" ") keeps the chip's room for a stopwatch but draws nothing.
const StageFrame: React.FC<FrameProps> = ({screen, color, label, device, aspect}) => {
  const f = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const p = spring({frame: f, fps, config: {damping: 14, stiffness: 110}});
  const chip = spring({frame: f - 6, fps, config: {damping: 12, stiffness: 160}});
  const [c1, c2] = colors(color, '#7b2ff7,#f107a3');
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: `linear-gradient(165deg, ${c1}, ${c2})`}}>
      <AbsoluteFill style={{backgroundImage: 'radial-gradient(rgba(255,255,255,0.2) 2.5px, transparent 3px)', backgroundSize: '44px 44px', backgroundPosition: `${f * 0.6}px ${f * 0.6}px`}} />
      <AbsoluteFill style={{display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: width * 0.03}}>
        {label ? <div style={{fontFamily: FONTS.grotesk.f, fontWeight: 700, fontSize: width * 0.045, letterSpacing: 2, color: '#141414', background: '#fff', padding: `${width * 0.014}px ${width * 0.04}px`, borderRadius: 99, transform: `scale(${chip})`, boxShadow: '0 10px 24px rgba(0,0,0,0.3)', visibility: label.trim() ? 'visible' : 'hidden'}}>{label}</div> : null}
        <div style={{transform: `translateY(${(1 - p) * height * 0.5 + Math.sin(f / 22) * 6}px) scale(${0.92 + 0.08 * p})`}}><Phone w={width * (label ? 0.5 : 0.54)} device={device} aspect={aspect}>{screen}</Phone></div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// TILT: the original floating, tilted phone over the dimmed take, here so it can take the Android body too.
const TiltFrame: React.FC<FrameProps> = ({screen, under, device, aspect}) => {
  const f = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const rise = spring({frame: f, fps, config: {damping: 14, stiffness: 120}});
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#000'}}>
      {under ? <AbsoluteFill style={{filter: 'brightness(0.62) saturate(1.1)'}}>{under}</AbsoluteFill> : null}
      <AbsoluteFill style={{display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
        <div style={{transform: `translateY(${(1 - rise) * height * 0.5 + Math.sin(f / 22) * 6}px) rotate(${-2 + Math.sin(f / 40)}deg)`}}><Phone w={width * 0.52} device={device} aspect={aspect}>{screen}</Phone></div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// PAIR: an iPhone and an Android phone side by side, each with its own recording (screen, screen2), with name chips:
// for the "works with iPhone and Android" line. screen2 must be a real Android recording.
const PairFrame: React.FC<FrameProps> = ({screen, screen2, under, color, aspect}) => {
  const f = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const a = spring({frame: f, fps, config: {damping: 15, stiffness: 120}});
  const b = spring({frame: f - 5, fps, config: {damping: 15, stiffness: 120}});
  const [c1, c2] = colors(color, '#0f172a,#1e3a8a');
  const pw = width * 0.4;
  const chip = (txt: string, k: number) => <div style={{marginTop: width * 0.03, fontFamily: FONTS.grotesk.f, fontWeight: 700, fontSize: width * 0.042, letterSpacing: 1, color: '#141414', background: '#fff', padding: `${width * 0.01}px ${width * 0.035}px`, borderRadius: 99, transform: `scale(${k})`, boxShadow: '0 8px 20px rgba(0,0,0,0.3)'}}>{txt}</div>;
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: under ? '#000' : `linear-gradient(165deg, ${c1}, ${c2})`}}>
      {under ? <AbsoluteFill style={{filter: 'brightness(0.45) saturate(1.05)'}}>{under}</AbsoluteFill> : null}
      <AbsoluteFill style={{display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: width * 0.02}}>
        <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', transform: `translateY(${(1 - a) * height * 0.5}px) rotate(${-5 + Math.sin(f / 30)}deg)`}}>
          <Phone w={pw} aspect={aspect}>{screen}</Phone>{chip('iPhone', spring({frame: f - 12, fps, config: {damping: 12, stiffness: 170}}))}
        </div>
        <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', transform: `translateY(${(1 - b) * height * 0.5}px) rotate(${5 - Math.sin(f / 30)}deg)`}}>
          <Phone w={pw} device="android">{screen2 ?? screen}</Phone>{chip('Android', spring({frame: f - 16, fps, config: {damping: 12, stiffness: 170}}))}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const FRAMES: Record<string, React.FC<FrameProps>> = {tilt: TiltFrame, flat: FlatFrame, pip: PipFrame, duo: DuoFrame, stage: StageFrame, pair: PairFrame};
export const KitFrame: React.FC<FrameProps> = (p) => { const F = FRAMES[p.kind] ?? FlatFrame; return <F {...p} />; };

// ---------- accents (look.accents) ----------
// stops, icon: the route accent's places and vehicle.
export type KitAccent = {type: string; from: number; dur: number; x?: number; y?: number; r?: number; dir?: string; rotate?: number; text?: string; sub?: string; color?: string; stops?: string[]; icon?: string; ticks?: number[]; strike?: boolean; under?: boolean};

// ARROW: a hand-drawn curved arrow draws itself toward (x, y) from `dir`, with an optional handwritten label at its tail.
const ArrowAccent: React.FC<{a: KitAccent}> = ({a}) => {
  const f = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const D: Record<string, [number, number]> = {left: [-1, -0.45], right: [1, -0.45], up: [0.35, -1], down: [0.35, 1], upleft: [-0.75, -0.75], upright: [0.75, -0.75], downleft: [-0.75, 0.75], downright: [0.75, 0.75]};
  const [ux0, uy0] = D[a.dir ?? 'upleft'] ?? D.upleft;
  const n = Math.hypot(ux0, uy0), ux = ux0 / n, uy = uy0 / n;
  const L = width * (a.r ?? 0.24);
  const tx = width * (a.x ?? 0.5), ty = height * (a.y ?? 0.5);
  const ex = tx + ux * width * 0.02, ey = ty + uy * width * 0.02; // stop just short of the target
  const sx = tx + ux * L, sy = ty + uy * L;
  const cx = (sx + ex) / 2 - uy * L * 0.3, cy = (sy + ey) / 2 + ux * L * 0.3;
  const vx = ex - cx, vy = ey - cy, vn = Math.hypot(vx, vy), hl = L * 0.2;
  const head = [28, -28].map((deg) => { const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return [ex - hl * (c * vx - s * vy) / vn, ey - hl * (s * vx + c * vy) / vn]; });
  const p = interpolate(f, [0, 9], [0, 1], {...C, easing: Easing.out(Easing.quad)});
  const q = interpolate(f, [8, 12], [0, 1], C);
  const col = a.color ?? '#ffe14a', sw = width * 0.016;
  const shaft = `M${sx} ${sy} Q${cx} ${cy} ${ex} ${ey}`, tip = `M${head[0][0]} ${head[0][1]} L${ex} ${ey} L${head[1][0]} ${head[1][1]}`;
  const draw = (d: string, k: number, stroke: string, w: number) => <path d={d} fill="none" stroke={stroke} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - k} />;
  const fs = width * 0.068;
  return (
    <AbsoluteFill style={{opacity: fadeOut(f, a.dur, 6)}}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{position: 'absolute', inset: 0}}>
        {draw(shaft, p, 'rgba(0,0,0,0.4)', sw * 1.9)}{draw(tip, q, 'rgba(0,0,0,0.4)', sw * 1.9)}
        {draw(shaft, p, col, sw)}{draw(tip, q, col, sw)}
      </svg>
      {a.text ? <div style={{position: 'absolute', left: sx + ux * fs * 0.6, top: sy + uy * fs * 0.7, transform: `translate(${ux < -0.3 ? '-100%' : ux > 0.3 ? '0%' : '-50%'}, -50%) rotate(-4deg)`, opacity: p,
        fontFamily: FONTS.marker.f, fontSize: fs, color: col, whiteSpace: 'nowrap', textShadow: `0 ${fs * 0.05}px 0 rgba(0,0,0,0.6), 0 0 ${fs * 0.3}px rgba(0,0,0,0.5)`}}>{a.text}</div> : null}
    </AbsoluteFill>
  );
};

// CIRCLE: a hand-drawn loop scribbles itself around (x, y).
const CircleAccent: React.FC<{a: KitAccent}> = ({a}) => {
  const f = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const cx = width * (a.x ?? 0.5), cy = height * (a.y ?? 0.5), rx = width * (a.r ?? 0.14), ry = rx * 0.82;
  const th0 = -1.9, turns = 1.12, N = 70;
  const d = Array.from({length: N + 1}, (_, i) => {
    const u = i / N, th = th0 + u * turns * Math.PI * 2, w = 1 + 0.05 * Math.sin(3 * th + 1) + 0.03 * Math.sin(5 * th) + 0.07 * u;
    return `${i ? 'L' : 'M'}${cx + Math.cos(th) * rx * w} ${cy + Math.sin(th) * ry * w}`;
  }).join(' ');
  const p = interpolate(f, [0, 11], [0, 1], {...C, easing: Easing.inOut(Easing.quad)});
  const sw = width * 0.013, col = a.color ?? '#ff3b30';
  return (
    <AbsoluteFill style={{opacity: fadeOut(f, a.dur, 6)}}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{position: 'absolute', inset: 0}}>
        <path d={d} fill="none" stroke="rgba(0,0,0,0.4)" strokeWidth={sw * 1.9} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - p} />
        <path d={d} fill="none" stroke={col} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - p} />
      </svg>
    </AbsoluteFill>
  );
};

// SPOTLIGHT: everything but a soft circle at (x, y) dims.
const SpotAccent: React.FC<{a: KitAccent}> = ({a}) => {
  const f = useCurrentFrame();
  const {width} = useVideoConfig();
  const r = width * (a.r ?? 0.2);
  return <AbsoluteFill style={{opacity: Math.min(interpolate(f, [0, 6], [0, 1], C), fadeOut(f, a.dur, 6)), background: `radial-gradient(circle at ${(a.x ?? 0.5) * 100}% ${(a.y ?? 0.5) * 100}%, rgba(0,0,0,0) ${r}px, rgba(0,0,0,0.64) ${r + width * 0.1}px)`}} />;
};

// CONFETTI: a small burst of paper bits from (x, y) that falls away (for a win: found it, arrived, set up).
const ConfettiAccent: React.FC<{a: KitAccent}> = ({a}) => {
  const f = useCurrentFrame();
  const {width, height, fps} = useVideoConfig();
  const t = f / fps, x0 = width * (a.x ?? 0.5), y0 = height * (a.y ?? 0.45), g = width * 1.9;
  const cols = (a.color ?? '#ffd400,#ff3b77,#3bc9ff,#38d96b,#ffffff').split(',');
  const o = 1 - interpolate(f, [a.dur * 0.6, a.dur], [0, 1], C);
  return (
    <AbsoluteFill style={{opacity: o}}>
      {Array.from({length: 30}, (_, i) => {
        const ang = -Math.PI / 2 + (random(`ca${i}`) - 0.5) * Math.PI * 1.15, sp = width * (0.55 + random(`cs${i}`) * 0.75);
        const x = x0 + Math.cos(ang) * sp * t, y = y0 + Math.sin(ang) * sp * t + 0.5 * g * t * t;
        const rot = random(`cr${i}`) * 360 + t * (220 + random(`cv${i}`) * 420) * (i % 2 ? 1 : -1);
        const round = i % 3 === 0, s = width * (round ? 0.018 : 0.016);
        return <div key={i} style={{position: 'absolute', left: x, top: y, width: s, height: round ? s : s * 1.9, borderRadius: round ? '50%' : 2, background: cols[i % cols.length],
          transform: `translate(-50%, -50%) rotate(${rot}deg) scaleY(${round ? 1 : Math.cos(t * 9 + i)})`, boxShadow: '0 2px 4px rgba(0,0,0,0.25)'}} />;
      })}
    </AbsoluteFill>
  );
};

// LOWER: a lower third: coloured bar, the name on a dark block, a line about them on a white block.
const LowerAccent: React.FC<{a: KitAccent}> = ({a}) => {
  const f = useCurrentFrame();
  const {width, height, fps} = useVideoConfig();
  const kit = useKit();
  const bar = spring({frame: f, fps, config: {damping: 16, stiffness: 160}});
  const p1 = interpolate(f, [2, 10], [0, 1], {...C, easing: Easing.out(Easing.cubic)}), p2 = interpolate(f, [7, 15], [0, 1], {...C, easing: Easing.out(Easing.cubic)});
  const e = interpolate(f, [a.dur - 9, a.dur - 1], [1, 0], C);
  const ns = width * 0.075, ss = width * 0.042;
  return (
    <div style={{position: 'absolute', left: width * (a.x ?? 0.07), top: height * (a.y ?? 0.6), display: 'flex', alignItems: 'stretch', gap: width * 0.018}}>
      <div style={{width: width * 0.014, background: a.color ?? '#ffd400', transform: `scaleY(${bar * e})`, transformOrigin: 'top', borderRadius: 99}} />
      <div style={{display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: width * 0.01}}>
        <div style={{clipPath: `inset(0 ${100 - 100 * Math.min(p1, e)}% 0 0)`, background: 'rgba(14,14,16,0.88)', padding: `${ns * 0.1}px ${ns * 0.3}px`}}>
          <span style={{fontFamily: kit.display, fontWeight: 800, fontSize: ns, color: '#fff', textTransform: 'uppercase', lineHeight: 1.08, whiteSpace: 'nowrap'}}>{a.text}</span>
        </div>
        {a.sub ? <div style={{clipPath: `inset(0 ${100 - 100 * Math.min(p2, e)}% 0 0)`, background: '#fff', padding: `${ss * 0.2}px ${ss * 0.45}px`}}>
          <span style={{fontFamily: kit.body, fontWeight: 700, fontSize: ss, color: '#141414', whiteSpace: 'nowrap'}}>{a.sub}</span>
        </div> : null}
      </div>
    </div>
  );
};

// CHAPTER: a tilted colour strip slides across with a chapter name ("PART 2" · "THE FIX").
const ChapterAccent: React.FC<{a: KitAccent}> = ({a}) => {
  const f = useCurrentFrame();
  const {width, height, fps} = useVideoConfig();
  const kit = useKit();
  const p = spring({frame: f, fps, config: {damping: 18, stiffness: 140}});
  const q = interpolate(f, [a.dur - 8, a.dur], [0, 1], {...C, easing: Easing.in(Easing.cubic)});
  const h = width * 0.13;
  const txt: React.CSSProperties = {fontFamily: kit.display, fontWeight: 800, fontSize: h * 0.5, color: '#141414', textTransform: 'uppercase', whiteSpace: 'nowrap'};
  return (
    <div style={{position: 'absolute', left: -width * 0.05, right: -width * 0.05, top: height * (a.y ?? 0.22), height: h, transform: `translateX(${(1 - p) * width - q * width * 1.1}px) rotate(${a.rotate ?? -3}deg)`,
      background: a.color ?? '#ffd400', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: width * 0.03, boxShadow: '0 14px 30px rgba(0,0,0,0.35)'}}>
      <span style={txt}>{a.text}</span>
      {a.sub ? <><span style={{width: h * 0.12, height: h * 0.12, borderRadius: '50%', background: '#141414'}} /><span style={txt}>{a.sub}</span></> : null}
    </div>
  );
};

// CALLOUT: a spec callout. A dot pulses on a part of the product at (x, y), a line draws out
// at 45° and then along, and a label card (text, sub) slides out of its end. dir: upright | upleft | downright | downleft
// (where the label goes); r: the line's length, a fraction of the width.
const CalloutAccent: React.FC<{a: KitAccent}> = ({a}) => {
  const f = useCurrentFrame();
  const {width, height, fps} = useVideoConfig();
  const kit = useKit();
  const d = a.dir ?? ((a.x ?? 0.5) < 0.5 ? 'upright' : 'upleft');
  const sy = d.startsWith('down') ? 1 : -1;
  const px = width * (a.x ?? 0.5), py = height * (a.y ?? 0.5);
  // The label's rough width at full size. It goes on the asked side unless the other side has more room; if it still
  // doesn't fit, the line gets shorter (down to 0.08 of the width), then the label smaller (down to 0.6).
  // a long two-word-or-more label that won't fit on one line wraps onto two (wide faces like bungee)
  const words = (a.text ?? '').split(' ');
  const twoLines = words.length > 1 && (a.text ?? '').length * width * 0.058 * kit.w * 1.15 * 0.6 > width * 0.36;
  const half = Math.ceil(words.length / 2);
  const label = twoLines ? `${words.slice(0, half).join(' ')}\n${words.slice(half).join(' ')}` : (a.text ?? '');
  const longestLine = Math.max(...label.split('\n').map((l) => l.length));
  const need = Math.max(longestLine * width * 0.058 * kit.w * 1.15, (a.sub ?? '').length * width * 0.034 * 0.6) + width * 0.07;
  const roomFor = (side: number, len: number) => (side > 0 ? width * 0.97 - (px + len + width * 0.012) : px - len - width * 0.012 - width * 0.03);
  let L = width * (a.r ?? 0.17);
  let sx = d.endsWith('left') ? -1 : 1;
  if (roomFor(sx, L) < need && roomFor(-sx, L) > roomFor(sx, L)) sx = -sx;
  if (roomFor(sx, L) < need) L = Math.max(width * 0.08, L - (need - roomFor(sx, L)));
  const k = Math.max(0.6, Math.min(1, roomFor(sx, L) / need));
  const qx = px + sx * L * 0.42, qy = py + sy * L * 0.42, rx = qx + sx * L * 0.58, ry = qy;
  const col = a.color ?? '#ffd400';
  const dot = spring({frame: f, fps, config: {damping: 11, stiffness: 220}});
  const line = interpolate(f, [4, 13], [0, 1], {...C, easing: Easing.out(Easing.cubic)});
  const card = interpolate(f, [11, 19], [0, 1], {...C, easing: Easing.out(Easing.cubic)});
  const out = fadeOut(f, a.dur, 7);
  const ring = (f % 26) / 26;
  const sw = width * 0.008, ts = width * 0.058 * k, ss = width * 0.034 * k;
  return (
    <AbsoluteFill style={{opacity: out}}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{position: 'absolute', inset: 0}}>
        <path d={`M${px} ${py} L${qx} ${qy} L${rx} ${ry}`} fill="none" stroke="rgba(0,0,0,0.45)" strokeWidth={sw * 2.2} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - line} />
        <path d={`M${px} ${py} L${qx} ${qy} L${rx} ${ry}`} fill="none" stroke={col} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - line} />
        <circle cx={px} cy={py} r={width * (0.016 + 0.05 * ring)} fill="none" stroke={col} strokeWidth={sw * 0.7} opacity={(1 - ring) * dot} />
        <circle cx={px} cy={py} r={width * 0.016 * dot} fill={col} stroke="rgba(0,0,0,0.5)" strokeWidth={sw * 0.5} />
      </svg>
      <div style={{position: 'absolute', left: rx + sx * width * 0.012, top: ry, transform: `translate(${sx > 0 ? '0' : '-100%'}, -50%)`,
        clipPath: sx > 0 ? `inset(0 ${100 - card * 100}% 0 0)` : `inset(0 0 0 ${100 - card * 100}%)`,
        background: 'rgba(12,12,14,0.86)', borderTop: `${width * 0.006}px solid ${col}`, borderRadius: width * 0.012, padding: `${ts * 0.18}px ${ts * 0.32}px ${ts * 0.22}px`,
        display: 'flex', flexDirection: 'column', alignItems: sx > 0 ? 'flex-start' : 'flex-end', boxShadow: '0 10px 24px rgba(0,0,0,0.4)'}}>
        <span style={{fontFamily: kit.display, fontWeight: 800, fontSize: ts, lineHeight: 1.05, color: '#fff', textTransform: 'uppercase', whiteSpace: 'pre', textAlign: sx > 0 ? 'left' : 'right'}}>{label}</span>
        {a.sub ? <span style={{fontFamily: kit.body, fontWeight: 700, fontSize: ss, lineHeight: 1.2, color: col, whiteSpace: 'nowrap', marginTop: ss * 0.15}}>{a.sub}</span> : null}
      </div>
    </AbsoluteFill>
  );
};

// ROUTE: a trip drawn on a dark glass card: the places (stops) as pins, a dashed path that
// draws itself from one to the next while a plane, train, car or boat (icon) travels along it, each pin popping as it
// arrives; text: an optional header ("KOREA · 2025"). y: the card's centre.
const ICONS: Record<string, string> = {
  plane: 'M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z',
  train: 'M12 2c-4 0-8 .5-8 4v9.5C4 17.43 5.57 19 7.5 19L6 20.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 19c1.93 0 3.5-1.57 3.5-3.5V6c0-3.5-3.58-4-8-4zM7.5 17c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm3.5-7H6V6h5v4zm2 0V6h5v4h-5zm3.5 7c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z',
  car: 'M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z',
  ship: 'M20 21c-1.39 0-2.78-.47-4-1.32-2.44 1.71-5.56 1.71-8 0C6.78 20.53 5.39 21 4 21H2v2h2c1.38 0 2.74-.35 4-.99 2.52 1.29 5.48 1.29 8 0 1.26.65 2.62.99 4 .99h2v-2h-2zM3.95 19H4c1.6 0 3.02-.88 4-2 .98 1.12 2.4 2 4 2s3.02-.88 4-2c.98 1.12 2.4 2 4 2h.05l1.89-6.68c.08-.26.06-.54-.06-.78s-.34-.42-.6-.5L20 10.62V6c0-1.1-.9-2-2-2h-3V1H9v3H6c-1.1 0-2 .9-2 2v4.62l-1.29.42c-.26.08-.48.26-.6.5s-.15.52-.06.78L3.95 19zM6 6h12v3.97L12 8 6 9.97V6z',
};
const RouteAccent: React.FC<{a: KitAccent}> = ({a}) => {
  const f = useCurrentFrame();
  const {width, height, fps} = useVideoConfig();
  const kit = useKit();
  const stops = (a.stops ?? ['HOME', 'AWAY']).slice(0, 4);
  const n = stops.length, col = a.color ?? '#ffd400';
  const cw = width * 0.86, ch = width * (a.text ? 0.4 : 0.34), cx0 = (width - cw) / 2, cy = height * (a.y ?? 0.3), top = cy - ch / 2;
  const midY = top + ch * (a.text ? 0.58 : 0.5);
  const pts = stops.map((_, i) => [cx0 + cw * (0.12 + (0.76 * i) / Math.max(1, n - 1)), midY + (i % 2 ? -1 : 1) * width * 0.035]);
  // the path: quadratic arcs bowing upward between neighbouring pins, sampled so the icon can ride it at constant speed
  const samples: [number, number][] = [];
  const stopAt: number[] = [0];
  for (let i = 0; i + 1 < n; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], qx = (x0 + x1) / 2, qy = Math.min(y0, y1) - width * 0.09;
    for (let k = i ? 1 : 0; k <= 40; k++) { const u = k / 40; samples.push([(1 - u) ** 2 * x0 + 2 * (1 - u) * u * qx + u * u * x1, (1 - u) ** 2 * y0 + 2 * (1 - u) * u * qy + u * u * y1]); }
    stopAt.push(samples.length - 1);
  }
  const len = [0];
  for (let i = 1; i < samples.length; i++) len.push(len[i - 1] + Math.hypot(samples[i][0] - samples[i - 1][0], samples[i][1] - samples[i - 1][1]));
  const total = len[len.length - 1] || 1;
  const card = spring({frame: f, fps, config: {damping: 16, stiffness: 150}});
  const u = interpolate(f, [8, Math.max(20, a.dur * 0.62)], [0, 1], {...C, easing: Easing.inOut(Easing.cubic)});
  const at = u * total;
  let j = 0; while (j + 1 < samples.length && len[j + 1] < at) j++;
  const seg = Math.max(1e-6, (len[j + 1] ?? len[j]) - len[j]), w = Math.min(1, (at - len[j]) / seg);
  const nx = samples[Math.min(j + 1, samples.length - 1)], ix = samples[j][0] + (nx[0] - samples[j][0]) * w, iy = samples[j][1] + (nx[1] - samples[j][1]) * w;
  const ang = (Math.atan2(nx[1] - samples[j][1], nx[0] - samples[j][0]) * 180) / Math.PI;
  const drawn = samples.slice(0, j + 1).concat([[ix, iy]]);
  const icon = a.icon ?? 'plane', ir = width * 0.04;
  const longestStop = Math.max(...stops.map((x) => x.length));
  const ls = width * Math.min(n > 3 ? 0.04 : 0.048, 0.5 / Math.max(1, longestStop * kit.w * (n > 2 ? 1.25 : 1)));
  return (
    <AbsoluteFill style={{opacity: fadeOut(f, a.dur, 8)}}>
      <div style={{position: 'absolute', left: cx0, top, width: cw, height: ch, borderRadius: width * 0.04, background: 'rgba(10,12,16,0.74)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)',
        boxShadow: '0 18px 40px rgba(0,0,0,0.45), inset 0 0 0 2px rgba(255,255,255,0.12)', transform: `translateY(${(1 - card) * width * 0.25}px) scale(${0.9 + 0.1 * card})`, opacity: Math.min(1, card * 1.4)}}>
        {a.text ? <div style={{position: 'absolute', left: cw * 0.06, top: ch * 0.08, fontFamily: kit.body, fontWeight: 800, fontSize: width * 0.036, letterSpacing: width * 0.006, color: 'rgba(255,255,255,0.8)', textTransform: 'uppercase'}}>{a.text}</div> : null}
      </div>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{position: 'absolute', inset: 0, opacity: card}}>
        <polyline points={samples.map((p) => p.join(',')).join(' ')} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth={width * 0.006} strokeDasharray={`${width * 0.014} ${width * 0.012}`} strokeLinecap="round" />
        <polyline points={drawn.map((p) => p.join(',')).join(' ')} fill="none" stroke={col} strokeWidth={width * 0.008} strokeDasharray={`${width * 0.014} ${width * 0.012}`} strokeLinecap="round" />
        {pts.map(([x, y], i) => {
          const reached = len[stopAt[i]] <= at + 0.5;
          const p = reached ? spring({frame: f - (8 + (len[stopAt[i]] / total) * (Math.max(20, a.dur * 0.62) - 8)), fps, config: {damping: 10, stiffness: 220}}) : 0;
          return <g key={i}><circle cx={x} cy={y} r={width * 0.02} fill="rgba(255,255,255,0.25)" /><circle cx={x} cy={y} r={width * 0.02 * Math.max(0.001, p)} fill={col} stroke="#fff" strokeWidth={width * 0.005} /></g>;
        })}
        <g transform={`translate(${ix} ${iy})`}>
          <circle r={ir} fill={col} stroke="#fff" strokeWidth={width * 0.005} />
          <g transform={`rotate(${icon === 'plane' ? ang + 90 : 0}) scale(${(ir * 1.25) / 24}) translate(-12 -12)`}><path d={ICONS[icon] ?? ICONS.plane} fill="#141414" /></g>
        </g>
      </svg>
      {pts.map(([x, y], i) => {
        const reached = len[stopAt[i]] <= at + 0.5;
        const tx = i === 0 ? `${-width * 0.03}px` : i === n - 1 ? `calc(-100% + ${width * 0.03}px)` : '-50%'; // the end names lean inward, so they stay on the card
        return <div key={i} style={{position: 'absolute', left: x, top: y + width * (i % 2 ? -0.075 : 0.07), transform: `translate(${tx}, -50%)`, opacity: reached ? 1 : 0.35,
          fontFamily: kit.display, fontWeight: 800, fontSize: ls, color: '#fff', textTransform: 'uppercase', whiteSpace: 'nowrap', textShadow: '0 2px 6px rgba(0,0,0,0.6)'}}>{stops[i]}</div>;
      })}
    </AbsoluteFill>
  );
};


// ---------- holiday accents ----------
// A satin bow (two loops, two tails and a knot), drawn around its centre; used by the bow accent and the ribbon title.
export const BowSvg: React.FC<{size: number; color: string}> = ({size, color}) => {
  const id = safeId(`bow${React.useId()}`);
  return (
    <svg width={size} height={size} viewBox="-50 -50 100 100" style={{overflow: 'visible', filter: 'drop-shadow(0 6px 8px rgba(0,0,0,0.35))'}}>
      <defs>
        <radialGradient id={id} cx="0.35" cy="0.3" r="0.8"><stop offset="0" stopColor="#fff" stopOpacity="0.45" /><stop offset="0.5" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity="0.3" /></radialGradient>
      </defs>
      {[1, -1].map((k) => (
        <g key={`t${k}`}>
          <path d={`M0 4 L${k * 14} 44 L${k * 22} 36 L${k * 28} 46 L${k * 10} 2 Z`} fill={color} />
          <path d={`M0 4 L${k * 14} 44 L${k * 22} 36 L${k * 28} 46 L${k * 10} 2 Z`} fill={`url(#${id})`} />
        </g>
      ))}
      {[1, -1].map((k) => (
        <g key={`l${k}`}>
          <path d={`M0 0 C${k * 12} -30 ${k * 46} -32 ${k * 44} -8 C${k * 42} 10 ${k * 14} 8 0 0 Z`} fill={color} />
          <path d={`M0 0 C${k * 12} -30 ${k * 46} -32 ${k * 44} -8 C${k * 42} 10 ${k * 14} 8 0 0 Z`} fill={`url(#${id})`} />
          <path d={`M${k * 6} -3 C${k * 16} -18 ${k * 32} -20 ${k * 34} -8`} fill="none" stroke="rgba(0,0,0,0.25)" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      ))}
      <ellipse cx="0" cy="0" rx="9" ry="10" fill={color} /><ellipse cx="0" cy="0" rx="9" ry="10" fill={`url(#${id})`} />
    </svg>
  );
};

// BOW: a ribbon bow pops onto (x, y) with a little wobble, to wrap whatever is under it. r: its size; color.
const BowAccent: React.FC<{a: KitAccent}> = ({a}) => {
  const f = useCurrentFrame();
  const {width, height, fps} = useVideoConfig();
  const p = spring({frame: f, fps, config: {damping: 8, stiffness: 190, mass: 0.6}});
  const wob = Math.sin(f / 5) * 4 * Math.exp(-f / 20);
  return (
    <AbsoluteFill style={{opacity: fadeOut(f, a.dur, 6)}}>
      <div style={{position: 'absolute', left: width * (a.x ?? 0.5), top: height * (a.y ?? 0.4), transform: `translate(-50%, -50%) rotate(${(a.rotate ?? -6) + wob}deg) scale(${p})`}}>
        <BowSvg size={width * (a.r ?? 0.3)} color={a.color ?? '#c8102e'} />
      </div>
    </AbsoluteFill>
  );
};

// GIFTLIST: a paper gift list (text: its heading) whose lines (stops) get ticked off one after another over the accent's
// time, each with a drawn check and a line through it (strike: false leaves the line out, for a list of what's included); for "less searching, more checking names off your list". color: the checks.
const GiftListAccent: React.FC<{a: KitAccent}> = ({a}) => {
  const f = useCurrentFrame();
  const {width, height, fps} = useVideoConfig();
  const kit = useKit();
  const items = (a.stops ?? ['Mom', 'Dad', 'Grandpa']).slice(0, 6);
  const n = items.length, col = a.color ?? '#1f9d55';
  const cw = width * (a.r ?? 0.66), lh = width * 0.088, ch = lh * (n + 1.25);
  const card = spring({frame: f, fps, config: {damping: 13, stiffness: 140}});
  const first = 10, step = Math.max(8, (a.dur - first - 14) / Math.max(1, n));
  const fs = Math.min(width * 0.055, (cw * 0.62) / (Math.max(...items.map((x) => x.length)) * 0.6));
  return (
    <AbsoluteFill style={{opacity: fadeOut(f, a.dur, 8)}}>
      <div style={{position: 'absolute', left: width * (a.x ?? 0.5), top: height * (a.y ?? 0.4), width: cw, height: ch, transform: `translate(-50%, -50%) translateY(${(1 - card) * width * 0.3}px) rotate(${(a.rotate ?? -3) * card}deg)`,
        opacity: Math.min(1, card * 1.5), background: '#fbf6ea', borderRadius: width * 0.012, boxShadow: '0 22px 44px rgba(0,0,0,0.45)',
        backgroundImage: `repeating-linear-gradient(transparent 0, transparent ${lh - 2}px, rgba(70,120,200,0.25) ${lh - 2}px, rgba(70,120,200,0.25) ${lh}px)`, backgroundPosition: `0 ${lh * 0.62}px`}}>
        <div style={{position: 'absolute', left: cw * 0.08, top: 0, bottom: 0, width: 2, background: 'rgba(220,60,60,0.45)'}} />
        <div style={{position: 'absolute', left: cw * 0.14, top: lh * 0.12, fontFamily: FONTS.marker.f, fontSize: lh * 0.62, color: '#c8102e'}}>{a.text ?? 'GIFT LIST'}</div>
        {items.map((it, i) => {
          const tf = f - (a.ticks?.[i] !== undefined ? a.ticks[i] * fps : first + i * step); // ticks: seconds after the list appears, one per line
          const k = interpolate(tf, [0, 7], [0, 1], {...C, easing: Easing.out(Easing.quad)});
          const strike = a.strike === false ? 0 : interpolate(tf, [5, 11], [0, 1], C);
          const y = lh * (1.25 + i);
          return (
            <div key={i} style={{position: 'absolute', left: cw * 0.14, right: cw * 0.06, top: y, height: lh, display: 'flex', alignItems: 'center', gap: lh * 0.3}}>
              <div style={{position: 'relative', width: lh * 0.52, height: lh * 0.52, border: `${width * 0.004}px solid #3a3a3a`, borderRadius: lh * 0.08, flex: 'none'}}>
                <svg width={lh * 0.9} height={lh * 0.9} viewBox="0 0 10 10" style={{position: 'absolute', left: -lh * 0.12, top: -lh * 0.3, overflow: 'visible'}}>
                  <path d="M1.5 5.2 L4 7.8 L9 1.2" fill="none" stroke={col} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - k} />
                </svg>
              </div>
              <div style={{position: 'relative', fontFamily: kit.body, fontWeight: 800, fontSize: fs, color: '#2a2a2a', whiteSpace: 'nowrap'}}>
                {it}
                <div style={{position: 'absolute', left: 0, top: '54%', height: width * 0.005, width: `${strike * 100}%`, background: 'rgba(40,40,40,0.75)', borderRadius: 2}} />
              </div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

// SNOW: soft flakes falling over the whole frame, nearer ones bigger and faster; r: how much snow (1 is the default).
const SnowAccent: React.FC<{a: KitAccent}> = ({a}) => {
  const f = useCurrentFrame();
  const {width, height, fps} = useVideoConfig();
  const t = f / fps, n = Math.round(70 * (a.r ?? 1));
  const o = Math.min(interpolate(f, [0, 12], [0, 1], C), fadeOut(f, a.dur, 12));
  return (
    <AbsoluteFill style={{opacity: o, pointerEvents: 'none'}}>
      {Array.from({length: n}, (_, i) => {
        const z = random(`sz${i}`), s = width * (0.004 + z * 0.012), v = height * (0.05 + z * 0.12);
        const y = ((random(`sy${i}`) * height * 1.2 + v * t) % (height * 1.2)) - height * 0.1;
        const x = random(`sx${i}`) * width + Math.sin(t * (0.6 + z) + i) * width * 0.025;
        return <div key={i} style={{position: 'absolute', left: x, top: y, width: s, height: s, borderRadius: '50%', opacity: 0.55 + z * 0.4,
          background: 'radial-gradient(circle, rgba(255,255,255,1) 0%, rgba(255,255,255,0.85) 45%, rgba(255,255,255,0) 72%)', filter: z < 0.25 ? `blur(${width * 0.0015}px)` : undefined}} />;
      })}
    </AbsoluteFill>
  );
};

// LIGHTS: a string of holiday lights swagged across the frame at y (by default just inside the top of the 4:5 area);
// the bulbs light up left to right, then twinkle. color: the bulbs, comma-separated.
const LightsAccent: React.FC<{a: KitAccent}> = ({a}) => {
  const f = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const cols = (a.color ?? '#ff3b3b,#ffd34d,#3ddc84,#5ec8ff,#ff8fc8').split(',');
  const y0 = height * (a.y ?? 0.165), sag = width * 0.05, swags = 2, n = 15;
  const yAt = (x: number) => y0 + sag * Math.sin(((x / width) * swags) % 1 * Math.PI);
  const wire = Array.from({length: 61}, (_, i) => { const x = (i / 60) * width; return `${i ? 'L' : 'M'}${x} ${yAt(x)}`; }).join(' ');
  const o = fadeOut(f, a.dur, 10);
  return (
    <AbsoluteFill style={{opacity: o}}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{position: 'absolute', inset: 0}}>
        <path d={wire} fill="none" stroke="#1c2a1c" strokeWidth={width * 0.004} />
      </svg>
      {Array.from({length: n}, (_, i) => {
        const x = ((i + 0.5) / n) * width, y = yAt(x);
        const on = interpolate(f, [i * 1.2, i * 1.2 + 4], [0, 1], C);
        const tw = 0.7 + 0.3 * Math.sin(f / 6 + random(`lt${i}`) * 6.28);
        const c = cols[i % cols.length], bw = width * 0.022;
        return (
          <div key={i} style={{position: 'absolute', left: x, top: y, transform: `translate(-50%, 0) rotate(${(random(`lr${i}`) - 0.5) * 30}deg)`, transformOrigin: '50% 0'}}>
            <div style={{width: bw * 0.55, height: bw * 0.45, margin: '0 auto', background: '#2b2b2b', borderRadius: 2}} />
            <div style={{width: bw, height: bw * 1.45, borderRadius: '50% 50% 50% 50% / 40% 40% 60% 60%', background: on > 0 ? c : '#555', opacity: 0.35 + 0.65 * on * tw,
              boxShadow: on > 0 ? `0 0 ${bw * 1.2 * tw}px ${bw * 0.5 * tw}px ${c}` : undefined}} />
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

// SPARKLE: four-point stars twinkle around (x, y) within r, to make something shine. color: the stars.
const SparkleAccent: React.FC<{a: KitAccent}> = ({a}) => {
  const f = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const cx = width * (a.x ?? 0.5), cy = height * (a.y ?? 0.45), R = width * (a.r ?? 0.25), col = a.color ?? '#ffe08a';
  const o = fadeOut(f, a.dur, 6);
  return (
    <AbsoluteFill style={{opacity: o}}>
      {Array.from({length: 12}, (_, i) => {
        const ang = random(`pa${i}`) * Math.PI * 2, d = R * (0.35 + random(`pd${i}`) * 0.65);
        const ph = (f + random(`pp${i}`) * 30) % 30, k = Math.sin((ph / 30) * Math.PI);
        const s = width * (0.05 + random(`ps${i}`) * 0.06) * k;
        return (
          <svg key={i} width={s} height={s} viewBox="-10 -10 20 20" style={{position: 'absolute', left: cx + Math.cos(ang) * d - s / 2, top: cy + Math.sin(ang) * d - s / 2, transform: `rotate(${f * 2 + i * 20}deg)`, overflow: 'visible',
            filter: `drop-shadow(0 0 ${width * 0.008}px ${col})`}}>
            <path d="M0 -10 Q1.6 -1.6 10 0 Q1.6 1.6 0 10 Q-1.6 1.6 -10 0 Q-1.6 -1.6 0 -10 Z" fill="#fff" />
            <path d="M0 -6 Q1 -1 6 0 Q1 1 0 6 Q-1 1 -6 0 Q-1 -1 0 -6 Z" fill={col} />
          </svg>
        );
      })}
    </AbsoluteFill>
  );
};

const ACCENTS: Record<string, React.FC<{a: KitAccent}>> = {arrow: ArrowAccent, circle: CircleAccent, spotlight: SpotAccent, confetti: ConfettiAccent, lower: LowerAccent, chapter: ChapterAccent, callout: CalloutAccent, route: RouteAccent,
  bow: BowAccent, giftlist: GiftListAccent, snow: SnowAccent, lights: LightsAccent, sparkle: SparkleAccent};
export const KitAccentView: React.FC<{a: KitAccent}> = ({a}) => { const A = ACCENTS[a.type]; return A ? <A a={a} /> : null; };

// PROGRESS: a thin bar at the top of the 4:5 area that fills over the video, with dots at the chapter marks and the
// current chapter's name above it. `from`/`dur` limit it to part of the video.
export type KitProgress = {color?: string; size?: number;  /* the label and bar, times the usual size */ from?: number; dur?: number; marks?: {from: number; text: string}[]};
export const Progress: React.FC<{p: KitProgress; total: number}> = ({p, total}) => {
  const f = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const kit = useKit();
  const safeTop = (height - width * 1.25) / 2, z = p.size ?? 1, h = width * 0.011 * (1 + (z - 1) / 2), col = p.color ?? '#ffd400';
  const marks = p.marks ?? [];
  const cur = [...marks].reverse().find((m) => m.from <= f);
  return (
    <div style={{position: 'absolute', left: width * 0.07, top: safeTop + width * 0.03, width: width * 0.86}}>
      <div style={{height: width * 0.045 * z, fontFamily: kit.body, fontWeight: 800, fontSize: width * 0.032 * z, letterSpacing: 2, color: '#fff', textTransform: 'uppercase', textShadow: '0 2px 6px rgba(0,0,0,0.7)',
        opacity: cur ? interpolate(f - cur.from, [0, 6], [0, 1], C) : 0}}>{cur?.text}</div>
      <div style={{position: 'relative', height: h, borderRadius: h, background: 'rgba(255,255,255,0.3)', boxShadow: '0 2px 8px rgba(0,0,0,0.35)'}}>
        <div style={{position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.min(1, f / Math.max(1, total - 1)) * 100}%`, borderRadius: h, background: col}} />
        {marks.map((m, i) => <div key={i} style={{position: 'absolute', left: `${(m.from / total) * 100}%`, top: -h * 0.6, width: h * 2.2, height: h * 2.2, marginLeft: -h * 1.1, borderRadius: '50%', boxSizing: 'border-box',
          background: f >= m.from ? col : 'rgba(255,255,255,0.75)', border: `${h * 0.3}px solid rgba(0,0,0,0.35)`}} />)}
      </div>
    </div>
  );
};

// ---------- caption styles (look.captionStyle: wordbox | minimal | fill) ----------
type CapProps = {text: string; words?: number[]; width: number; y: number; height: number; color?: string};
const activeWord = (words: number[] | undefined, f: number) => { let i = -1; (words ?? []).forEach((w, j) => { if (w <= f) i = j; }); return i; };

// WORDBOX: chunks of up to three words, the word being said sitting in a coloured box.
export const WordBox: React.FC<CapProps> = ({text, words, width, y, height, color}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const kit = useKit();
  const toks = text.split(' ');
  const i = activeWord(words, f);
  const size = Math.round(width * 0.072 * Math.min(1, (0.76 / kit.w) * 1.15));
  const pop = interpolate(f, [0, 4], [0.86, 1], C);
  const bp = spring({frame: f - (words?.[i] ?? 0), fps, config: {damping: 12, stiffness: 220}});
  return (
    <div style={{position: 'absolute', left: width * 0.06, right: width * 0.06, top: height * y, transform: `translateY(-50%) scale(${pop})`, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: `${size * 0.08}px ${size * 0.18}px`}}>
      {toks.map((tk, j) => {
        const on = j === i;
        return <span key={j} style={{fontFamily: kit.display, fontWeight: 800, fontSize: size, lineHeight: 1.18, textTransform: 'uppercase', color: '#fff', padding: `0 ${size * 0.14}px`, borderRadius: size * 0.18,
          background: on ? color ?? '#7b2ff7' : 'transparent', transform: on ? `scale(${0.88 + 0.12 * bp}) rotate(-2deg)` : undefined, boxShadow: on ? '0 8px 18px rgba(0,0,0,0.35)' : undefined,
          WebkitTextStroke: on ? undefined : `${size * 0.14}px #000`, paintOrder: 'stroke fill', textShadow: `0 ${size * 0.05}px ${size * 0.16}px rgba(0,0,0,0.5)`}}>{tk}</span>;
      })}
    </div>
  );
};

// MINIMAL: clean sentence subtitles in the body face, no box, a soft shadow (reads like a modern doc).
export const Minimal: React.FC<CapProps> = ({text, width, y, height, color}) => {
  const f = useCurrentFrame();
  const kit = useKit();
  const size = Math.round(width * 0.05);
  return (
    <div style={{position: 'absolute', left: width * 0.09, right: width * 0.09, top: height * y, transform: `translateY(calc(-50% + ${interpolate(f, [0, 5], [8, 0], C)}px))`, textAlign: 'center', opacity: interpolate(f, [0, 4], [0, 1], C)}}>
      <span style={{fontFamily: kit.body, fontWeight: 700, fontSize: size, lineHeight: 1.3, color: color ?? '#fff', textShadow: '0 2px 3px rgba(0,0,0,0.7), 0 0 18px rgba(0,0,0,0.5)'}}>{text}</span>
    </div>
  );
};

// FILL: outlined words that fill with colour as they are said.
export const FillWords: React.FC<CapProps> = ({text, words, width, y, height, color}) => {
  const f = useCurrentFrame();
  const kit = useKit();
  const toks = text.split(' ');
  const size = Math.round(width * 0.074 * Math.min(1, (0.76 / kit.w) * 1.15));
  return (
    <div style={{position: 'absolute', left: width * 0.06, right: width * 0.06, top: height * y, transform: 'translateY(-50%)', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: `0 ${size * 0.26}px`, filter: 'drop-shadow(0 3px 6px rgba(0,0,0,0.55))'}}>
      {toks.map((tk, j) => {
        const said = (words?.[j] ?? 0) <= f;
        return <span key={j} style={{fontFamily: kit.display, fontWeight: 800, fontSize: size, lineHeight: 1.12, textTransform: 'uppercase', color: said ? color ?? '#ffe14a' : 'rgba(255,255,255,0)',
          WebkitTextStroke: said ? `${size * 0.12}px #000` : `${size * 0.035}px #fff`, paintOrder: 'stroke fill'}}>{tk}</span>;
      })}
    </div>
  );
};

// OUTLINE: the spoken words as 1-2 line subtitles, white text with a thick black
// outline and no box, in the hook's font and size (look.font poppins). The same style holds for the whole video.
export const Outline: React.FC<CapProps> = ({text, width, y, height, color}) => {
  const kit = useKit();
  const size = Math.round(width * 0.056);
  return (
    <div style={{position: 'absolute', left: width * 0.14, right: width * 0.14, top: height * y, transform: 'translateY(-50%)', textAlign: 'center', textWrap: 'balance'} as React.CSSProperties}>
      <span style={{fontFamily: kit.display, fontWeight: 700, fontSize: size, lineHeight: 1.24, color: color ?? '#FFFFFF', WebkitTextStroke: `${size * 0.2}px #000000`, paintOrder: 'stroke fill'}}>{text}</span>
    </div>
  );
};

// ---------- duets ----------
// SPEAKER TAG: in a two-voice video, a small name chip in the speaker's colour sits just above the captions and flips
// to the other name when the other voice takes over, so a viewer can follow the back-and-forth.
export const SpeakerTag: React.FC<{name: string; color: string; since: number; y: number}> = ({name, color, since, y}) => {
  const f = useCurrentFrame();
  const {width, height, fps} = useVideoConfig();
  const kit = useKit();
  const p = spring({frame: f - since, fps, config: {damping: 13, stiffness: 200}});
  const fs = width * 0.04;
  const dark = /^#(f|e|d)/i.test(color);
  return (
    <div style={{position: 'absolute', left: 0, right: 0, top: height * y, display: 'flex', justifyContent: 'center', transform: `translateY(-50%) perspective(${width}px) rotateX(${(1 - p) * 85}deg)`, opacity: Math.min(1, p * 1.6)}}>
      <div style={{display: 'flex', alignItems: 'center', gap: fs * 0.45, background: color, borderRadius: fs, padding: `${fs * 0.22}px ${fs * 0.7}px`, boxShadow: '0 8px 20px rgba(0,0,0,0.35)'}}>
        <span style={{width: fs * 0.5, height: fs * 0.5, borderRadius: '50%', background: dark ? '#141414' : '#fff', opacity: 0.55 + 0.45 * Math.abs(Math.sin(((f - since) / fps) * Math.PI * 1.6))}} />
        <span style={{fontFamily: kit.body, fontWeight: 800, fontSize: fs, letterSpacing: fs * 0.12, color: dark ? '#141414' : '#fff', textTransform: 'uppercase', whiteSpace: 'nowrap'}}>{name}</span>
      </div>
    </div>
  );
};
