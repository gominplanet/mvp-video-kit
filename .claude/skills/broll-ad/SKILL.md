---
name: broll-ad
description: Edit a B-roll voiceover ad - the creator's clips cut to a voiceover (their own recording or their ElevenLabs clone), with captions, titles, accents, music and an end cue from the look kit - then build, render and check it. Use for one video or after /write-videos for a batch.
---

# B-roll ad

Read `docs/workflow-spec.md` (plan fields) and `docs/look-kit.md` (names) if you haven't this session.

1. **Inputs ready?** brief.md, the catalog, an approved script, a voice. No approved script: `/write-videos` first.
   No voice: ElevenLabs (if connected and the brief allows) or the creator records (see `/write-videos` step 6).
2. **Edit folder:** `node scripts/edit-setup.mjs voice <brand> <date>-<id>-<slug> <voice> [--words <words.json>]`,
   then `python3 scripts/th-retime.py edits/<brand>/<folder> --write`. Brand names written the brief's way: set
   `captionReplace` in the plan; a name that must stay on one caption: `captionKeep`.
3. **Plan.** From a batch file: `python3 scripts/plan-from-scripts.py brands/<brand>/scripts/<batch>.json <ID>`.
   By hand: `templates/plan.json`. Rules:
   - each line's shots show what the line says; cut to the product when it is named;
   - a look mix that differs from the brand's last videos (font, title style, caption style, grade, end cue);
   - one or two titles for the punchiest moments, a hook title on screen from 0.1 s; titles off faces and off the
     product; everything inside the 4:5 area;
   - music bed 0.15-0.2 under the voice; fine print (`look.disclaimer`) when the brief asks;
   - the end cue says what the CTA says ("LINK BELOW"); sale words only where brief.md's offer is live.
4. **Build:** `node scripts/broll-build.mjs <folder> --edits edits/<brand> --index footage/<brand>/.index/index.json`.
   Fix every error it lists (jump cuts, shots too short, banned words, 4:5). Read its warnings.
5. **Stills before render:** `node scripts/th-render.mjs <folder> --edits edits/<brand> --stills 0.5,3,6,... --sheet edits/<brand>/<folder>/stills.jpg`
   at every title, accent and cut. Look: faces covered? text readable on that background? product clear?
6. **Render:** `node scripts/th-render.mjs <folder> --edits edits/<brand> --scale 1 --out renders/<brand>/<ID>-<slug>.mp4 --flashscan`
   (`--scale 2` for 4K). A captions-off copy if the brand wants one: add `--no-captions` and `-no-captions` to the name.
7. **`/check-render`** on it before you call it done.
