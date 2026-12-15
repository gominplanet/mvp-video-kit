---
name: catalog-footage
description: Index and describe a brand's footage so scripts can be written from it - make edit-ready copies, find the cuts, make contact sheets, and write catalog.json with what each clip shows second by second, the usable stretches, the moments that matter and what to avoid. Use when new clips are dropped in footage/<brand>/.
---

# Catalog footage

Scripts can only be as good as this map. Take the time to look.

1. **Copies.** Originals stay in `footage/<brand>/originals/` (ask them to move their clips there if they're loose).
   `node scripts/prep-footage.mjs footage/<brand>/originals footage/<brand>/h264`
   Never write into the originals folder; the script refuses an output that matches an input.
2. **Index.** `node scripts/broll-index.mjs --dir footage/<brand>/h264 --out footage/<brand>/.index`
   (finds cuts inside clips at frame accuracy, unsteady stretches and light changes, makes contact sheets).
   For a closer look at one clip: `node scripts/broll-index.mjs --look <id> 1.2 2.5 3.8 --out footage/<brand>/.index`
   (`--look` must come right after the script name).
3. **Look at every sheet** in `footage/<brand>/.index/sheets/` and the batch sheets, then frames every 0.5 s where it
   matters (`node scripts/multi-sheet.mjs out.jpg 180 0.5 8 footage/<brand>/h264/<clip>.mp4@2-6`).
4. **Write `footage/<brand>/catalog.json`**, one entry per clip id:
   `{"summary": "...", "tags": ["talking", "product", "hands", "outdoors"...], "product": true|false,
     "moments": [{"at": 2.38, "what": "the knife comes down"}], "usable": [[0.3, 4.1]],
     "avoid": [{"from": 5.6, "to": 6.0, "why": "flare-up"}], "faces": "who is on screen and when", "speech": "talking 3-9 s"}`
   Mark: other brands' logos, readable personal info (addresses, cards, plates), kids, people who aren't the creator,
   anything the brief bans, a person talking (a voiceover never plays over someone saying other words), a pose dropped
   at the end of a take, jump cuts inside a take.
5. If they have the brand's screen recording or product photos, catalog them too; own footage comes first in edits.
6. **Report** in a few lines: what the footage covers well, what's thin, and the shots that would unlock better videos.
   Next: `/write-videos`.
