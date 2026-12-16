---
name: write-videos
description: Write a batch of unique videos for a brand from the footage in its folders ("make me 10 unique videos from this footage") - one angle per video, every line paired with a catalog shot, checked against the brief, then a scripts PDF for approval; then voices (ElevenLabs if connected and allowed, otherwise a recording sheet for the creator) and music (vidIQ if connected, otherwise their tracks or none).
---

# Write videos

Read `docs/script-writing.md` and `docs/hooks-and-variations.md` first, and `brands/<brand>/brief.md` and
`footage/<brand>/catalog.json` every time. No catalog yet? Run `/catalog-footage` first.

1. **Check the session.** ElevenLabs tools present? vidIQ tools present? The brief's `aiVoice`, `aiMusic`, `music`.
   Decide voice (`elevenlabs` or `record`) and music (vidIQ, their tracks, or none) by the table in docs/kit-rules.md, and say
   which in one line. If the brief bans AI and the connector is on, tell them you'll use their own voice instead.
2. **Ask only what you can't decide:** how many videos, who speaks (one voice, or two for duets), any angle they want
   (holiday, gift, sale). Use AskUserQuestion with your recommendation first.
3. **Plan the batch.** One distinct angle per video (gift, problem/fix, story, skeptic, list, comparison, demo,
   myth vs truth, before/after...), a different hook formula each, a different CTA line each (from the brief's), a
   different look mix each. Earlier batches of the brand are in `brands/<brand>/scripts/`: don't repeat their angles.
4. **Write every line with its shot** from the catalog (clip id + in-point, and a note), or `"missing"` with what to
   film. Lines are first person, short, said out loud. Claims only from brief.md. Hook in the first seconds; the hook
   must pay off. True stories only where the brief says so; never invent results, reviews or endorsements.
   Save `brands/<brand>/scripts/<batch>.json` in the shape of `templates/scripts.json`.
5. **Check:** `python3 scripts/script-check.py brands/<brand>/scripts/<batch>.json`. Fix every error; judge each warning.
   Then `--doc` for the scripts PDF and teleprompter text. Send them the PDF. **Stop here until they approve.**
   Lines marked missing: offer `/shoot-plan`.
6. **Voices after approval.**
   - ElevenLabs: their clone, one take per video (`creative_generate_speech`); keep the word timings it returns. Say
     brand names the way the brief says them; keep the script's spelling in words.json. Listen for wrong words in each
     take (a "for" heard as "from" changes the claim): re-take the line if unsure.
   - Record: tell them the recording sheet is page 1 of the PDF, the teleprompter text is in
     `brands/<brand>/teleprompter/`, and where to drop files (`voiceovers/<brand>/`). Wait. When the files arrive:
     `python3 scripts/vo-split.py brands/<brand>/scripts/<batch>.json voiceovers/<brand>/<file>...`
     It lists lines it couldn't find: ask them to re-record exactly those. If they changed a line's wording, set `said`
     on that line in the batch file (captions follow what was said).
7. **Edit folders:** for each video, `node scripts/edit-setup.mjs voice <brand> <date>-<id>-<slug> <voice file> [--words ...]`,
   then `python3 scripts/th-retime.py edits/<brand>/<folder> --write`. Put the folder name in the batch file.
8. **Music:** vidIQ: one instrumental per video in its own style (prompt says instrumental, the melody on instruments),
   sent one call at a time; save to `music/<brand>/raw/`. Their tracks: from `music/<brand>/`. Then for each:
   `python3 scripts/music-voicecheck.py <track>` (reject any with a voice), and
   `python3 scripts/music-fit.py <track> <voice seconds + 1.25> music/<brand>/music-<id>.mp3`.
9. **Edit:** `/broll-ad` for each B-roll video (`plan-from-scripts.py` builds all of them at once); `/talking-head`
   for any video filmed to camera. Then `/check-render` on every render before calling the batch done.
