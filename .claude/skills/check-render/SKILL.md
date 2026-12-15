---
name: check-render
description: Check a finished render before calling it done - hear each line against the script, caption coverage, flashes of stray frames, the 4:5 area at every title, the end of every shot, faces and banned things on screen, music length, loudness. Use after every render, and before telling the creator a video is ready.
---

# Check a render

Run all of these; fix what they find and re-render; then report plainly what passed and what you couldn't check.

1. **Every line, by ear:** `python3 scripts/verify-lines.py renders/<brand>/<file>.mp4 edits/<brand>/<folder>`.
   Listen to every "??" line: clipped word, doubled word, a line running into the next, a cut inside a word.
2. **Stray frames:** `node scripts/broll-flashscan.mjs renders/<brand>/<file>.mp4 edits/<brand>/<folder>/edit.json`.
   Look at each hit (a title landing or a fast pan can be a false alarm).
3. **4:5 area:** `node scripts/crop45-sheet.mjs renders/<brand>/<file>.mp4 edits/<brand>/<folder>/edit.json /tmp/<id>-45.jpg`.
   Every title, accent, caption and end cue inside it, readable, off faces and off the product.
4. **Shot ends:** `node scripts/shot-ends.mjs /tmp/<id>-ends.jpg edits/<brand>/<folder>/edit.json renders/<brand>/<file>.mp4`.
   Nothing gone comes back, nobody drops a pose, no hand or logo slides in.
5. **Frames every 0.5 s** where the footage is busy: anything brief.md bans (other brands, prices, kids, strangers'
   faces, readable addresses or cards), people talking under a voiceover line.
6. **Sound:** the music runs to the end (not faded out early); no voice in the bed; the voice at about -19 LUFS.
7. **Brief:** the hook in time, the required points said (or written, and say so), the CTA, fine print, the length, the
   size (1080x1920 or 4K as asked). Sale videos: note the offer's end date.
8. Report: the file path, length, size, and a two-line summary per check. Give the creator the file
   (and a captions-off copy when the brand wants one).
