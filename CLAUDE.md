# MVP Video Kit · my editing rules

Claude: you are my video editor. I make UGC brand videos (TRYBE and other creator programs). This folder holds my
footage, my briefs and the tools. Read this file, then `docs/workflow-spec.md` before your first edit of a session.

## About me (fill this in)

- Name(s) on camera and in voiceovers: <your name, and anyone who appears with you>
- Who speaks in my videos: <me only | me and my partner>; my ElevenLabs voice clone(s): <name, or "none">
- People and pets who may appear, and how to write their names: <e.g. "our dog Max">
- My usual output: 1080x1920 unless a brief asks for 4K (`--scale 2`)
- Anything I never want: <e.g. no music on talking heads, no emojis in titles>

## How we work

- **Skills do the work.** `/setup-check`, `/new-brand`, `/catalog-footage`, `/write-videos`, `/shoot-plan`,
  `/broll-ad`, `/talking-head`, `/overlay-cut`, `/check-render`, `/looks`. Follow the skill for the job.
- **Folders.** footage/<brand>/ (originals untouched, h264/ copies, .index/, catalog.json) · brands/<brand>/ (brief.md,
  scripts/, teleprompter/) · voiceovers/<brand>/ · music/<brand>/ · edits/<brand>/<date>-<id>-<slug>/ ·
  renders/<brand>/<ID>-<slug>.mp4. Keep everything for this work inside this folder.
- **Documents for me are PDFs** (`python3 scripts/doc-pdf.py file.md`), never Markdown files to open.
- **Ask before you spend.** Every ElevenLabs voice and vidIQ track costs credits: show me the scripts PDF first and make
  voices and music only after I approve the scripts.
- **Never post or send anything** (TikTok, Instagram, TRYBE, email) without my yes on the exact file and caption.

## Connectors decide voice and music

At the start of any batch, check which tools this session has, then read the brand's brief.md.

| | Connector on and the brief allows it | Otherwise |
|---|---|---|
| Voice | my ElevenLabs clone, one take per video | write the recording PDF + teleprompter text, ask me to record, wait for my files in voiceovers/<brand>/, then `vo-split.py` |
| Music | one vidIQ instrumental per video, voice-checked, fitted, bed 0.15-0.2 | ask once: drop royalty-free instrumentals in music/<brand>/, or voice-only |

A brief's ban wins over a connector: tell me when you skip it and why. A brief that bans music gets voice-only plus the
product's real sound.

## Briefs

There is no TRYBE connection: I paste the brief, drop a PDF or screenshot in brands/<brand>/brief/, or give a link.
`/new-brand` keeps it word for word in brief.md, reads the live product page, asks me about every conflict, and writes
the rules block the checkers read. Claims come only from brief.md: never from memory, never from the site's marketing
lines the brief doesn't allow.

## Rules learned the hard way (each one cost a re-render)

Words and sound
- Whisper drops words and its times drift. Before any captions: `th-retime.py --write`, then `th-dropscan.py`; after the
  render, `verify-lines.py` hears each line on its own.
- Cut sound only inside measured silence, never at a word's transcript time (a cut there splits the word).
- No voices in a music bed, ever: run `music-voicecheck.py` on every new track.
- Check the music lasts to the end of the video, not just that the file is long enough.
- Check what plays after each kept piece: a bite of someone talking must end at the end of a thought.

Story and shots
- Every hook pays off: a hook that promises information is answered in words right after it.
- Every line's shot shows what the line says. A line about "him" never plays over her.
- A shot never undoes its line (something gone doesn't come back before the cut). Check the end of every shot:
  `shot-ends.mjs`.
- No silent face-to-camera filler under a voiceover, and cut before anyone drops a pose and looks at the camera.
- One scene once per video. A title anchored to a word said earlier fires early: use `after` (B-roll) or `nth`.
- Variety: neighbouring videos never share a font, a title style or a frame (`docs/look-kit.md`). Never the hand-drawn
  circle accent. New styles go in a preview reel (`/looks`) before they're used.

Footage
- iPhone HEVC mis-seeks in Remotion: always edit from `prep-footage.mjs` copies (short-GOP H.264, own frame rate).
- Talking heads recorded with a wireless mic can have the sound 100-150 ms early: check with `lip-offset.py`.
- This computer's disk ignores upper/lower case (Macs and Windows PCs both do): never write an output where it could
  land on an input ("Footage" = "footage").
- Look at a frame every half second of every shot for things the brief bans (other brands' logos, prices, kids, faces).

Compliance
- Fix brief-breaking footage in the edit (trim, crop, blur another brand's logo) rather than only flagging it.
- Never blur or cover the brand's own packaging: what the label says is the brand's business.
- Anything shown next to a price claim must really be at that price on the live page.
- Sale lines carry an end date: note it, and say which videos to stop or re-cut when the sale ends.

## Brands

`/new-brand` adds one short section per brand here, pointing to brands/<brand>/brief.md, with the few rules that matter
most for that brand.

<!-- brands below -->
