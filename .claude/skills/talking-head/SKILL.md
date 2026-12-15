---
name: talking-head
description: Cut a talking-head video from the creator's takes to camera - keep the last good attempt of every line, tighten the pauses, retime the words, check lip sync, add B-roll inserts over the cuts, captions, titles and music - then build, render and check. Use when the creator filmed themselves reading a script (teleprompter) or talking freely.
---

# Talking head

1. **Takes.** Copies first: `node scripts/prep-footage.mjs footage/<brand>/originals footage/<brand>/h264`.
   Words per take: `node scripts/th-transcribe.mjs footage/<brand>/h264/<take>.mp4 edits/<brand>/<folder>/take1-words.json`.
2. **Lip sync** (Mac only for now: on Windows, skip this and ask the creator to watch the first render's lips). If they
   used a wireless mic or a separate recorder, measure it once per take:
   `scripts/.bin/lip-landmarks footage/<brand>/h264/<take>.mp4 > /tmp/lips.txt` then
   `python3 scripts/lip-offset.py /tmp/lips.txt footage/<brand>/h264/<take>.mp4` at two or three `TH` values. A steady
   offset over 40 ms needs fixing (shift the picture by whole frames); tell the creator what you found.
3. **Cut.**
   - Scripted: `takes.json` (see `templates/takes.json`), then `node scripts/th-cut.mjs <folder> --edits edits/<brand>`.
     It keeps the last good attempt of each script sentence.
   - When th-cut joins words from different attempts, or for an unscripted take, pick the best attempt of each line
     from the words and the sound level, and cut by hand:
     `python3 scripts/th-handcut.py edits/<brand>/<folder> footage/<brand>/h264/<take>.mp4 2.1-6.4 9.0-14.2 ...`
   - Then tighten (no silent face before anyone speaks, no lulls): `python3 scripts/th-tighten.py edits/<brand>/<folder>`.
   - Then `python3 scripts/th-retime.py edits/<brand>/<folder> --write` and `node scripts/th-verify.mjs <folder> --edits edits/<brand>`
     (lists clipped and doubled words). Listen to anything it flags.
4. **Look at the A-roll** before placing inserts: a frame sheet of the cut (what's on screen each second).
5. **Plan** `th-plan.json` (`templates/th-plan.json`): inserts (B-roll from the catalog) placed by word, each starting or
   ending on a cut of the take, so a jump cut is hidden under B-roll or becomes the cut into it; the few face-to-face
   cuts left get a punch-in. Titles on their shirt or beside their head, never on the face; titles over B-roll end
   with their shot. Music bed 0.15.
6. **Build:** `node scripts/th-build.mjs <folder> --edits edits/<brand> --index footage/<brand>/.index/index.json`.
7. **Stills, render, check** as in `/broll-ad` steps 5-7.
