---
name: looks
description: Show the look kit - render a labelled preview reel of every font, title style, phone frame, accent, caption style, grade, entrance and holiday piece over the creator's own clips - and pick a distinct look mix for each video of a batch. Use the first time, when the creator asks what styles exist, or before adding a new style.
---

# Looks

1. **Preview reel** over their own footage:
   `node scripts/kit-showcase.mjs --index footage/<brand>/.index/index.json [--app <screen recording clip id>]`
   `node scripts/th-render.mjs kit-showcase --edits edits/_kit --scale 1 --out renders/_kit/look-kit-preview.mp4`
   Give them the reel; each piece is labelled at the top with its name.
2. **A mix per video:** a font, a title style (one or two titles), a caption style and colour, a grade, an end-cue
   variant and colour, maybe one accent. Neighbouring videos never share a font, title style or frame. Brands with their
   own text guide (fonts, caption style, colours) use it instead of a mix. Never the `circle` accent.
3. **A new style** (a piece the kit doesn't have): build it in `src/broll/kit.tsx`, add its name to
   `scripts/kit-names.mjs`, show it in a short labelled preview first, and use it only after the creator approves.
