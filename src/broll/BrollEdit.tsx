// A video cut from the user's own B-roll to a narrated script.
// House rules: no music; own footage is image only (no volume on its shots); AI clips may
// keep their sound effects, faded over 4 frames at each cut so nothing clicks.
// One generic composition: everything comes from edits/<folder>/edit.json, which
// scripts/broll-build.mjs writes from Claude's shot plan and the voice's word times.
// Render: npx remotion render src/index.ts BrollEdit renders/<folder>.mp4 --props=edits/<folder>/edit.json
import React from 'react';
import {AbsoluteFill, Audio, Easing, Freeze, Img, interpolate, OffthreadVideo, random, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig, type CalculateMetadataFunction} from 'remotion';
import {loadFont} from '@remotion/google-fonts/Montserrat';
import {loadFont as loadCaveat} from '@remotion/google-fonts/Caveat';
import {HOLIDAY_FRAMES} from './holidayFrames';
import {FONTS, KitCtx, kitOf, useKit, KitTitle, KitFrame, KitAccentView, Progress, WordBox, Minimal, FillWords, Outline, SpeakerTag, type KitAccent, type KitProgress} from './kit';

const {fontFamily} = loadFont('normal', {weights: ['700', '800'], subsets: ['latin']});
const {fontFamily: handFont} = loadCaveat('normal', {weights: ['700'], subsets: ['latin']});

export type BrollShot = {
  src: string; // path inside public/
  from: number; // first frame in the edit
  dur: number; // frames in the edit
  trimBefore: number; // frames skipped at the start of the clip (edit fps)
  rate: number; // playback rate (below 1 stretches a short clip)
  zoom?: [number, number]; // scale at the first and last frame, for a slow push
  focus?: [number, number]; // object-position in %, for cropping a wide clip to vertical
  volume?: number; // the clip's sound (AI clips only), muted when absent
  fit?: 'cover' | 'blur' | 'contain'; // blur: whole frame over a blurred copy; contain: whole frame on a flat colour
  background?: string; // the flat colour behind a 'contain' shot (match a product photo's own background)
  kind?: 'video' | 'image'; // a still image is held for the whole shot (usually with a slow zoom)
  // Looks. One of these at most per shot:
  phone?: BrollLayer; // this shot (an app screen recording) plays inside a phone frame over this footage
  split?: BrollLayer; // this shot fills the top half, this second clip the bottom half
  snapshot?: {label?: string; rotate?: number}; // this shot as a framed snapshot over a blurred copy of itself
  // Frosted blur over parts of an app recording (street addresses, pop-ups), in % of the source frame.
  // Frosted boxes in % of the source frame; from/to (seconds in the source clip) limit one to part of the shot.
  // tone 'dark' blends with dark surfaces (a logo on a black strap); track [[sourceSec, x, y], ...] moves the box with the camera.
  // label: instead of a frosted box, a label-maker strip with this text, turned by rotate
  // (degrees, about its centre), stuck over a card's printed cash stake with the brief's swap (CLOSEST WINS LUNCH).
  mask?: {x: number; y: number; w: number; h: number; from?: number; to?: number; tone?: 'dark'; track?: ([number, number, number] | [number, number, number, number])[]; label?: string; rotate?: number; color?: string; ink?: string}[]; // a 4th track value sets the width there (0 hides it)
  size?: [number, number]; // source width and height, needed to place the masks
  freeze?: number; // frames into the shot where the picture freezes (with a white flash) until the cut
  // Look kit: how an app recording is framed (tilt = the original phone; flat, pip, duo, stage in kit.tsx),
  // its colours ("#c1,#c2") and a label chip (stage); a grade for this shot only (a flashback, a colour change).
  frame?: string; frameColor?: string; frameLabel?: string; grade?: string;
  device?: string; // iphone | android: the phone body in the kit frames (android only around an Android recording)
  pair?: BrollLayer & {mask?: BrollShot['mask']; size?: [number, number]}; // the Android recording beside this one (frame: pair)
  // Motion kit: how this shot comes in over its first frames: zoom (punches in from big and blurred),
  // whip / whipup (slides in with a motion blur, sideways or up), spin (turns in from a tilt). No frames from the shot
  // before are needed, so it never shows a stray frame.
  enter?: 'zoom' | 'whip' | 'whipup' | 'spin';
  // Turn a shot filmed sideways upright (90 or -90 degrees). It fills the width (times the zoom)
  // over a blurred copy of itself, since the turned frame is wider than tall.
  rotate?: number;
};
// The source clip's time (seconds) on frame f of a shot, for masks that cover only part of it.
const srcTime = (shot: BrollShot, f: number, fps: number) => ((shot.trimBefore ?? 0) + f * (shot.rate ?? 1)) / fps;
const maskOn = (m: {from?: number; to?: number}, t: number) => (m.from === undefined || t >= m.from) && (m.to === undefined || t < m.to);
const maskStyle: React.CSSProperties = {position: 'absolute', backdropFilter: 'blur(22px)', WebkitBackdropFilter: 'blur(22px)', background: 'rgba(235,238,242,0.6)', borderRadius: 14};
const darkMaskStyle: React.CSSProperties = {position: 'absolute', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', background: 'rgba(22,24,28,0.45)', borderRadius: 18};
// A label-maker strip (black tape, white embossed capitals) filling a box, turned about its centre. It has no
// entrance: it covers what's under it from the shot's first frame.
const LabelStrip: React.FC<{text: string; left: number; top: number; width: number; height: number; rotate?: number; color?: string; ink?: string}> = ({text, left, top, width, height, rotate = 0, color = '#141414', ink = '#fff'}) => {
  const s = text.toUpperCase();
  const size = Math.min(height * 0.56, width / (Math.max(4, s.length) * 0.62 * 1.14 + 1.2));
  return (
    <div style={{position: 'absolute', left, top, width, height, transform: `rotate(${rotate}deg)`, transformOrigin: '50% 50%', filter: 'drop-shadow(0 6px 10px rgba(0,0,0,0.45))'}}>
      <div style={{width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: `linear-gradient(180deg, rgba(255,255,255,0.12), rgba(255,255,255,0) 40%, rgba(0,0,0,0.18)), ${color}`,
        clipPath: 'polygon(0 12%, 1.6% 0, 98.4% 0, 100% 12%, 100% 88%, 98.4% 100%, 1.6% 100%, 0 88%)'}}>
        <span style={{fontFamily: FONTS.mono.f, fontWeight: 700, fontSize: size, letterSpacing: size * 0.12, color: ink, whiteSpace: 'pre',
          textShadow: `0 ${-size * 0.03}px 0 rgba(0,0,0,0.6), 0 ${size * 0.03}px 0 rgba(255,255,255,0.3)`}}>{s}</span>
      </div>
    </div>
  );
};
// Where a moving mask sits at source time t (linear between its track points). A track point may carry a 4th value,
// the box's width there (the 207 plate: the box stops at the edge of the speaker's face as the plate slides behind it).
type TrackPt = [number, number, number] | [number, number, number, number];
const maskAt = (m: {x: number; y: number; w: number; track?: TrackPt[]}, t: number) => {
  const k = m.track;
  const wOf = (p: TrackPt) => (p.length > 3 ? (p as number[])[3] : m.w);
  if (!k || !k.length) return {x: m.x, y: m.y, w: m.w};
  if (t <= k[0][0]) return {x: k[0][1], y: k[0][2], w: wOf(k[0])};
  for (let i = 1; i < k.length; i++) if (t <= k[i][0]) { const u = (t - k[i - 1][0]) / Math.max(1e-6, k[i][0] - k[i - 1][0]); return {x: k[i - 1][1] + (k[i][1] - k[i - 1][1]) * u, y: k[i - 1][2] + (k[i][2] - k[i - 1][2]) * u, w: wOf(k[i - 1]) + (wOf(k[i]) - wOf(k[i - 1])) * u}; }
  const e = k[k.length - 1]; return {x: e[1], y: e[2], w: wOf(e)};
};
// A second clip inside one shot (the footage under a phone frame, or the bottom half of a split).
export type BrollLayer = {src: string; trimBefore: number; rate: number; focus?: [number, number]; kind?: 'video' | 'image'; slide?: boolean}; // slide false: a split's bottom half is there from the cut
// The video's look: colour grade, grain, vignette, an opening headline, place stamps, caption style.
export type BrollLook = {
  grade?: 'natural' | 'warm' | 'cool' | 'neon' | 'bright' | 'film' | 'teal' | 'pastel' | 'punch';
  font?: string; // a type kit from kit.tsx KITS (anton, bebas, archivo, bricolage, fraunces, serif, marker, bungee, ...)
  grain?: number; // grain opacity, 0.04-0.1 reads as film
  vignette?: number; // darkening at the corners, 0-0.6
  headline?: {text: string; from: number; dur: number; y?: number; style?: 'board'};
  stamps?: {text: string; from: number; dur: number; x?: number; y?: number; color?: string; size?: number}[];
  captionStyle?: 'pop' | 'sentence' | 'karaoke' | 'bold' | 'boxed' | 'wordbox' | 'minimal' | 'fill' | 'brandbox' | 'outline';
  captionColor?: string; // the box (wordbox) or fill (fill) colour
  accents?: KitAccent[]; // arrows, circles, spotlights, confetti, lower thirds, chapter strips (kit.tsx)
  progress?: KitProgress; // a story progress bar with chapter marks
  // On-screen titles: big text, optionally with an overlay behind, under or beside it.
  features?: {text: string; from: number; dur: number; y?: number; color?: string}[]; // feature callouts (FeatureChip)
  // Fine print: the FDA line and the product's caution, small, at the bottom of the 4:5 area.
  disclaimer?: {text: string; from: number; dur: number; y?: number};
  // style: a kit title (slam, highlight, marker, typewriter, reveal, strike, neon, bubble, tape, pass, ink, echo, sticker, counter, burst)
  titles?: {text: string; from: number; dur: number; x?: number; y?: number; rotate?: number; size?: number; style?: string; color?: string; accent?: string; font?: string; sub?: string; label?: string; overlay?: {src: string; layout: 'behind' | 'under' | 'side' | 'slots'; dark?: boolean; slots?: {x: number; y: number; w: number; h: number; rot: number}[]}}[];
  rec?: {until: number}; // a camcorder REC overlay (red dot, timecode) until this frame
  window?: boolean; // the footage in a framed 4:5 window over a blurred copy of itself
  before?: {grade: 'mono' | 'sepia'; until: number}; // shots starting before this frame play in black-and-white or old-film sepia
  // A stopwatch for a timed setup (claim a time only with a timed demo): counts from 0 to
  // `seconds` over `dur` frames (the setup may be sped up), then holds the real time with a tick.
  // style: pill (a running clock), ring (a circle that fills), bar (a progress bar), steps (tab, pair, in the bag, ticked off) — rotate them.
  timer?: {from: number; dur: number; seconds: number; hold?: number; x?: number; y?: number; style?: 'pill' | 'ring' | 'bar' | 'steps'; steps?: string[]}; // steps: the checklist's three lines, in the speaker's words
  // An end cue over the CTA line: a short line and something pointing down at the bottom of the 4:5 area.
  cta?: {from: number; dur: number; variant: 'arrow' | 'pill' | 'chevrons' | 'ring'; text: string; color?: string; y?: number; capY?: number};
  // Motion kit: punch: a quick zoom bump of the whole picture on a word (amount 0.06-0.12);
  // speakers: a two-voice video's names and colours by speaker id (the captions take the colour, a name chip flips above them).
  punch?: {from: number; dur?: number; amount?: number}[];
  speakers?: Record<string, {name: string; color: string}>;
  speakerTags?: boolean;
  // captionText: one caption colour for the whole video (text, or the box for boxed) (colour by speaker reads badly).
  captionText?: string;
  // captionScale: caption size as a fraction of the style's own size, shrunk about the caption's centre
  captionScale?: number;
};
export type BrollCaption = {y?: number; /* this caption only (th-plan captionYAt) */ text: string; from: number; to: number; words?: number[]; style?: string; speaker?: string}; // style: this caption only (the kit showcase) // words: start frame of each word, from the caption start (karaoke)
// A transparent sticker from broll/PNG.
export type BrollSticker = {
  src: string; // path inside public/
  from: number; // first frame
  dur: number; // frames on screen
  x: number; // centre, fraction of the width
  y: number; // centre, fraction of the height (inside the 4:5 area)
  width: number; // px in the 1080-wide frame
  rotate?: number; // degrees
};
// A cut-out presenter over the shots (the green-screen format: a transparent ProRes 4444 made with
// scripts/person-cutout.swift, over the brand's site). x: centre, y: top edge, scale: share of the
// frame width; hidden over the [from, to) frame stretches in `hide`, where a product shot fills the frame. Only the
// visible stretches are decoded, each from its own point in the clip, so the lips stay on the voice.
// frames: the clip's length; past it the last frame holds, so the ending can breathe after the last word.
// pieces: a take cut into stretches : each plays [from, to) of the video from
// frame `src` of the cutout, with an optional `zoom` (a punch-in that hides the jump cut) about `anchor` (fractions of the
// source frame, default the face, [0.5, 0.2]). `hide` still applies on top.
export type BrollPresenterPiece = {from: number; to: number; src: number; zoom?: number};
export type BrollPresenter = {src: string; srcW: number; srcH: number; x?: number; y: number; scale: number; trimBefore?: number; hide?: [number, number][]; shadow?: string; frames?: number;
  pieces?: BrollPresenterPiece[]; anchor?: [number, number]};
export type BrollEditProps = {
  presenter?: BrollPresenter;
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
  voice?: string;
  voiceVolume?: number;
  shots: BrollShot[];
  captions?: BrollCaption[];
  captionY?: number; // caption centre as a fraction of the height
  stickers?: BrollSticker[];
  ambience?: BrollAmbience[];
  look?: BrollLook;
};
// A continuous ambience bed. Segments loop their file and crossfade where they meet.
export type BrollAmbience = {src: string; from: number; dur: number; volume: number; fadeIn: number; fadeOut: number};

export const brollDefaults: BrollEditProps = {width: 1080, height: 1920, fps: 30, durationInFrames: 30, shots: [], captions: []};

export const calculateBrollMetadata: CalculateMetadataFunction<BrollEditProps> = ({props}) => ({
  width: props.width,
  height: props.height,
  fps: props.fps,
  durationInFrames: Math.max(1, props.durationInFrames),
});

const Shot: React.FC<{shot: BrollShot}> = ({shot}) => {
  const f = useCurrentFrame();
  const [z0, z1] = shot.zoom ?? [1, 1];
  const scale = interpolate(f, [0, Math.max(1, shot.dur - 1)], [z0, z1], {extrapolateRight: 'clamp'});
  const [fx, fy] = shot.focus ?? [50, 50];
  const common = {src: staticFile(shot.src), trimBefore: shot.trimBefore, playbackRate: shot.rate};
  const fade = 10; // a third of a second, so AI sound effects ease in and out over the ambience bed
  const vol = (fr: number) => (shot.volume ?? 0) * Math.max(0, Math.min(1, fr / fade, (shot.dur - fr) / fade));
  // Holiday frames around an app recording, with or without footage behind.
  const Holiday = HOLIDAY_FRAMES[shot.frame ?? ''];
  if (Holiday) {
    const ph = shot.phone;
    return <Holiday kind={shot.frame!} aspect={shot.size ? shot.size[0] / shot.size[1] : undefined} color={shot.frameColor} label={shot.frameLabel} screen={<Screen shot={shot} />}
      under={ph ? <Fill src={ph.src} trimBefore={ph.trimBefore} rate={ph.rate} kind={ph.kind} focus={ph.focus} /> : undefined} />;
  }
  // Kit frames: any frame other than the original tilted phone, or an Android body, or a full insert on a stage.
  if ((shot.phone && ((shot.frame && shot.frame !== 'tilt') || shot.device === 'android')) || ['stage', 'flat', 'pair'].includes(shot.frame ?? '')) {
    const ph = shot.phone;
    return <KitFrame kind={shot.frame ?? 'tilt'} device={shot.device} aspect={shot.size ? shot.size[0] / shot.size[1] : undefined} color={shot.frameColor} label={shot.frameLabel}
      screen={<Screen shot={shot} />} screen2={shot.pair ? <Screen shot={{...shot, ...shot.pair}} /> : undefined}
      under={ph ? <Fill src={ph.src} trimBefore={ph.trimBefore} rate={ph.rate} kind={ph.kind} focus={ph.focus} /> : undefined} />;
  }
  if (shot.rotate) return <RotatedShot shot={shot} scale={scale} />;
  if (shot.phone) return <PhoneShot shot={shot} layer={shot.phone} />;
  if (shot.split) return <SplitShot shot={shot} layer={shot.split} />;
  if (shot.snapshot) return <SnapshotShot shot={shot} />;
  if (shot.kind === 'image') {
    const img = {width: '100%', height: '100%', transform: `scale(${scale})`, transformOrigin: `${fx}% ${fy}%`} as const;
    return (
      <AbsoluteFill style={{overflow: 'hidden', backgroundColor: shot.background ?? '#000'}}>
        {shot.fit === 'blur' ? <Img src={common.src} style={{position: 'absolute', width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(40px) brightness(0.6)', transform: 'scale(1.15)'}} /> : null}
        <Img src={common.src} style={{...img, position: 'absolute', objectFit: shot.fit === 'blur' || shot.fit === 'contain' ? 'contain' : 'cover', objectPosition: `${fx}% ${fy}%`}} />
      </AbsoluteFill>
    );
  }
  if (shot.fit === 'blur') {
    return (
      <AbsoluteFill style={{overflow: 'hidden'}}>
        <OffthreadVideo {...common} muted style={{width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(40px) brightness(0.6)', transform: 'scale(1.15)'}} />
        <OffthreadVideo {...common} muted={!shot.volume} volume={vol} style={{position: 'absolute', width: '100%', height: '100%', objectFit: 'contain', transform: `scale(${scale})`}} />
      </AbsoluteFill>
    );
  }
  const {width: W, height: H, fps: vfps} = useVideoConfig();
  const mf = useCurrentFrame();
  let masks: React.ReactNode = null;
  if (shot.mask && shot.size) {
    const [sw, sh] = shot.size, k = Math.max(W / sw, H / sh), dw = sw * k, dh = sh * k, ox = (W - dw) * fx / 100, oy = (H - dh) * fy / 100;
    const t = srcTime(shot, mf, vfps);
    masks = shot.mask.filter((m) => maskOn(m, t)).map((m, i) => {
      const at = maskAt(m, t), box = {left: ox + dw * at.x / 100, top: oy + dh * at.y / 100, width: dw * at.w / 100, height: dh * m.h / 100};
      if (m.label) return at.w > 0.3 ? <LabelStrip key={i} text={m.label} {...box} rotate={m.rotate} color={m.color} ink={m.ink} /> : null;
      return <div key={i} style={{...(m.tone === 'dark' ? darkMaskStyle : maskStyle), ...box, display: at.w > 0.3 ? undefined : 'none'}} />;
    });
  }
  return (
    <AbsoluteFill style={{overflow: 'hidden'}}>
      <AbsoluteFill style={{transform: `scale(${scale})`, transformOrigin: `${fx}% ${fy}%`}}>
        <OffthreadVideo
          {...common}
          muted={!shot.volume}
          volume={vol}
          style={{width: '100%', height: '100%', objectFit: 'cover', objectPosition: `${fx}% ${fy}%`}}
        />
        {masks}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};


// A shot turned upright (shot.rotate): the turned frame fills the width times the zoom, centred, over a blurred copy.
const RotatedShot: React.FC<{shot: BrollShot; scale: number}> = ({shot, scale}) => {
  const {width: W, height: H} = useVideoConfig();
  const [sw, sh] = shot.size ?? [9, 16];
  const turned = Math.abs(shot.rotate ?? 0) % 180 === 90;
  const dispW = W * scale, dispH = turned ? dispW * (sw / sh) : dispW * (sh / sw); // size on screen after turning
  const boxW = turned ? dispH : dispW, boxH = turned ? dispW : dispH; // the element's own size before it turns
  const common = {src: staticFile(shot.src), trimBefore: shot.trimBefore, playbackRate: shot.rate};
  return (
    <AbsoluteFill style={{overflow: 'hidden', backgroundColor: '#000'}}>
      <OffthreadVideo {...common} muted style={{width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(40px) brightness(0.55) saturate(1.2)', transform: 'scale(1.2)'}} />
      <div style={{position: 'absolute', left: (W - boxW) / 2, top: (H - boxH) / 2, width: boxW, height: boxH, transform: `rotate(${shot.rotate}deg)`, boxShadow: '0 30px 70px rgba(0,0,0,0.5)'}}>
        <OffthreadVideo {...common} muted style={{width: '100%', height: '100%', objectFit: 'fill'}} />
      </div>
    </AbsoluteFill>
  );
};

// A clip or still that fills its box (used inside phone frames, split halves and snapshots).
const Fill: React.FC<{src: string; trimBefore?: number; rate?: number; kind?: 'video' | 'image'; focus?: [number, number]; style?: React.CSSProperties}> = ({src, trimBefore = 0, rate = 1, kind, focus, style}) => {
  const st: React.CSSProperties = {width: '100%', height: '100%', objectFit: 'cover', objectPosition: `${(focus ?? [50, 50])[0]}% ${(focus ?? [50, 50])[1]}%`, ...style};
  return kind === 'image' ? <Img src={staticFile(src)} style={st} /> : <OffthreadVideo src={staticFile(src)} trimBefore={trimBefore} playbackRate={rate} muted style={st} />;
};

// The app inside a phone that floats over travel footage (look: phone frame).
// An app recording filling its box, with its privacy masks (% of the recording), for the kit frames.
const Screen: React.FC<{shot: BrollShot}> = ({shot}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = srcTime(shot, f, fps);
  return (
    <>
      <Fill src={shot.src} trimBefore={shot.trimBefore} rate={shot.rate} kind={shot.kind} />
      {(shot.mask ?? []).filter((m) => maskOn(m, t)).map((m, i) => { const at = maskAt(m, t); return <div key={i} style={{...(m.tone === 'dark' ? darkMaskStyle : maskStyle), left: `${at.x}%`, top: `${m.y}%`, width: `${at.w}%`, height: `${m.h}%`, borderRadius: 8}} />; })}
    </>
  );
};

const PhoneShot: React.FC<{shot: BrollShot; layer: BrollLayer}> = ({shot, layer}) => {
  const f = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const rise = spring({frame: f, fps, config: {damping: 14, stiffness: 120}});
  const pw = Math.round(width * 0.52), ph = Math.round(pw / 0.4615);
  const bez = Math.round(pw * 0.03);
  const float = Math.sin(f / 22) * 6;
  return (
    <AbsoluteFill style={{overflow: 'hidden'}}>
      <Fill src={layer.src} trimBefore={layer.trimBefore} rate={layer.rate} kind={layer.kind} focus={layer.focus} style={{filter: 'brightness(0.62) saturate(1.1)'}} />
      <div style={{position: 'absolute', left: (width - pw) / 2 - bez, top: (height - ph) / 2 - bez + (1 - rise) * height * 0.5 + float, width: pw + bez * 2, height: ph + bez * 2,
        borderRadius: pw * 0.12, background: '#0d0d0f', padding: bez, boxSizing: 'border-box', transform: `rotate(${-2 + Math.sin(f / 40)}deg)`,
        boxShadow: '0 40px 80px rgba(0,0,0,0.55), inset 0 0 0 3px #2a2a2e'}}>
        <div style={{position: 'relative', width: '100%', height: '100%', borderRadius: pw * 0.095, overflow: 'hidden', background: '#000'}}>
          <Fill src={shot.src} trimBefore={shot.trimBefore} rate={shot.rate} kind={shot.kind} />
          {(shot.mask ?? []).filter((m) => maskOn(m, srcTime(shot, f, fps))).map((m, i) => <div key={i} style={{...maskStyle, left: `${m.x}%`, top: `${m.y}%`, width: `${m.w}%`, height: `${m.h}%`, borderRadius: 8}} />)}
        </div>
      </div>
    </AbsoluteFill>
  );
};

// Two clips stacked: this shot on top, the layer below, with a thin white line (look: split screen).
const SplitShot: React.FC<{shot: BrollShot; layer: BrollLayer}> = ({shot, layer}) => {
  const f = useCurrentFrame();
  const {fps, height} = useVideoConfig();
  const slide = spring({frame: f, fps, config: {damping: 16, stiffness: 140}});
  const half = height / 2;
  return (
    <AbsoluteFill style={{overflow: 'hidden', backgroundColor: '#fff'}}>
      <div style={{position: 'absolute', left: 0, right: 0, top: 0, height: half - 4, overflow: 'hidden'}}>
        <Fill src={shot.src} trimBefore={shot.trimBefore} rate={shot.rate} kind={shot.kind} focus={shot.focus} />
      </div>
      <div style={{position: 'absolute', left: 0, right: 0, top: half + 4 + (layer.slide === false ? 0 : (1 - slide) * half), height: half - 4, overflow: 'hidden'}}>
        <Fill src={layer.src} trimBefore={layer.trimBefore} rate={layer.rate} kind={layer.kind} focus={layer.focus} />
      </div>
    </AbsoluteFill>
  );
};

// A framed snapshot with a handwritten label over a blurred copy of itself (look: scrapbook).
const SnapshotShot: React.FC<{shot: BrollShot}> = ({shot}) => {
  const f = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const pop = spring({frame: f, fps, config: {damping: 12, stiffness: 150, mass: 0.8}});
  const rot = shot.snapshot?.rotate ?? -3;
  const w = Math.round(width * 0.76), pad = Math.round(w * 0.035), photoH = Math.round(w * 1.28), bottom = Math.round(w * 0.15);
  const h = photoH + pad + bottom;
  return (
    <AbsoluteFill style={{overflow: 'hidden', backgroundColor: '#000'}}>
      <Fill src={shot.src} trimBefore={shot.trimBefore} rate={shot.rate} kind={shot.kind} style={{filter: 'blur(36px) brightness(0.55)', transform: 'scale(1.15)'}} />
      <div style={{position: 'absolute', left: (width - w) / 2, top: (height - h) / 2, width: w, height: h, background: '#fbf8f1', padding: pad, paddingBottom: 0, boxSizing: 'border-box',
        transform: `scale(${0.82 + 0.18 * pop}) rotate(${rot + (1 - pop) * 7}deg)`, boxShadow: '0 30px 60px rgba(0,0,0,0.5)'}}>
        <div style={{width: '100%', height: photoH, overflow: 'hidden'}}>
          <Fill src={shot.src} trimBefore={shot.trimBefore} rate={shot.rate} kind={shot.kind} focus={shot.focus} />
        </div>
        {shot.snapshot?.label ? <div style={{height: bottom, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: handFont, fontWeight: 700, fontSize: Math.round(bottom * 0.62), color: '#2b2b2b'}}>{shot.snapshot.label}</div> : null}
      </div>
    </AbsoluteFill>
  );
};

// A shot's entrance (shot.enter): the first 8 frames of the shot only, scaled up enough that the frame stays covered.
const Enter: React.FC<{kind?: string; id: string; children: React.ReactNode}> = ({kind, id, children}) => {
  const f = useCurrentFrame();
  if (!kind) return <>{children}</>;
  const n = 8, u = interpolate(f, [0, n], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  if (u <= 0.001) return <>{children}</>;
  let transform = '', filter = '';
  const fid = `enter-${id}`;
  let blur: [number, number] | null = null;
  if (kind === 'zoom') { transform = `scale(${1 + 0.35 * u})`; filter = `blur(${14 * u}px)`; }
  else if (kind === 'spin') { transform = `rotate(${10 * u}deg) scale(${1 + 0.45 * u})`; filter = `blur(${10 * u}px)`; }
  else if (kind === 'whip') { transform = `translateX(${9 * u}%) scale(${1 + 0.2 * u})`; blur = [70 * u, 0]; }
  else if (kind === 'whipup') { transform = `translateY(${7 * u}%) scale(${1 + 0.2 * u})`; blur = [0, 70 * u]; }
  return (
    <AbsoluteFill style={{overflow: 'hidden'}}>
      {blur ? <svg width={0} height={0} style={{position: 'absolute'}}><defs><filter id={fid} x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation={`${blur[0]} ${blur[1]}`} /></filter></defs></svg> : null}
      <AbsoluteFill style={{transform, filter: blur ? `url(#${fid})` : filter}}>{children}</AbsoluteFill>
    </AbsoluteFill>
  );
};

const GRADES: Record<string, {filter: string; tint?: string}> = {
  natural: {filter: 'none'},
  warm: {filter: 'saturate(1.06) contrast(1.05) sepia(0.14) brightness(1.03)', tint: 'rgba(255,150,60,0.12)'},
  cool: {filter: 'saturate(0.9) contrast(1.06) brightness(1.04) hue-rotate(-6deg)', tint: 'rgba(70,140,255,0.14)'},
  neon: {filter: 'saturate(1.3) contrast(1.12) brightness(0.98)', tint: 'rgba(120,40,255,0.10)'},
  bright: {filter: 'saturate(1.2) contrast(1.06) brightness(1.05)'},
  film: {filter: 'contrast(0.9) saturate(0.82) sepia(0.16) brightness(1.05)', tint: 'rgba(255,190,120,0.14)'},
  teal: {filter: 'saturate(1.12) contrast(1.1) brightness(1.02)', tint: 'rgba(0,150,170,0.16)'},
  pastel: {filter: 'saturate(0.78) contrast(0.88) brightness(1.1)', tint: 'rgba(255,170,210,0.14)'},
  punch: {filter: 'saturate(1.38) contrast(1.16) brightness(1.02)'},
  // screen: a phone filming a bright laptop screen comes out flat with lifted blacks; more contrast, a touch darker
  screen: {filter: 'contrast(1.2) brightness(0.96) saturate(1.15)'},
  mono: {filter: 'grayscale(1) contrast(1.12) brightness(1.02)'}, // one shot in black-and-white; look.before does a whole half
};
const BEFORE: Record<string, string> = {
  mono: 'grayscale(1) contrast(1.12) brightness(1.03)',
  sepia: 'sepia(0.8) saturate(0.8) contrast(1.06) brightness(0.97)',
};

const Flash: React.FC = () => {
  const f = useCurrentFrame();
  return <AbsoluteFill style={{backgroundColor: '#fff', opacity: interpolate(f, [0, 7], [0.85, 0], {extrapolateRight: 'clamp'})}} />;
};

const Grain: React.FC<{opacity: number}> = ({opacity}) => {
  const f = useCurrentFrame();
  return <AbsoluteFill style={{backgroundImage: `url(${staticFile('broll-looks/grain.png')})`, backgroundSize: '512px 512px', backgroundPosition: `${Math.round(random(`gx${f}`) * 512)}px ${Math.round(random(`gy${f}`) * 512)}px`, opacity, mixBlendMode: 'overlay'}} />;
};

// A big opening line on screen (look: headline). Pops in, fades out over its last 8 frames.
const Headline: React.FC<{text: string; dur: number; y: number; style?: 'board'}> = ({text, dur, y, style}) => {
  const {display: fontFamily} = useKit();
  const f = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  if (style === 'board') return <Board text={text} dur={dur} y={y} />;
  const pop = spring({frame: f, fps, config: {damping: 12, stiffness: 160}});
  const out = interpolate(f, [dur - 8, dur], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const size = Math.round(width * 0.098);
  return (
    <div style={{position: 'absolute', left: width * 0.07, right: width * 0.07, top: height * y, transform: `translateY(-50%) scale(${0.8 + 0.2 * pop})`, opacity: out * Math.min(1, pop * 1.5), textAlign: 'center'}}>
      <span style={{fontFamily, fontWeight: 800, fontSize: size, lineHeight: 1.08, color: '#fff', WebkitTextStroke: `${Math.round(size * 0.14)}px #000`, paintOrder: 'stroke fill', textShadow: `0 ${Math.round(size * 0.06)}px ${Math.round(size * 0.2)}px rgba(0,0,0,0.5)`}}>{text}</span>
    </div>
  );
};

// A small place name that slides in at the top left of the 4:5 area (look: postcard).
const Stamp: React.FC<{text: string; dur: number; x: number; y: number; color?: string; size?: number}> = ({text, dur, x, y, color, size: sz}) => {
  const {display: fontFamily} = useKit();
  const f = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const inS = spring({frame: f, fps, config: {damping: 15, stiffness: 150}});
  const out = interpolate(f, [dur - 8, dur], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const size = Math.round(width * (sz ?? 0.05));
  return (
    <div style={{position: 'absolute', left: width * x - (1 - inS) * width * 0.3, top: height * y, opacity: out, transform: 'rotate(-3deg)', padding: `${size * 0.35}px ${size * 0.6}px`,
      border: `${Math.max(3, Math.round(size * 0.08))}px dashed ${color ?? 'rgba(255,255,255,0.95)'}`, borderRadius: size * 0.3, background: 'rgba(0,0,0,0.35)',
      fontFamily, fontWeight: 800, fontSize: size, letterSpacing: size * 0.18, color: color ?? '#fff', textShadow: '0 2px 6px rgba(0,0,0,0.6)'}}>{text}</div>
  );
};

// A feature callout: a white
// chip with a green check and the feature in bold, up to two lines, sliding in at the top of the 4:5 area.
// Small print under everything: fades in over 6 frames and stays to the end of its sequence.
const FinePrint: React.FC<{text: string; y: number}> = ({text, y}) => {
  const {body: fontFamily} = useKit();
  const f = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const size = Math.round(width * 0.0165);
  return (
    <div style={{position: 'absolute', left: width * 0.08, right: width * 0.08, top: height * y, textAlign: 'center', opacity: interpolate(f, [0, 6], [0, 0.92], {extrapolateRight: 'clamp'}),
      fontFamily, fontWeight: 600, fontSize: size, lineHeight: 1.25, color: '#fff', textShadow: '0 1px 3px rgba(0,0,0,0.9), 0 0 8px rgba(0,0,0,0.6)'}}>{text}</div>
  );
};

const FeatureChip: React.FC<{text: string; dur: number; y: number; color?: string}> = ({text, dur, y, color}) => {
  const {body: fontFamily} = useKit();
  const f = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const inS = spring({frame: f, fps, config: {damping: 16, stiffness: 160}});
  const tick = spring({frame: f - 6, fps, config: {damping: 11, stiffness: 200}});
  const out = interpolate(f, [dur - 7, dur], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const fs = Math.round(width * 0.052);
  return (
    // full-width row, so the chip gets the whole width before it wraps (centring with left: 50% halved its room)
    <div style={{position: 'absolute', left: 0, right: 0, top: height * y, display: 'flex', justifyContent: 'center', transform: 'translateY(-50%)'}}>
    <div style={{transform: `translateX(${-(1 - inS) * width * 0.6}px)`, opacity: out,
      display: 'flex', alignItems: 'center', gap: fs * 0.5, maxWidth: width * 0.84, padding: `${fs * 0.45}px ${fs * 0.8}px ${fs * 0.45}px ${fs * 0.5}px`,
      background: 'rgba(255,255,255,0.96)', borderRadius: fs * 0.9, boxShadow: '0 14px 34px rgba(0,0,0,0.38)', fontFamily, fontWeight: 800}}>
      <span style={{flex: 'none', width: fs * 1.35, height: fs * 1.35, borderRadius: '50%', background: color ?? '#2fbf62', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        fontSize: fs * 0.85, transform: `scale(${tick})`}}>✓</span>
      <span style={{fontSize: fs, lineHeight: 1.12, color: '#141414', textTransform: 'uppercase', letterSpacing: 0.5}}>{text}</span>
    </div>
    </div>
  );
};

// A departures-board headline: each letter on its own dark tile, flipping in one after another.
const Board: React.FC<{text: string; dur: number; y: number}> = ({text, dur, y}) => {
  const {display: fontFamily} = useKit();
  const f = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const out = interpolate(f, [dur - 8, dur], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const words = text.toUpperCase().split(' ');
  const longest = Math.max(...words.map((w) => w.length));
  const tile = Math.min(Math.round(width * 0.86 / Math.max(8, longest)), Math.round(width * 0.085));
  let k = 0;
  return (
    <div style={{position: 'absolute', left: 0, right: 0, top: height * y, transform: 'translateY(-50%)', opacity: out, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: tile * 0.35, padding: `0 ${width * 0.06}px`}}>
      {words.map((w, wi) => (
        <div key={wi} style={{display: 'flex', gap: tile * 0.08}}>
          {w.split('').map((ch, ci) => {
            const start = 2 + (k++) * 1.5;
            const flip = interpolate(f, [start, start + 5], [90, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
            return (
              <div key={ci} style={{width: tile * 0.82, height: tile * 1.18, background: '#16181c', borderRadius: tile * 0.1, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative',
                transform: `perspective(${tile * 6}px) rotateX(${flip}deg)`, boxShadow: '0 6px 14px rgba(0,0,0,0.45)'}}>
                <span style={{fontFamily, fontWeight: 800, fontSize: tile * 0.78, color: '#ffd23f', lineHeight: 1}}>{ch}</span>
                <div style={{position: 'absolute', left: 0, right: 0, top: '50%', height: Math.max(2, tile * 0.03), background: 'rgba(0,0,0,0.7)'}} />
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
};

// A camcorder overlay at the top of the 4:5 area: blinking red dot, REC and a running timecode.
const Rec: React.FC = () => {
  const {body: fontFamily} = useKit();
  const f = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const size = Math.round(width * 0.042);
  const top = (height - width * 1.25) / 2 + size * 1.6;
  const s = Math.floor(f / fps), ff = f % fps;
  const tc = `00:${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}:${String(ff).padStart(2, '0')}`;
  const on = Math.floor(f / (fps / 2)) % 2 === 0;
  const txt: React.CSSProperties = {fontFamily, fontWeight: 700, fontSize: size, color: '#fff', letterSpacing: size * 0.08, textShadow: '0 2px 6px rgba(0,0,0,0.7)'};
  return (
    <>
      <div style={{position: 'absolute', left: width * 0.08, top, display: 'flex', alignItems: 'center', gap: size * 0.4}}>
        <div style={{width: size * 0.7, height: size * 0.7, borderRadius: '50%', background: '#ff2d2d', opacity: on ? 1 : 0.15, boxShadow: '0 0 10px rgba(255,45,45,0.7)'}} />
        <span style={txt}>REC</span>
      </div>
      <div style={{position: 'absolute', right: width * 0.08, top, ...txt, fontVariantNumeric: 'tabular-nums'}}>{tc}</div>
    </>
  );
};

// Sentence subtitles whose words light up as they are spoken (look: karaoke captions).
const Karaoke: React.FC<{text: string; words: number[]; width: number; y: number; height: number; color?: string}> = ({text, words, width, y, height, color}) => {
  const {body: fontFamily} = useKit();
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 4], [0, 1], {extrapolateRight: 'clamp'});
  const size = Math.round(width * 0.054);
  const toks = text.split(' ');
  return (
    <div style={{position: 'absolute', left: width * 0.08, right: width * 0.08, top: height * y, transform: 'translateY(-50%)', textAlign: 'center', opacity: o}}>
      <span style={{fontFamily, fontWeight: 800, fontSize: size, lineHeight: 1.3, background: 'rgba(0,0,0,0.55)', padding: `${size * 0.14}px ${size * 0.36}px`, borderRadius: size * 0.22, boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone'}}>
        {toks.map((t, i) => {
          const lit = f >= (words[i] ?? 0);
          return <span key={i} style={{color: lit ? color ?? '#ffe14a' : 'rgba(255,255,255,0.55)', transition: 'none'}}>{t}{i < toks.length - 1 ? ' ' : ''}</span>;
        })}
      </span>
    </div>
  );
};

// Subtitles in full sentences near the bottom of the 4:5 area (look: sentence captions).
const Subtitle: React.FC<{text: string; width: number; y: number; height: number; color?: string}> = ({text, width, y, height, color}) => {
  const {body: fontFamily} = useKit();
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 4], [0, 1], {extrapolateRight: 'clamp'});
  const size = Math.round(width * 0.05);
  return (
    <div style={{position: 'absolute', left: width * 0.08, right: width * 0.08, top: height * y, transform: 'translateY(-50%)', textAlign: 'center', opacity: o}}>
      <span style={{fontFamily, fontWeight: 700, fontSize: size, lineHeight: 1.3, color: color ?? '#fff', background: 'rgba(0,0,0,0.5)', padding: `${size * 0.14}px ${size * 0.36}px`, borderRadius: size * 0.22,
        boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone'}}>{text}</span>
    </div>
  );
};

const Caption: React.FC<{text: string; width: number; y: number; height: number; color?: string}> = ({text, width, y, height, color}) => {
  const {display: fontFamily} = useKit();
  const f = useCurrentFrame();
  const pop = interpolate(f, [0, 4], [0.86, 1], {extrapolateRight: 'clamp'});
  const size = Math.round(width * 0.074);
  return (
    <div style={{position: 'absolute', left: width * 0.07, right: width * 0.07, top: height * y, transform: `translateY(-50%) scale(${pop})`, textAlign: 'center'}}>
      <span style={{fontFamily, fontWeight: 800, fontSize: size, lineHeight: 1.12, color: color ?? '#fff', textTransform: 'uppercase', WebkitTextStroke: `${Math.round(size * 0.16)}px #000`, paintOrder: 'stroke fill', textShadow: `0 ${Math.round(size * 0.06)}px ${Math.round(size * 0.18)}px rgba(0,0,0,0.55)`}}>{text.split(' ').map((w, i, all) => <React.Fragment key={i}><span style={{whiteSpace: 'nowrap'}}>{w}</span>{i < all.length - 1 ? ' ' : ''}</React.Fragment>)}</span>
    </div>
  );
};


// A punchy on-screen title with an optional overlay (look: titles). Pops in with a small overshoot,
// fades out over its last 8 frames.
const Title: React.FC<{t: NonNullable<BrollLook['titles']>[number]}> = ({t}) => {
  const kit0 = useKit(); const {display: fontFamily, w: kitW} = t.font ? kitOf(t.font) : kit0;
  const f = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const pop = spring({frame: f, fps, config: {damping: 10, stiffness: 170, mass: 0.7}});
  const out = interpolate(f, [t.dur - 8, t.dur], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const o = t.overlay;
  const chars = Math.max(4, t.text.length);
  const room = o?.layout === 'behind' ? width * 0.82 * 0.5 : o?.layout === 'side' ? width * 0.56 : width * 0.66; // text width available
  // t.size (a fraction of the width) sets it outright: big single numbers like 1 / 2 / 3 (203).
  const size = t.size ? Math.round(width * t.size) : Math.round(Math.min(width * (o?.layout === 'behind' ? 0.085 : 0.1), room / (chars * 0.6 * kitW / 0.76)));
  const dark = !!o?.dark;
  const txt: React.CSSProperties = {fontFamily, fontWeight: 800, fontSize: size, lineHeight: 1.05, textTransform: 'uppercase', whiteSpace: 'nowrap',
    color: dark ? '#141414' : '#fff', ...(dark ? {} : {WebkitTextStroke: `${Math.round(size * 0.14)}px #000`, paintOrder: 'stroke fill', textShadow: `0 ${Math.round(size * 0.06)}px ${Math.round(size * 0.2)}px rgba(0,0,0,0.5)`})};
  const box: React.CSSProperties = {position: 'absolute', left: width * (t.x ?? 0.5), top: height * (t.y ?? 0.3), transform: `translate(-50%, -50%) scale(${pop}) rotate(${t.rotate ?? -3}deg)`, opacity: out,
    display: 'flex', alignItems: 'center', justifyContent: 'center', filter: 'drop-shadow(0 10px 18px rgba(0,0,0,0.4))'};
  if (o?.layout === 'slots' && o.slots?.length) {
    // One word per strip (masking tape): the overlay pops in, then the words land one after another.
    const w = width * 0.9;
    const n = o.slots.length;
    const words = t.text.trim().split(/\s+/);
    const parts = words.length > n ? [...words.slice(0, n - 1), words.slice(n - 1).join(' ')] : words;
    return (
      <div style={{...box, width: w, height: w}}>
        <Img src={staticFile(o.src)} style={{position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain'}} />
        {parts.map((word, i) => {
          const sl = o.slots![i];
          const sz = Math.round(Math.min(sl.h * w * 0.86, (sl.w * w) / (Math.max(3, word.length) * 0.64)));
          const p = spring({frame: f - 5 - i * 5, fps, config: {damping: 11, stiffness: 200, mass: 0.6}});
          return (
            <div key={i} style={{position: 'absolute', left: sl.x * w, top: sl.y * w, transform: `translate(-50%, -50%) rotate(${sl.rot}deg) scale(${p})`, opacity: Math.min(1, p * 1.5)}}>
              <span style={{...txt, fontSize: sz}}>{word}</span>
            </div>
          );
        })}
      </div>
    );
  }
  if (o?.layout === 'behind') {
    const w = width * 0.82;
    return (
      <div style={{...box, width: w, height: w}}>
        <Img src={staticFile(o.src)} style={{position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain'}} />
        <span style={{...txt, position: 'relative'}}>{t.text}</span>
      </div>
    );
  }
  if (o?.layout === 'under') {
    return (
      <div style={{...box, flexDirection: 'column'}}>
        <span style={txt}>{t.text}</span>
        <Img src={staticFile(o.src)} style={{width: Math.min(width * 0.8, size * chars * 0.68), marginTop: -size * 0.35}} />
      </div>
    );
  }
  return (
    <div style={{...box, gap: size * 0.3}}>
      {o ? <Img src={staticFile(o.src)} style={{height: size * 3, width: 'auto', margin: -size * 0.45}} /> : null}
      <span style={txt}>{t.text}</span>
    </div>
  );
};

// One big word at a time (look: bold captions).
const BoldWord: React.FC<{text: string; width: number; y: number; height: number; color?: string}> = ({text, width, y, height, color}) => {
  const {display: fontFamily, w: kitW} = useKit();
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pop = spring({frame: f, fps, config: {damping: 9, stiffness: 220, mass: 0.6}});
  // Montserrat 800 capitals run about 0.8 em a letter with the stroke
  const size = Math.round(Math.min(width * 0.13, (width * 0.84) / (Math.max(3, text.length) * 0.8 * kitW / 0.76)));
  return (
    <div style={{position: 'absolute', left: width * 0.06, right: width * 0.06, top: height * y, transform: `translateY(-50%) scale(${0.7 + 0.3 * pop})`, textAlign: 'center'}}>
      <span style={{fontFamily, fontWeight: 800, fontSize: size, lineHeight: 1.05, color: color ?? '#fff', textTransform: 'uppercase', WebkitTextStroke: `${Math.round(size * 0.13)}px #000`, paintOrder: 'stroke fill', textShadow: `0 ${Math.round(size * 0.07)}px ${Math.round(size * 0.18)}px rgba(0,0,0,0.6)`}}>{text}</span>
    </div>
  );
};

// Sentence lines on a solid colour block (look: boxed captions).
const BoxedLine: React.FC<{text: string; width: number; y: number; height: number; neon?: boolean; color?: string}> = ({text, width, y, height, neon, color}) => {
  const {body: fontFamily} = useKit();
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 4], [0, 1], {extrapolateRight: 'clamp'});
  const slide = interpolate(f, [0, 5], [12, 0], {extrapolateRight: 'clamp'});
  const size = Math.round(width * 0.052);
  return (
    <div style={{position: 'absolute', left: width * 0.08, right: width * 0.08, top: height * y, transform: `translateY(calc(-50% + ${slide}px)) rotate(-1.5deg)`, textAlign: 'center', opacity: o}}>
      <span style={{fontFamily, fontWeight: 800, fontSize: size, lineHeight: 1.38, color: neon ? '#fff' : '#141414', background: color ?? (neon ? '#ff2e93' : '#ffd400'), padding: `${size * 0.12}px ${size * 0.34}px`,
        boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone', boxShadow: '0 8px 20px rgba(0,0,0,0.35)'}}>{text}</span>
    </div>
  );
};

// A brand's own subtitle box: white bold text, centred, on a solid rounded box in the
// brand colour (look.captionColor, default deep burgundy #5A1F2B), about 40% corner rounding. No tilt, no
// shadow games: it should look like the brand's reference. Fades in over 3 frames with a 4% grow.
const BrandBox: React.FC<{text: string; width: number; y: number; height: number; color?: string; bg?: string}> = ({text, width, y, height, color, bg}) => {
  const {body: fontFamily} = useKit();
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 3], [0, 1], {extrapolateRight: 'clamp'});
  const sc = interpolate(f, [0, 4], [0.96, 1], {extrapolateRight: 'clamp'});
  const size = Math.round(width * 0.056);
  return (
    <div style={{position: 'absolute', left: width * 0.07, right: width * 0.07, top: height * y, transform: `translateY(-50%) scale(${sc})`, textAlign: 'center', opacity: o}}>
      <span style={{fontFamily, fontWeight: 700, fontSize: size, lineHeight: 1.55, color: color ?? '#FFFFFF', background: bg ?? '#5A1F2B', padding: `${size * 0.2}px ${size * 0.55}px`,
        borderRadius: size * 0.4, boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone'}}>{text}</span>
    </div>
  );
};

// Pops in with a small overshoot, sits with a slow drift, pops out over its last 6 frames.
const Sticker: React.FC<{s: BrollSticker; width: number; height: number}> = ({s, width, height}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const inS = spring({frame: f, fps, config: {damping: 11, stiffness: 170, mass: 0.7}});
  const out = interpolate(f, [s.dur - 6, s.dur], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const drift = interpolate(f, [0, s.dur], [0, 1.5]);
  const scale = inS * out;
  return (
    <Img
      src={staticFile(s.src)}
      style={{position: 'absolute', width: s.width, left: width * s.x - s.width / 2, top: height * s.y, transform: `translateY(-50%) scale(${scale}) rotate(${(s.rotate ?? 0) + drift}deg)`,
        filter: 'drop-shadow(0 10px 18px rgba(0,0,0,0.45))'}}
    />
  );
};

// The end cue: pops in, points down at the link under the ad, fades out at the end.
const CtaCue: React.FC<{cta: NonNullable<BrollLook['cta']>}> = ({cta}) => {
  const {display: fontFamily} = useKit();
  const f = useCurrentFrame();
  const {width, height, fps} = useVideoConfig();
  const pop = spring({frame: f, fps, config: {damping: 12, stiffness: 150}});
  const out = interpolate(f, [cta.dur - 8, cta.dur], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const bob = Math.sin((f / fps) * Math.PI * 2 * 1.4) * height * 0.008;
  const color = cta.color ?? '#ffd400';
  const ink = /^#(ff|fe|fd|fc|fb|fa|f[0-9a-f])/i.test(color) && !/^#ff(2|3|4|5)/i.test(color) ? '#141414' : '#ffffff';
  const size = Math.round(width * 0.058);
  const y = height * (cta.y ?? 0.79);
  const label = (bg: string, fg: string) => (
    <div style={{fontFamily, fontWeight: 800, fontSize: size, letterSpacing: 1, color: fg, background: bg, padding: `${size * 0.28}px ${size * 0.7}px`,
      borderRadius: size, boxShadow: '0 12px 30px rgba(0,0,0,0.4)', whiteSpace: 'nowrap'}}>{cta.text}</div>
  );
  const arrow = (w: number, fill: string, stroke: string) => (
    <svg width={w} height={w * 1.1} viewBox="0 0 100 110" style={{filter: 'drop-shadow(0 8px 14px rgba(0,0,0,0.45))'}}>
      <path d="M35 4 H65 V58 H90 L50 104 L10 58 H35 Z" fill={fill} stroke={stroke} strokeWidth={7} strokeLinejoin="round" />
    </svg>
  );
  let body: React.ReactNode;
  if (cta.variant === 'arrow') body = (<div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: size * 0.3}}>{label('rgba(10,10,12,0.85)', '#fff')}<div style={{transform: `translateY(${bob}px)`}}>{arrow(width * 0.17, color, '#141414')}</div></div>);
  else if (cta.variant === 'pill') body = (<div style={{display: 'flex', alignItems: 'center', gap: size * 0.4, background: color, borderRadius: size * 1.2, padding: `${size * 0.25}px ${size * 0.35}px ${size * 0.25}px ${size * 0.8}px`, boxShadow: '0 12px 30px rgba(0,0,0,0.4)'}}>
      <span style={{fontFamily, fontWeight: 800, fontSize: size, color: ink, letterSpacing: 1, whiteSpace: 'nowrap'}}>{cta.text}</span>
      <div style={{width: size * 1.5, height: size * 1.5, borderRadius: '50%', background: ink, display: 'flex', alignItems: 'center', justifyContent: 'center', transform: `translateY(${bob * 0.7}px)`}}>
        <svg width={size * 0.9} height={size * 0.9} viewBox="0 0 100 100"><path d="M50 12 V80 M20 52 L50 84 L80 52" stroke={color} strokeWidth={14} fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </div></div>);
  else if (cta.variant === 'chevrons') body = (<div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: size * 0.1}}>{label(color, ink)}
      {[0, 1, 2].map((i) => { const ph = ((f / fps) * 2.2 - i * 0.28) % 1; const o = 0.25 + 0.75 * Math.max(0, Math.sin(Math.PI * (ph < 0 ? ph + 1 : ph))); return (
        <svg key={i} width={width * 0.17} height={width * 0.07} viewBox="0 0 120 50" style={{opacity: o, marginTop: -width * 0.012, filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.5))'}}><path d="M10 8 L60 42 L110 8" stroke="#fff" strokeWidth={13} fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>); })}</div>);
  else { const ph = ((f / fps) * 1.1) % 1; body = (<div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: size * 0.35}}>{label('rgba(10,10,12,0.85)', '#fff')}
      <div style={{position: 'relative', width: size * 3, height: size * 3}}>
        <div style={{position: 'absolute', inset: 0, borderRadius: '50%', border: `${size * 0.16}px solid ${color}`, transform: `scale(${0.6 + ph * 0.9})`, opacity: 1 - ph}} />
        <div style={{position: 'absolute', inset: size * 0.55, borderRadius: '50%', background: color, boxShadow: '0 6px 16px rgba(0,0,0,0.4)'}} />
      </div></div>); }
  // The arrow, chevrons and ring stack a label over a mark about 0.16 of the height tall: centred at 0.79 their bottom
  // reached 0.87, below the 4:5 area. They hang from their bottom
  // edge at 0.835 instead (cta.y moves that edge); the one-line pill stays centred at 0.79.
  const stacked = cta.variant !== 'pill';
  const top = stacked ? height * (cta.y ?? 0.835) : y;
  return (
    <div style={{position: 'absolute', left: 0, right: 0, top, display: 'flex', justifyContent: 'center', transform: `translateY(${stacked ? -100 : -50}%) scale(${pop})`, transformOrigin: stacked ? '50% 100%' : '50% 50%', opacity: out}}>{body}</div>
  );
};

// The setup stopwatch: a dark pill with the running time, then the final time and a green tick.
const Stopwatch: React.FC<{seconds: number; dur: number; x: number; y: number; style?: 'pill' | 'ring' | 'bar' | 'steps'; steps?: string[]}> = ({seconds, dur, x, y, style, steps}) => {
  const {body: fontFamily} = useKit();
  const f = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const pop = spring({frame: f, fps: 30, config: {damping: 13, stiffness: 160}});
  const t = Math.min(seconds, seconds * f / Math.max(1, dur));
  const done = f >= dur;
  const k = Math.min(1, f / Math.max(1, dur));
  const secs = `${Math.floor(t)}`;
  if (style === 'ring') {
    const R = width * 0.1, C = 2 * Math.PI * R, sw = width * 0.022;
    return (
      <div style={{position: 'absolute', left: width * x, top: height * y, transform: `translate(-50%, -50%) scale(${pop})`, width: R * 2 + sw * 2, height: R * 2 + sw * 2, filter: 'drop-shadow(0 12px 26px rgba(0,0,0,0.45))'}}>
        <svg width={R * 2 + sw * 2} height={R * 2 + sw * 2} style={{position: 'absolute', inset: 0}}>
          <circle cx={R + sw} cy={R + sw} r={R} fill="rgba(10,10,12,0.82)" stroke="rgba(255,255,255,0.18)" strokeWidth={sw} />
          <circle cx={R + sw} cy={R + sw} r={R} fill="none" stroke={done ? '#2fbf62' : '#ffd400'} strokeWidth={sw} strokeLinecap="round" strokeDasharray={`${C * k} ${C}`} transform={`rotate(-90 ${R + sw} ${R + sw})`} />
        </svg>
        <div style={{position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#fff', fontFamily, fontWeight: 800}}>
          <span style={{fontSize: R * 0.75, lineHeight: 1}}>{secs}</span><span style={{fontSize: R * 0.24, letterSpacing: 2, opacity: 0.85}}>{done ? 'SECONDS ✓' : 'SECONDS'}</span>
        </div>
      </div>);
  }
  if (style === 'bar') {
    const bw = width * 0.7, bh = width * 0.05;
    return (
      <div style={{position: 'absolute', left: width * x, top: height * y, transform: `translate(-50%, -50%) scale(${pop})`, width: bw, fontFamily, fontWeight: 800, color: '#fff', filter: 'drop-shadow(0 10px 22px rgba(0,0,0,0.5))'}}>
        <div style={{display: 'flex', justifyContent: 'space-between', fontSize: width * 0.045, marginBottom: width * 0.012}}><span>SETUP</span><span>{done ? `${seconds} SEC ✓` : `${secs} SEC`}</span></div>
        <div style={{height: bh, borderRadius: bh, background: 'rgba(10,10,12,0.78)', overflow: 'hidden', border: '3px solid rgba(255,255,255,0.85)'}}>
          <div style={{width: `${k * 100}%`, height: '100%', background: done ? '#2fbf62' : '#ff2e93'}} />
        </div>
      </div>);
  }
  if (style === 'steps') {
    const items = steps ?? ['PULL THE TAB', 'PAIR IN THE APP', 'INTO THE BAG'];
    const fs = width * 0.05;
    return (
      <div style={{position: 'absolute', left: width * x, top: height * y, transform: `translate(-50%, -50%) scale(${pop})`, background: 'rgba(255,255,255,0.94)', borderRadius: fs * 0.8, padding: `${fs * 0.6}px ${fs * 0.9}px`, fontFamily, fontWeight: 800, color: '#141414', boxShadow: '0 14px 34px rgba(0,0,0,0.4)', whiteSpace: 'nowrap'}}>
        {items.map((it, i) => { const on = k >= (i + 1) / items.length - 0.02; return (
          <div key={i} style={{display: 'flex', alignItems: 'center', gap: fs * 0.5, fontSize: fs, margin: `${fs * 0.15}px 0`, opacity: on || k > i / items.length ? 1 : 0.45}}>
            <span style={{width: fs * 1.2, height: fs * 1.2, borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: on ? '#2fbf62' : '#e9ecef', color: '#fff', fontSize: fs * 0.8}}>{on ? '✓' : ''}</span>{it}</div>); })}
        <div style={{marginTop: fs * 0.35, fontSize: fs * 0.8, color: done ? '#2b8a3e' : '#495057', textAlign: 'center'}}>{done ? `DONE IN ${seconds} SECONDS` : `0:${String(Math.floor(t)).padStart(2, '0')}`}</div>
      </div>);
  }
  const mm = Math.floor(t / 60), ss = Math.floor(t % 60), cs = Math.floor((t * 100) % 100);
  const size = Math.round(width * 0.075);
  return (
    <div style={{position: 'absolute', left: width * x, top: height * y, transform: `translate(-50%, -50%) scale(${pop})`, display: 'flex', alignItems: 'center', gap: size * 0.3,
      background: done ? '#14a44d' : 'rgba(10,10,12,0.86)', borderRadius: size, padding: `${size * 0.22}px ${size * 0.5}px`, boxShadow: '0 14px 34px rgba(0,0,0,0.45)'}}>
      <span style={{fontFamily, fontWeight: 800, fontSize: size * 0.62, color: '#fff'}}>{done ? '✓' : '⏱'}</span>
      <span style={{fontFamily, fontWeight: 800, fontSize: size, color: '#fff', fontVariantNumeric: 'tabular-nums', letterSpacing: 1}}>{`${mm}:${String(ss).padStart(2, '0')}.${String(cs).padStart(2, '0')}`}</span>
    </div>
  );
};

const Presenter: React.FC<{p: BrollPresenter; width: number; height: number; total: number}> = ({p, width, height, total}) => {
  const w = width * p.scale, h = w * p.srcH / p.srcW;
  const style: React.CSSProperties = {position: 'absolute', width: w, height: h, left: width * (p.x ?? 0.5) - w / 2, top: height * p.y,
    filter: p.shadow === 'none' ? undefined : `drop-shadow(${p.shadow ?? '0 12px 28px rgba(0,0,0,0.38)'})`};
  const runs: [number, number][] = [];
  let at = 0;
  for (const [a, b] of [...(p.hide ?? [])].sort((m, n) => m[0] - n[0])) { if (a > at) runs.push([at, a]); at = Math.max(at, b); }
  if (at < total) runs.push([at, total]);
  if (p.pieces) {
    const [ax, ay] = p.anchor ?? [0.5, 0.2];
    const out: React.ReactNode[] = [];
    for (const pc of p.pieces) {
      const z = pc.zoom ?? 1, zw = w * z, zh = h * z;
      const left = (style.left as number) + ax * w - ax * zw, top = (style.top as number) + ay * h - ay * zh;
      const st: React.CSSProperties = {...style, width: zw, height: zh, left, top};
      for (const [a, b] of runs) {
        const s0 = Math.max(a, pc.from), s1 = Math.min(b, pc.to);
        if (s1 > s0) out.push(<Sequence key={`${pc.from}-${s0}`} from={s0} durationInFrames={s1 - s0} premountFor={30}>
          <OffthreadVideo src={staticFile(p.src)} transparent muted trimBefore={pc.src + s0 - pc.from} style={st} />
        </Sequence>);
      }
    }
    return <>{out}</>;
  }
  const end = p.frames ? p.frames - (p.trimBefore ?? 0) : total;
  return <>{runs.map(([a, b]) => (
    <React.Fragment key={a}>
      {Math.min(b, end) > a ? <Sequence from={a} durationInFrames={Math.min(b, end) - a} premountFor={30}>
        <OffthreadVideo src={staticFile(p.src)} transparent muted trimBefore={(p.trimBefore ?? 0) + a} style={style} />
      </Sequence> : null}
      {b > end ? <Sequence from={Math.max(a, end)} durationInFrames={b - Math.max(a, end)}>
        <Freeze frame={0}><OffthreadVideo src={staticFile(p.src)} transparent muted trimBefore={(p.trimBefore ?? 0) + end - 1} style={style} /></Freeze>
      </Sequence> : null}
    </React.Fragment>
  ))}</>;
};

export const BrollEdit: React.FC<BrollEditProps> = (p) => {
  const look = p.look ?? {};
  const grade = GRADES[look.grade ?? 'natural'] ?? GRADES.natural;
  const sentence = look.captionStyle === 'sentence';
  const karaoke = look.captionStyle === 'karaoke';
  const win = {top: Math.round(p.height * 0.158), side: Math.round(p.width * 0.045), r: Math.round(p.width * 0.035)};
  const frame = useCurrentFrame();
  // punch: a 3-frame zoom bump on a word that eases back over the next few frames
  const punch = (look.punch ?? []).reduce((k, pu) => {
    const d = frame - pu.from, len = pu.dur ?? 10;
    if (d < 0 || d > len) return k;
    const up = interpolate(d, [0, 3, len], [0, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.quad)});
    return k + (pu.amount ?? 0.08) * up;
  }, 0);
  const spk = look.speakers;
  const colorOf = (c: BrollCaption) => (spk && c.speaker ? spk[c.speaker]?.color : undefined) ?? look.captionText;
  const shotLayer = p.shots.map((s, i) => {
    const sg = s.grade ? GRADES[s.grade] : undefined;
    const filter = look.before && s.from < look.before.until ? BEFORE[look.before.grade] : sg && sg.filter !== 'none' ? sg.filter : undefined;
    if (!s.freeze || s.freeze >= s.dur) return (
      <Sequence key={`s${i}`} from={s.from} durationInFrames={s.dur} premountFor={p.fps}>
        <AbsoluteFill style={{filter}}><Enter kind={s.enter} id={`s${i}`}><Shot shot={s} /></Enter></AbsoluteFill>
        {sg?.tint ? <AbsoluteFill style={{backgroundColor: sg.tint, mixBlendMode: 'soft-light'}} /> : null}
      </Sequence>
    );
    // A freeze-frame: the shot plays up to `freeze`, then holds that frame (with a white flash) until the cut.
    return (
      <Sequence key={`s${i}`} from={s.from} durationInFrames={s.dur} premountFor={p.fps}>
        <Sequence durationInFrames={s.freeze}><AbsoluteFill style={{filter}}><Shot shot={s} /></AbsoluteFill></Sequence>
        <Sequence from={s.freeze} durationInFrames={s.dur - s.freeze}>
          <AbsoluteFill style={{filter}}><Freeze frame={s.freeze}><Shot shot={{...s, freeze: undefined}} /></Freeze></AbsoluteFill>
          <Flash />
        </Sequence>
      </Sequence>
    );
  });
  return (
    <KitCtx.Provider value={kitOf(look.font)}>
    <AbsoluteFill style={{backgroundColor: '#000', fontSynthesis: 'none'}}>
      {look.window ? <AbsoluteFill style={{filter: `${grade.filter === 'none' ? '' : grade.filter} blur(38px) brightness(0.5)`, transform: 'scale(1.15)'}}>{shotLayer}</AbsoluteFill> : null}
      <AbsoluteFill style={{filter: grade.filter, ...(punch ? {transform: `scale(${1 + punch})`} : {}), ...(look.window ? {clipPath: `inset(${win.top}px ${win.side}px ${win.top}px ${win.side}px round ${win.r}px)`} : {})}}>
        {shotLayer}
      </AbsoluteFill>
      {look.window ? <div style={{position: 'absolute', left: win.side, right: win.side, top: win.top, bottom: win.top, borderRadius: win.r, boxShadow: 'inset 0 0 0 4px rgba(255,255,255,0.9), 0 30px 70px rgba(0,0,0,0.45)'}} /> : null}
      {grade.tint ? <AbsoluteFill style={{backgroundColor: grade.tint, mixBlendMode: 'soft-light'}} /> : null}
      {p.presenter ? <Presenter p={p.presenter} width={p.width} height={p.height} total={p.durationInFrames} /> : null}
      {look.vignette ? <AbsoluteFill style={{background: `radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,${look.vignette}) 100%)`}} /> : null}
      {look.grain ? <Grain opacity={look.grain} /> : null}
      {look.rec ? <Sequence durationInFrames={Math.max(1, look.rec.until)}><Rec /></Sequence> : null}
      {look.headline ? (
        <Sequence from={look.headline.from} durationInFrames={Math.max(1, look.headline.dur)}>
          <Headline text={look.headline.text} dur={look.headline.dur} y={look.headline.y ?? 0.25} style={look.headline.style} />
        </Sequence>
      ) : null}
      {(look.stamps ?? []).map((st, i) => (
        <Sequence key={`st${i}`} from={st.from} durationInFrames={Math.max(1, st.dur)}>
          <Stamp text={st.text} dur={st.dur} x={st.x ?? 0.08} y={st.y ?? 0.17} color={st.color} size={st.size} />
        </Sequence>
      ))}
      {look.disclaimer ? (
        <Sequence from={look.disclaimer.from} durationInFrames={Math.max(1, look.disclaimer.dur)}>
          <FinePrint text={look.disclaimer.text} y={look.disclaimer.y ?? 0.822} />
        </Sequence>
      ) : null}
      {(look.features ?? []).map((ft, i) => (
        <Sequence key={`ft${i}`} from={ft.from} durationInFrames={Math.max(1, ft.dur)} premountFor={p.fps}>
          <FeatureChip text={ft.text} dur={ft.dur} y={ft.y ?? 0.24} color={ft.color} />
        </Sequence>
      ))}
      {look.timer ? (
        <Sequence from={look.timer.from} durationInFrames={Math.max(1, look.timer.dur + (look.timer.hold ?? 45))}>
          <Stopwatch seconds={look.timer.seconds} dur={look.timer.dur} x={look.timer.x ?? 0.5} y={look.timer.y ?? (look.timer.style === 'steps' ? 0.3 : 0.22)} style={look.timer.style} steps={look.timer.steps} />
        </Sequence>
      ) : null}
      {/* accent `under`: drawn below the titles, so a spotlight dims the picture and not the words */}
      {(look.accents ?? []).map((a, i) => a.under ? (
        <Sequence key={`au${i}`} from={a.from} durationInFrames={Math.max(1, a.dur)} premountFor={p.fps}>
          <KitAccentView a={a} />
        </Sequence>
      ) : null)}
      {(look.titles ?? []).map((t, i) => (
        <Sequence key={`ti${i}`} from={t.from} durationInFrames={Math.max(1, t.dur)} premountFor={p.fps}>
          {t.style ? <KitTitle t={t} /> : <Title t={t} />}
        </Sequence>
      ))}
      {look.cta ? (
        <Sequence from={look.cta.from} durationInFrames={Math.max(1, look.cta.dur)} premountFor={p.fps}>
          <CtaCue cta={look.cta} />
        </Sequence>
      ) : null}
      {(look.accents ?? []).map((a, i) => a.under ? null : (
        <Sequence key={`ac${i}`} from={a.from} durationInFrames={Math.max(1, a.dur)} premountFor={p.fps}>
          <KitAccentView a={a} />
        </Sequence>
      ))}
      {look.progress ? (
        <Sequence from={look.progress.from ?? 0} durationInFrames={Math.max(1, look.progress.dur ?? p.durationInFrames)}>
          <Progress p={look.progress} total={look.progress.dur ?? p.durationInFrames} />
        </Sequence>
      ) : null}
      {(p.captions ?? []).map((c0, i) => {
        // A hyphenated word never breaks over two lines ("Carry-" / "On Plus"): word joiners around the hyphen.
        const c = ['sentence', 'boxed', 'karaoke', 'minimal', 'brandbox', 'outline'].includes(c0.style ?? look.captionStyle ?? '') ? {...c0, text: c0.text.replace(/(\w)-(?=\w)/g, '$1\u2060-\u2060')} : c0;
        // While the end cue is on screen the captions move up out of its way.
        // capY: where they go (default 0.6); 0.69 keeps them under a product held at chest height.
        const yy = (d: number) => c.y !== undefined ? c.y : (look.cta && c.from >= look.cta.from - 3 ? Math.min(p.captionY ?? d, look.cta.capY ?? 0.6) : p.captionY ?? d);
        const cs = c.style ?? look.captionStyle;
        return (
        <Sequence key={`c${i}`} from={c.from} durationInFrames={Math.max(1, c.to - c.from)}>
          <AbsoluteFill style={look.captionScale ? {transform: `scale(${look.captionScale})`, transformOrigin: `50% ${yy(['bold', 'wordbox', 'fill', 'pop', undefined].includes(cs) ? 0.7 : 0.79) * 100}%`} : undefined}>
          {cs === 'bold' ? <BoldWord text={c.text} width={p.width} height={p.height} y={yy(0.7)} color={colorOf(c)} /> : cs === 'boxed' ? <BoxedLine text={c.text} width={p.width} height={p.height} y={yy(0.79)} neon={look.grade === 'neon'} color={colorOf(c)} /> : cs === 'karaoke' ? <Karaoke text={c.text} words={c.words ?? []} width={p.width} height={p.height} y={yy(0.79)} color={colorOf(c)} /> : cs === 'sentence' ? <Subtitle text={c.text} width={p.width} height={p.height} y={yy(0.79)} color={colorOf(c)} />
            : cs === 'wordbox' ? <WordBox text={c.text} words={c.words} width={p.width} height={p.height} y={yy(0.7)} color={colorOf(c) ?? look.captionColor} /> : cs === 'minimal' ? <Minimal text={c.text} width={p.width} height={p.height} y={yy(0.79)} color={colorOf(c)} /> : cs === 'fill' ? <FillWords text={c.text} words={c.words} width={p.width} height={p.height} y={yy(0.7)} color={colorOf(c) ?? look.captionColor} /> : cs === 'brandbox' ? <BrandBox text={c.text} width={p.width} height={p.height} y={yy(0.79)} color={colorOf(c)} bg={look.captionColor} /> : cs === 'outline' ? <Outline text={c.text} width={p.width} height={p.height} y={yy(0.79)} color={colorOf(c)} /> : <Caption text={c.text} width={p.width} height={p.height} y={yy(0.7)} color={colorOf(c)} />}
          </AbsoluteFill>
        </Sequence>
      );})}
      {spk && look.speakerTags !== false ? (() => {
        // one tag per run of captions by the same speaker, from its first caption to its last
        const runs: {speaker: string; from: number; to: number; y: number}[] = [];
        for (const c of p.captions ?? []) {
          if (!c.speaker || !spk[c.speaker]) continue;
          const cs = c.style ?? look.captionStyle;
          const base = ['sentence', 'boxed', 'karaoke', 'minimal', 'brandbox', 'outline'].includes(cs ?? '') ? 0.79 : 0.7;
          const cy = look.cta && c.from >= look.cta.from - 3 ? Math.min(p.captionY ?? base, 0.6) : p.captionY ?? base;
          const last = runs[runs.length - 1];
          if (last && last.speaker === c.speaker && c.from - last.to < p.fps * 1.2) { last.to = c.to; last.y = cy; }
          else runs.push({speaker: c.speaker, from: c.from, to: c.to, y: cy});
        }
        return runs.map((r, i) => (
          <Sequence key={`sp${i}`} from={r.from} durationInFrames={Math.max(1, r.to - r.from)}>
            <SpeakerTag name={spk[r.speaker].name} color={spk[r.speaker].color} since={0} y={r.y - (['sentence', 'boxed', 'karaoke', 'minimal'].includes(look.captionStyle ?? '') ? 0.062 : 0.078)} />
          </Sequence>
        ));
      })() : null}
      {(p.stickers ?? []).map((s, i) => (
        <Sequence key={`k${i}`} from={s.from} durationInFrames={s.dur} premountFor={p.fps}>
          <Sticker s={s} width={p.width} height={p.height} />
        </Sequence>
      ))}
      {(p.ambience ?? []).map((a, i) => (
        <Sequence key={`a${i}`} from={a.from} durationInFrames={a.dur}>
          <Audio src={staticFile(a.src)} loop volume={(f) => a.volume * Math.max(0, Math.min(1, a.fadeIn ? f / a.fadeIn : 1, a.fadeOut ? (a.dur - f) / a.fadeOut : 1))} />
        </Sequence>
      ))}
      {p.voice ? <Audio src={staticFile(p.voice)} volume={p.voiceVolume ?? 1} /> : null}
    </AbsoluteFill>
    </KitCtx.Provider>
  );
};
