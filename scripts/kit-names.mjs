// The look kit's names (src/broll/kit.tsx), for the builds to check a plan against.
// Keep in step with kit.tsx when a piece is added or removed.
export const KIT = {
  fonts: ['montserrat', 'anton', 'bebas', 'archivo', 'bricolage', 'fraunces', 'serif', 'marker', 'bungee', 'shrikhand', 'unbounded', 'grotesk', 'lilita', 'bangers', 'syne', 'inter', 'poppins'],
  titleStyles: ['slam', 'highlight', 'marker', 'typewriter', 'reveal', 'strike', 'neon', 'bubble', 'tape', 'pass', 'ink', 'echo', 'sticker', 'counter', 'burst', 'cutout', 'gifttag', 'ribbon', 'stackbox'],
  frames: ['tilt', 'flat', 'pip', 'duo', 'stage', 'pair', 'xmas-ornament', 'xmas-lights', 'xmas-candy', 'xmas-unwrap', 'xmas-stocking'], // xmas-*: holidayFrames.tsx
  devices: ['iphone', 'android'],
  accents: ['arrow', 'circle', 'spotlight', 'confetti', 'lower', 'chapter', 'callout', 'route', 'bow', 'giftlist', 'snow', 'lights', 'sparkle'],
  // motion kit: shot entrances and the route accent's vehicles
  enters: ['zoom', 'whip', 'whipup', 'spin'],
  icons: ['plane', 'train', 'car', 'ship'],
  captionStyles: ['pop', 'sentence', 'karaoke', 'bold', 'boxed', 'wordbox', 'minimal', 'fill', 'brandbox', 'outline'],
  grades: ['natural', 'warm', 'cool', 'neon', 'bright', 'film', 'teal', 'pastel', 'punch', 'mono', 'screen'],
};
// Caption styles that light up word by word need each word's start; sentence styles show whole sentences.
export const WORD_TIMED = ['karaoke', 'wordbox', 'fill'];
// brandbox: a brand's own subtitle box (white Inter Bold on a rounded box); colour from look.captionColor.
export const SENTENCE_STYLES = ['sentence', 'boxed', 'karaoke', 'minimal', 'brandbox', 'outline'];
// Checks a plan's look-kit choices; returns warnings for unknown names.
export function checkKit(look = {}, shots = []) {
  const w = [];
  const bad = (what, v, list) => { if (v !== undefined && !list.includes(v)) w.push(`look kit: unknown ${what} "${v}" (known: ${list.join(', ')})`); };
  bad('font', look.font, KIT.fonts);
  bad('caption style', look.captionStyle, KIT.captionStyles);
  bad('grade', look.grade, KIT.grades);
  for (const t of look.titles ?? []) { bad('title style', t.style, KIT.titleStyles); bad('font', t.font === 'kit' ? undefined : t.font, KIT.fonts); }
  for (const a of look.accents ?? []) { bad('accent', a.type, KIT.accents); if (a.type === 'route') bad('route icon', a.icon, KIT.icons); }
  if ((look.accents ?? []).some((a) => a.type === 'circle')) w.push('look kit: no "circle" accent (the hand-drawn ring): it reads as amateur; point with an arrow, callout or spotlight');
  for (const s of shots) { bad('frame', s.frame, KIT.frames); bad('device', s.device, KIT.devices); bad('grade', s.grade, KIT.grades); bad('entrance', s.enter, KIT.enters); }
  return w;
}
// An Android phone body may only hold a recording made on an Android phone (an iPhone recording shows iOS inside it).
export const isAndroid = (id, entry) => /android/i.test(id) || entry?.os === 'android' || (entry?.tags ?? []).includes('android');
