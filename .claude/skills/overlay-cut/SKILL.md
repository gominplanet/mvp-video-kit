---
name: overlay-cut
description: Finish the creator's own edit without changing it - their picture and sound stay exactly as they cut them; Claude adds captions, titles, accents, B-roll inserts on their cuts, music if wanted, fine print and the end cue. Use when the creator says they cut it themselves, or the file is their finished edit.
---

# Overlays on their own cut

Their cut is final: never re-cut, trim, speed up or re-time it. Ask before removing even a long silence or a false
start you notice; tell them instead.

1. `node scripts/edit-setup.mjs overlay <brand> <date>-<id>-<slug>-their-cut "<path to their file>"`
   It makes a short-GOP copy, transcribes it, levels the sound and writes `their-cuts.json` (every cut in their edit)
   and `their-cut-sheet.jpg`. A black, silent tail at the end: tell them; end the piece at the last picture frame.
2. `python3 scripts/th-retime.py edits/<brand>/<folder> --write`, then `python3 scripts/th-dropscan.py edits/<brand>/<folder>`.
   Confirm each gap it finds by listening and add the missing words to words.json. Captions follow what they said, not
   the script.
3. Plan `th-plan.json` from `templates/th-plan-overlay.json`: `"tail": 0`, `"punch": [1, 1]`. Every insert starts or ends
   exactly on one of their cuts, or at least 1 s from one, so no sliver of their shot flashes. Where their cut leaves a
   required point unsaid, write it as a `look.features` chip and tell them it's written, not said.
4. Build, stills, render, check as in `/talking-head` steps 6-7. Name the output after their file, with a suffix
   (`<their name> - captions.mp4`); never overwrite their file.
