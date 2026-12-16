# Workflow spec: how a video gets made, stage by stage

**What this is for.** This is the full workflow of the MVP Video Kit, written down so you (and Claude) know what happens at each step, what each step produces, and what has to be true before the next step can start. It covers the three kinds of video the kit makes (a B-roll voiceover ad, a talking-head cut, and overlays on a cut you edited yourself), the variants you can make from them, the file formats, the checks, and every hard-won rule. You don't need to memorise it: the skills follow it for you. Read it once so you know what Claude is doing and why it sometimes stops to ask you something.

Words used in this guide:
- **Clip**: one video file from your phone.
- **Take**: one continuous recording of you talking (a talking-head clip, or a voice recording).
- **B-roll**: footage of things happening (the product in use, hands, places), with no one talking to the camera.
- **Shot**: the part of a clip that plays in the finished video, from an in-point to an out-point.
- **Catalog**: the plain-language description of every scene in your footage (what it shows, in and out seconds, what to avoid).
- **Plan**: a small file (`plan.json` or `th-plan.json`) that says which shot plays on which line, and which titles, captions and music go where.
- **Build**: a script that checks the plan and turns it into `edit.json`, the exact timeline the renderer plays.
- **Render**: making the final MP4.
- **Connector**: an outside service plugged into Claude (ElevenLabs for voices, vidIQ for music). Optional.

---

## 1. The three kinds of video

All three are vertical (9:16).

**A. B-roll voiceover ad.** A script is voiced and cut line by line to your own footage, with titles, captions, music, an end cue and fine print. The voice is either your own recording, or your ElevenLabs voice clone if you have that connector and the brief allows AI voices. Skill: `/broll-ad`.

**B. Talking-head cut.** You film takes to camera (usually from a teleprompter, with restarts). Claude keeps the last good attempt of every sentence, drops false starts, tightens the pauses, then lays B-roll and product shots over the words, plus titles and captions. Skill: `/talking-head`.

**C. Overlays on your own cut.** You edited the picture and sound yourself. Claude never re-cuts or trims it. It transcribes it, finds your cuts, and adds titles, captions, the end cue and fine print timed to your words and your cuts. Optionally it covers stretches you want covered with B-roll, each insert starting or ending exactly on one of your cuts. Skill: `/overlay-cut`.

### Variants (made from the same material)

- **Hook swaps (A/B test).** Same body, a new opening. Only when the brand allows it: some brands reject the same script submitted twice. See [hooks-and-variations.md](hooks-and-variations.md).
- **Sale and evergreen versions.** From one recording session: the sale version says the offer while it runs; the evergreen version has no sale words spoken or on screen and keeps running after the sale ends.
- **Captions off.** The same edit rendered with `--no-captions`. Titles, end cue and fine print stay.
- **Clean.** The same edit rendered with `--clean`: no captions, titles, accents, stickers, end cue or fine print. The colour grade and the sound stay. For brands that add their own text.
- **Clean / story / bold looks.** Two or three looks of the same cut for you to choose from. Default to clean: given the choice, creators pick the cleaner one almost every time.

---

## 2. Specs

- **Frame:** 9:16, **1080x1920 by default** (most brand briefs ask for it). 4K (2160x3840) only when you want it: render with `--scale 2`.
- **Frame rate:** 30 fps. H.264 video, AAC audio.
- **The 4:5 safe area.** The same file often runs as a Meta or Instagram 4:5 ad, which crops the top and bottom. Everything that matters (faces, the product, titles, captions, the end cue, fine print) stays inside the centred 4:5 box: from **y 0.148 to y 0.852** of the frame height (285 px to 1635 px at 1080x1920). A title's centre sits between y 0.265 and 0.735. The build refuses captions, titles and stickers outside it.
- **Length:** from the brief. Without one, aim for 25-45 s and stay under 60 s.
- **Loudness:** voice about **-19 LUFS**, true peak under **-2 dBTP**. Music levelled to -20 LUFS and played at volume **0.15-0.2** under the voice.
- **File names:** `renders/<brand>/<ID>-<slug>.mp4`, for example `renders/acme/A03-three-questions.mp4`. Versions add a suffix: `-no-captions`, `-clean`, `-hook2`, `-sale`.

---

## 3. Your folders

```
footage/<brand>/originals/       your clips, untouched (any depth)
footage/<brand>/h264/            edit-ready copies (prep-footage.mjs)
footage/<brand>/.index/index.json   scene cuts, steady stretches (made by the indexer)
footage/<brand>/catalog.json     what every scene shows (written by Claude from the frames)
brands/<brand>/brief.md          the brief word for word + product page facts + rules
brands/<brand>/brief/            the raw brief files (PDF, screenshots)
brands/<brand>/scripts/<batch>.json   each batch's scripts (+ its PDF)
brands/<brand>/teleprompter/     teleprompter text per batch and per video
voiceovers/<brand>/              your recordings, or voice-clone takes
music/<brand>/                   music tracks (raw and fitted)
edits/<brand>/<date>-<id>-<slug>/   one folder per video: plan, words, voice, edit.json
renders/<brand>/<ID>-<slug>.mp4  the finished videos
assets/stickers/                 stickers (listed in stickers.json)
assets/ambience/                 optional room-tone beds
```

---

## 4. The stages

Brief → catalog footage → scripts → voice → music → plan → build → render → checks → delivery.

Each stage has an output and a gate. **A failed gate stops the line.** Nothing is "fixed in the render".

### 4.1 Brief (`/new-brand`)

Give Claude the brief any way you have it: paste the text, drop a PDF or screenshot into `brands/<brand>/brief/`, or give a public link. Claude also reads the live product page.

Output: `brands/<brand>/brief.md`, which holds:
- the brief word for word, with the date it was read;
- the live product page facts, with the date;
- every conflict between the brief and the page, with your decision (see below);
- the rules: what to say, what never to say, required points, the call to action, the offer and its end date, length and size, whether AI voices are allowed, whether AI music is allowed, footage notes;
- a short section added to your `CLAUDE.md` so every later session knows the brand's rules.

Rules for reading a brief:
- **The brief decides what may be said.** The label beats the website for numbers.
- **A conflict that changes what the video promises goes to you as a question.** Never resolve one silently. Real examples: a brief promised a money-back guarantee, but the site's policy only replaced the item; a brief called the product by one name, but the product itself is embossed with another; a site said "sugar-free" and "all natural", and the brief banned both phrases.
- Keep every version of a brief with its date. A newer brief can replace an older one's offer.

Gate: `brief.md` exists, and you've answered every conflict.

### 4.2 Catalog footage (`/catalog-footage`)

1. **Prep.** Phone footage is often HEVC, rotated, or 60 fps. Claude makes upright, short-GOP H.264 copies at the footage's own frame rate:
   ```bash
   node scripts/prep-footage.mjs footage/<brand>/originals footage/<brand>/h264
   ```
   The copies go to a separate folder with a different name. Your originals are never touched.
2. **Index.** Frame-accurate scene cuts (including hidden whips and slides inside a reel), sudden light changes, steady and shaky stretches, the true frame count:
   ```bash
   node scripts/broll-index.mjs --dir footage/<brand>/h264 --out footage/<brand>/.index
   ```
   When the brand requires unique footage across videos, Claude also takes picture fingerprints with `scripts/broll-fingerprint.mjs`.
3. **Catalog.** Claude looks at a frame every half second of every clip (never judging from a file name) and writes `footage/<brand>/catalog.json`: for each scene, the in and out seconds, what's visible (product, readable label, hands, faces, pets), actions with exact times ("the lid opens 9.0-9.6 s"), what the scene is good for, and **what to avoid**, with times: another brand's logo, a store card, an address, a licence plate, a child you don't want shown, a drinks can, a talking face, the camera swinging away.

Clip sound is usually not used (behind-the-scenes talk, noise). Real product sounds that matter (a zip, a click, a motor running until it stops) are noted, because they can be used.

Gate: every clip used later has a catalog entry written from its frames.

### 4.3 Scripts (`/write-videos`)

See [script-writing.md](script-writing.md) for the full method. In short: catalog first, one angle per video, every line paired with a shot the catalog really has, a list of missing shots, unique wording, a new ending per video, claims only from `brief.md`.

```bash
python3 scripts/script-check.py brands/<brand>/scripts/<batch>.json --doc
```

The checker refuses banned words, missing required points, lengths out of range and repeated wording. With `--doc` it writes the scripts PDF and the teleprompter text.

Gate: **you approve the scripts PDF before any voice or music is made.** Voices and music cost credits.

### 4.4 Voice

Which path depends on your connectors and the brief (chart in section 5).

**Your own recording** (always available):
1. Claude writes a recording PDF and teleprompter text. See [recording-guide.md](recording-guide.md).
2. You record and drop the files in `voiceovers/<brand>/`.
3. Claude cuts each recording into one voiceover per video: it finds the slates ("Video three"), keeps the last good attempt of each line, and shortens pauses, always cutting in measured silence:
   ```bash
   python3 scripts/vo-split.py brands/<brand>/scripts/<batch>.json voiceovers/<brand>/<recording> [more recordings]
   ```
   For a shoot sheet read into one recording, a cuts file lists each line's source seconds and `scripts/vo-join.py` joins one mix per video.

**Your voice clone** (ElevenLabs connector on, and the brief allows AI voices): one take per script. Each generation costs credits, so no re-rolls without a reason. Duets: every line is its own take, written as a complete sentence, never cut out of one long take.

Then, for both:
```bash
node scripts/edit-setup.mjs voice <brand> <folder> voiceovers/<brand>/<ID>-voice.mp3 [--words <words.json>]
                                                            # edit folder, word times, voice levelled to -19 LUFS
python3 scripts/th-retime.py edits/<brand>/<folder> --write  # fix word times from the sound
python3 scripts/th-dropscan.py edits/<brand>/<folder>        # find dropped words
```

`words.json` holds every word with its start and end time: `{audio_duration_secs, words: [{text, start, end, speaker?}]}`. **Captions follow what was said, not the script.**

Gate: every word has a time from the sound, no gap is guessed, and the voice is levelled.

### 4.5 Music

Which path depends on your connectors and the brief (chart in section 5). When there is music:
- **One instrumental per video**, styles rotated so neighbouring videos differ.
- **No voices in it, ever**: no lyrics, talking, humming or vocal chops. Prompts put the melody on named instruments ("melody on glockenspiel and piano"). Then every track is checked:
  ```bash
  python3 scripts/music-voicecheck.py music/<brand>/<track>.mp3
  ```
  Varied words heard in the track mean voices: reject it. Only "music" or one filler word repeated in every window means none.
- **Fit it** to the voice length plus about 1.25 s, so it ends on its own ending, not a fade mid-phrase:
  ```bash
  python3 scripts/music-fit.py music/<brand>/raw.mp3 <seconds> music/<brand>/music-a01.mp3
  ```
  `music-shorten.py` cuts whole bars out of the middle where the drums and harmony match; `music-lengthen.py` repeats a matching stretch. Check the music really lasts to the last word, not only that the file is long enough: some tracks fade out early.
- Level it to -20 LUFS and play it as a bed at 0.15-0.2.
- When a demo's real sound plays (a motor, a crush), the music drops out for it, then comes back.
- Real sound effects only, and only while their source is on screen.

Gate: the track passed the voice check, fits the length, and the brief allows it.

### 4.6 Plan

Claude writes one plan per video in its edit folder: `plan.json` for a B-roll voiceover ad, `th-plan.json` for a talking head or an overlay cut. Fields are in section 6. The look (fonts, titles, captions, end cue) comes from the look kit: see [look-kit.md](look-kit.md) and [intent-editing.md](intent-editing.md).

### 4.7 Build

```bash
node scripts/broll-build.mjs <folder> --edits edits/<brand> --index footage/<brand>/.index/index.json   # B-roll ad
node scripts/th-build.mjs <folder> --edits edits/<brand>                                                # talking head / overlay cut
```

The build checks the plan and writes `edit.json`. It **refuses** to build when:
- a shot starts less than 0.4 s before a scene cut or less than 1.5 frames after one;
- a shot runs into the next scene of its clip, is shorter than 0.9 s, or sits on a shaky stretch (unless marked `steadyOk`);
- two pieces of one take sit side by side as a jump cut;
- a scene plays twice in one video;
- a clip is horizontal;
- a caption, title or sticker reaches outside the 4:5 area;
- a banned word is said, captioned or written anywhere on screen;
- the product shows or is named before `productFreeUntil`;
- `unique` is on and a shot repeats footage from another of the brand's videos.

It **warns** about light changes just after an in-point, short shots, too many titles and unknown look-kit names. **Treat every warning as a question to answer, not noise.**

Then Claude lists where every title, accent and cue lands in seconds, next to the words being said at that moment, to catch titles that fire on the wrong word.

### 4.8 Stills, then render

Before spending a full render, a stills sheet: a frame 0.7 s into every title, accent and end cue, plus a spread of shots and the last 0.3 s.

```bash
node scripts/th-render.mjs <folder> --edits edits/<brand> --stills 1.2,4.8,9.5 --sheet edits/<brand>/<folder>/stills.jpg
```

Look at each frame: faces covered, titles touching captions, title text repeating the caption, anything clipped at an edge, logos visible, a bar or lower third still up during the call to action.

Then the render, with the flash scan built in:

```bash
node scripts/th-render.mjs <folder> --edits edits/<brand> --scale 1 --out renders/<brand>/<ID>-<slug>.mp4 --flashscan
node scripts/th-render.mjs <folder> --edits edits/<brand> --scale 1 --out renders/<brand>/<ID>-<slug>-no-captions.mp4 --no-captions
node scripts/th-render.mjs <folder> --edits edits/<brand> --scale 1 --out renders/<brand>/<ID>-<slug>-clean.mp4 --clean
```

The renderer links only the files the edit uses. Never run a bare Remotion render that copies the whole project folder: on a big project that can fill the disk with temporary copies.

### 4.9 Checks (`/check-render`)

See the QA list in section 9. Claude reports what each check found, not what it intended.

### 4.10 Delivery

- The video(s) in `renders/<brand>/`, plus the captions-off copy and the raw footage when the brief asks for them.
- For each video: its length, its look, and anything still open (an offer not yet checked on the live page, a claim kept as the brand wrote it, a shot standing in for one that wasn't filmed).
- **A fixed video goes up as a revision of its own submission, never as a new upload.**
- **Claude never submits, posts or messages a brand without your yes.**

Every correction you or the brand make becomes a written rule (in `brief.md` for one brand, or "My own rules" in `CLAUDE.md` for everything), with the reason, so it's checked next time.

---

## 5. Connector decision chart

At the start of `/write-videos`, `/broll-ad` and `/talking-head`, Claude checks which connectors are available in your session. **A brief's ban always wins over a connector being on.** Claude tells you when that happens.

| ElevenLabs connector | Brief allows AI voice | Voice path |
|---|---|---|
| On | Yes | Your own ElevenLabs voice clone, one take per script |
| On | No (or bans AI content) | You record it yourself (recording PDF + teleprompter text) |
| Off | Either | You record it yourself |

| vidIQ connector | Brief on music | Music path |
|---|---|---|
| On | Allows AI music | One vidIQ instrumental per video, voice-checked, fitted, levelled, bed 0.15-0.2 |
| On | Bans AI content | Claude asks once: royalty-free instrumentals you drop in `music/<brand>/`, or voice only |
| Off | Allows music | Claude asks once: royalty-free instrumentals you drop in `music/<brand>/`, or voice only |
| Any | Bans music, or the brand adds its own | Voice only, plus real product sound where it fits |

Also:
- If a request needs something the brief bans (an AI voice, AI music, AI footage), Claude tells you before doing it.
- When the music filter withholds a track (credits refunded), Claude offers one reworded prompt and waits for your yes before retrying.
- Voice clones and generated faces: turn on the platform's AI-generated content label when you post.

---

## 6. Plan fields

### 6.1 `plan.json` (B-roll voiceover ad, built by `broll-build.mjs`)

```json
{
  "brand": "acme",
  "width": 1080, "height": 1920, "fps": 30,
  "voice": "voice-19lufs.mp3",
  "captions": true,
  "tail": 0.8,
  "product": {"name": "acme", "words": ["Acme"]},
  "productFreeUntil": 0,
  "bannedWords": ["guaranteed", "/\\bcure[sd]?\\b/"],
  "mustSay": [{"name": "sets up in a minute", "any": ["minute", "seconds"]}],
  "unique": false,
  "captionReplace": {"Acmee": "Acme"},
  "captionKeep": ["Acme Pro Max"],
  "captionMax": 46,
  "captionY": 0.79,
  "captionYAt": [{"at": 12.0, "until": 15.5, "y": 0.6}],
  "beds": [{"file": "music/acme/music-a01.mp3", "volume": 0.18, "fadeIn": 0.3, "fadeOut": 1.4}],
  "lines": [
    {"text": "The line as spoken.",
     "shots": [{"clip": "<catalog id>", "in": 1.2, "share": 1}]}
  ],
  "look": { "...": "see look-kit.md" }
}
```

| Field | What it does |
|---|---|
| `brand` | The brand's folder name. |
| `width`, `height`, `fps` | Defaults 1080, 1920, 30. |
| `voice` | The levelled voice file in the edit folder. |
| `captions` | `true` or `false`. |
| `tail` | Seconds the last shot holds after the voice ends. |
| `product` | `{name, words}`: the words that name the product. Only needed with `productFreeUntil`. |
| `productFreeUntil` | Seconds; default 0. Only when a brief says "no product before X s". Nothing that shows or names the product may start earlier (uses `product.words` and the catalog's `product` flags). |
| `bannedWords` | Words, phrases or `/regex/` from `brief.md`. Refused in the voice, captions and every on-screen text. |
| `mustSay` | `[{name, any: [...]}]`. Each must be said. Writing one in a feature chip only gives a warning: tell the creator a brand may not count a point that's written but not said. |
| `unique` | `true`: no footage may repeat across this brand's edits (`edits/<brand>/status.json` lists folders that don't count). Default `false`. One scene once per video always applies. |
| `reuseOk` | Clip id prefixes allowed to repeat across videos even with `unique` (screen recordings of an app, when the brand allows). |
| `captionReplace` | `{"said": "shown"}`, single words, for spellings ("fourteen" → "14"). A key can't end in punctuation. Multi-word displays ("one hundred percent" → "100%") are merged into one word in `words.json` first. |
| `captionKeep` | Phrases never split across two captions (the product name). |
| `captionMax` | Longest sentence caption in characters before it splits (default 46; 24 for one-line boxes). |
| `captionY` | Caption centre (fraction of the height). Default 0.7 for word styles, 0.79 for sentence styles. |
| `captionYAt` | `[{at, until, y}]`: captions starting in that stretch sit at `y` instead. |
| `beds` | `[{file, at | word, after, until | untilWord, volume, fadeIn, fadeOut}]`: music and sound beds. A bed loops its file unless it has an `until`. |
| `ambience` | Optional loop beds from `assets/ambience/` (`[{bed, at | word}]`), with `ambienceVolume`. |
| `stickers` | `[{sticker, word | at, after, dur, x, y, width, rotate}]` from `assets/stickers/stickers.json`. At most one per video. `width` is in pixels at 1080 wide. |
| `lines` | One entry per script line: its `text` and its `shots`. |
| `look` | Fonts, grade, captions, titles, accents, end cue, fine print: [look-kit.md](look-kit.md). |

**How shots get their time.** Each line runs from its first spoken word to the next line's first word (cut 2 frames early). Its shots split that time by `share`. A clip that's too short is slowed (no lower than 0.8x), then time moves to the line's other shots.

Shot fields:

| Field | What it does |
|---|---|
| `clip` | The catalog id. |
| `in` | Seconds into the clip. Leave it out to centre the best stretch. `"cont"`: carry on exactly where the previous shot of the same clip ended (one continuous take across two lines; only as a line's first shot). |
| `share` | This shot's share of the line's time (default 1). |
| `speed` | Above 1 to speed up (demos, screen recordings). Never slow below 0.8x except with `minRate`. |
| `minRate` | Lets a shot slow a little more (no lower than 0.55; 0.5 for footage filmed at 50 fps or more, which keeps real frames). |
| `until` | The shot must end before this source time (a camera move to stay clear of). |
| `zoom` | `"in"`, `"out"` or `[start, end]` (e.g. `[1, 1.3]`). |
| `focus` | `[x%, y%]`: the part kept in frame when the clip is cropped or zoomed. |
| `fit` | `"blur"`: the whole picture over a blurred copy of itself. |
| `rotate` | `90` or `-90` for a clip filmed sideways. |
| `mask` | Boxes over things to hide, in % of the source frame, with `from`/`to` in source seconds, `tone: "dark"`, `track` for a moving box, or `label` (+ `rotate`, `color`, `ink`) for a label-maker strip instead of a blur. |
| `steadyOk` | `true` when the camera is still and only hands move: lets a shot use a stretch the indexer flagged as shaky. |
| `enter` | Shot entrance: `zoom`, `whip`, `whipup`, `spin`. |
| `grade` | A colour grade on this shot only. |
| `phone` | `{clip, in, focus}`: a screen recording in a phone frame over this shot. With `frame`, `frameColor`, `frameLabel`, `device`. |
| `split` | `{clip, in, focus, slide}`: this shot on top, another clip in the bottom half (`slide: false`: no slide-in). |
| `snapshot` | `{label, rotate}`: the shot as a framed instant photo. |

### 6.2 `th-plan.json` (talking head and overlay cut, built by `th-build.mjs`)

The take (or your own cut) plays underneath. The plan says what goes over it.

| Field | What it does |
|---|---|
| `brand`, `productFreeUntil`, `bannedWords`, `mustSay`, `unique` | As in `plan.json`. |
| `punch` | `[1, 1.1]`: zoom levels alternated at every face-to-face cut, so a cut reads as a deliberate punch-in. `[1, 1]` for none. |
| `focus` | `[x%, y%]`: the part of the take kept in frame when punched in. |
| `captions`, `captionY`, `captionYAt`, `captionReplace`, `captionKeep` | As in `plan.json`. |
| `beds` | Music and sound beds, as in `plan.json`. |
| `stickers` | As in `plan.json` (also `file` for your own drawn PNG). |
| `takeMask` | Blur boxes on the take itself (take seconds), e.g. a licence plate behind you. |
| `inserts` | What covers the take, by word (below). |
| `look` | As in `plan.json`. |
| `tail` | Seconds held after the last word. |

Insert fields:

| Field | What it does |
|---|---|
| `type` | `cutaway` (B-roll full screen), `full` (a product close-up or screen recording full screen), `phone` (a screen recording in a phone frame over the take, which keeps playing). |
| `clip`, `in` | Which clip, from where. |
| `word`, `nth`, `lead` | Start on the nth time this word is said, `lead` seconds early. Or `at` (seconds). |
| `dur` or `to`, `toNth` | How long, or until which word. |
| `mask`, `focus`, `grade` | As for shots. |
| `frame`, `frameColor`, `frameLabel`, `device`, `pair` | Phone frames (see [look-kit.md](look-kit.md)). |
| `product` | `true` if it shows the product (for `productFreeUntil`). |

**Every insert starts or ends on a cut in the take.** Then a jump cut hides under the B-roll, or becomes the cut into or out of it.

---

## 7. Talking heads: the cut

1. **Lip sync first.** If you recorded with a wireless mic or a separate recorder, the sound can be early or late by 100-150 ms, which reads as bad dubbing. Claude measures it on the original take before cutting (Mac only for now):
   ```bash
   scripts/.bin/lip-landmarks footage/<brand>/h264/take.mp4 > lips.txt
   python3 scripts/lip-offset.py lips.txt footage/<brand>/h264/take.mp4
   ```
   A real offset stays the same at several thresholds. If there is one, the picture is shifted to match, and the render is measured again.
2. **Cut.** An automatic first pass keeps the last good attempt of every sentence:
   ```bash
   node scripts/th-cut.mjs <folder> --edits edits/<brand>
   ```
   Or a hand cut from the speech map, with every edge in a measured gap:
   ```bash
   python3 scripts/th-handcut.py edits/<brand>/<folder> footage/<brand>/h264/take.mp4 2.10-9.85 11.40-18.02
   ```
3. **Tighten:**
   ```bash
   python3 scripts/th-tighten.py edits/<brand>/<folder>
   ```
   Every piece starts on your first sound (from the sound level, not the transcript, which starts words early); pauses of 0.3 s or more are cut when that saves 0.25 s or more; about 0.12 s of air is kept at each cut. The loose cut is kept as the input, so tightening can be redone.
4. **Re-time the words** on the tightened sound (`th-retime.py`), and scan for dropped words (`th-dropscan.py`).
5. **Check the finished sound:** `node scripts/th-verify.mjs <folder> --edits edits/<brand>` lists script words not heard (clipped) and words heard twice (a restart left in).

What members asked for, both ways: no half second of silent face before you start talking, no lulls; but no chopping either. Cut only to swap in a better take or to shorten a dead pause. The few face-to-face cuts left are at sentence breaks, with the punch-in.

## 8. Overlays on your own cut

- Your picture and sound are final. One piece: the whole file. Never re-cut, trim or reorder it.
- Claude finds your cuts first (the flash scan run over your cut with an empty edit lists them), then places every title and insert to start or end exactly on one of them, or at least 1 s away.
- Words: transcribe, then `th-retime.py --write` and `th-dropscan.py` before anything is placed on a word.
- A long black, silent tail at the end of an export is cut at the last picture frame, and Claude tells you.
- If your cut keeps a false start or a long silence, Claude leaves it and asks you.
- If a must-say point isn't in your cut, it can be written in a feature chip. Claude tells you the brand may not count it.

---

## 9. QA list

Before the render:
1. The build passes, and every warning is answered.
2. Every overlay's time is listed next to the words being said while it's up. Each anchor fired on the right word.
3. Stills sheet at every title, accent and cue: faces, labels, overlaps, the 4:5 lines, addresses, plates, logos.
4. Shot-ends sheet: the last frames of every shot (things re-entering, poses dropping, the camera swinging away):
   ```bash
   node scripts/shot-ends.mjs edits/<brand>/<folder>/ends.jpg edits/<brand>/<folder>/edit.json renders/<brand>/<file>.mp4
   ```
5. People check: a frame every half second of every shot used, for faces that must not be there.

After the render:
6. Flash scan at every cut, for frames from the wrong scene (`--flashscan` on the render, or `node scripts/broll-flashscan.mjs <video> <edit.json>`). Look at every flag: a slam title landing can be a false alarm.
7. 4:5 crop sheet at every title, accent and end cue:
   ```bash
   node scripts/crop45-sheet.mjs renders/<brand>/<file>.mp4 edits/<brand>/<folder>/edit.json edits/<brand>/<folder>/crop45.jpg
   ```
8. Loudness (about -19 LUFS, true peak under -2 dBTP) and length, measured on the render, not estimated from the script.
9. **Hear each line on its own** against the script:
   ```bash
   python3 scripts/verify-lines.py renders/<brand>/<file>.mp4 edits/<brand>/<folder>
   ```
   Words missing, words doubled, new lines really there, nothing cut mid-word, nothing said in a shot before or after a bite that shouldn't be there.
10. Offer, names and claims re-read on screen and in the captions against `brief.md`.
11. The sound-off read: the titles in order, read as a story. Then one watch as a viewer: does every hook pay off?

---

## 10. Rules learned the hard way

Each of these cost a rejected render. They apply to every brand.

**Words and sound**
- **The transcriber drops words and drifts.** Chunked whisper skips short words and whole phrases ("gave up on compression" lost "on"), and its word times run up to 1.3 s early. Before placing anything on a word, run `th-retime.py --write` and `th-dropscan.py`, listen to each gap, and add the missing words. Captions must be complete and on time.
- **Cut audio in measured silence, never at a transcript word time.** A pad inserted at a word's "end" once split "Christmas" in two ("Christ- … -mas"); hand-cut edges from word times clipped "baggy" to "bag" and left the tail of a cut-out word at the start of the next piece. Find the quiet run in the sound (10 ms levels under about -55 dBFS, 40 ms or longer) and cut in its middle. Check both sides of every join on its own.
- **Hear each line of the final render on its own.** A whole-video transcript skips words. Transcribe each line's stretch alone and compare word for word; list what is said in the same shot just before and after each bite. Set bite ends from the sound level. Also check the length cap on the real render.
- **No voices in music beds.** No lyrics, talking, humming or vocal chops, even in tracks generated as "instrumental". Voice-check every track.
- **Time an action to a word from the sound level**, not the transcript: when the knife has to come down on "Chop", measure where "Chop" really starts.

**Story and shots**
- **Every hook pays off.** A hook that promises information ("Nobody tells you this about…") must be answered in words right after it. A hook that points at a thing ("you're overlooking this") can be paid off by cutting to the product on "this". Read every hook + body mix as one script.
- **Every shot shows its line.** A named flavour needs that bottle on screen; a list of examples needs a shot per example; a line about one person shows that person doing it. No near misses.
- **A shot never undoes its line.** Under "GONE." the stolen bag must not roll back into frame. Use only the clean stretch, or slow it (half speed from 60 fps footage).
- **Check the end of every shot**, not only the middle (`shot-ends.mjs`). That's where things re-enter, poses drop and cameras swing.
- **No dropped poses.** When someone holds a look at the camera and then lets it go (looks down, lowers the hands, walks to the camera), cut before the drop. Prefer footage of people doing the thing, and end the video while they're still in character.
- **No silent face-to-camera filler under a voiceover.** A voiceover line gets the product, an action or a place, not someone staring at the lens. If the footage has nothing, ask for a short shot list.
- **A voiceover never plays over someone visibly saying other words.** Use a silent look, or crop to the hands and the product.
- **One scene once per video**, and no callback to the opening shot.
- **No jump cuts.** Two stretches of one take sit side by side only if the second simply continues the first (`"cont"`).
- **Demos play uncut.** A seal, a shrink, a setup can be sped up to fit, never cut. Timed claims ("ten seconds") play at exactly 1x.
- **Own footage first.** Use your own clips before the brand's website stills, banners or brief photos, even when those are allowed. If your footage can't cover a line, change the line or film the shot.

**Footage**
- **HEVC and long-GOP footage flash wrong frames.** The renderer mis-seeks it: a frame from another shot appears mid-shot. Always edit from short-GOP H.264 copies (`prep-footage.mjs`) at the footage's own frame rate (never forced to 30 fps for talking faces or footage that will be slowed).
- **Check lip sync on talking heads recorded with a wireless mic.** The original can be 100-150 ms off in either direction. Matching the render to the original isn't enough; measure the original (`lip-landmarks` + `lip-offset.py`).
- **Phone clips can jump once about 1.5 s into a recording.** Start shots after it.
- **Never write output to a path that could equal an input.** Mac and Windows disks usually ignore capital letters: `Acme/clip.mp4` and `acme/clip.mp4` are the same file. A conversion with the output "next to" the original once overwrote someone's only copy. Converted copies go to a folder with a clearly different name (`h264/`), and nothing is ever written with an overwrite flag onto a possible original.

**Compliance**
- **Fix compliance in the edit; don't just flag it.** Another brand's logo, a store card, a drinks can, an address: trim around it, zoom or reframe it out, cover it with a label-maker strip, or swap the shot. Keep any required action (an uncut demo) intact by pushing in with `zoom` and `focus`. Do this before the first render.
- **Never blur the brand's own packaging**, even when its label says something you couldn't say. Claim rules cover what you say and write; the brand handles its own label. Still hide personal info (addresses, plates) and other brands.
- **Claims only from the brief and the live product page.** Use the brief's wording. When the site says more than the brief allows, the brief wins.
- **Price claims match what's shown.** Anything shown or named next to "under $50" must really be under $50 on the live page, in every colour. Check before voicing and again before rendering.
- **Offers expire.** Check the live offer before posting. When a sale ends, its version stops; the evergreen version keeps running.

**Look**
- **Never the hand-drawn `circle` accent.** Point at details with a callout, arrow, spotlight, punch zoom or title.
- **New looks get a preview reel first.** A new title style, frame or effect goes into a labelled preview reel and waits for your OK before it's used in a real video.
- **Titles anchored to a word that was said earlier fire early.** "Three" in the hook sets off a later "three" title. Use `after` (B-roll ads) or `nth` (talking heads), then check where every overlay lands.
- **Rotate looks.** Neighbouring videos never share a font, title style or frame. Brands run duplicate checkers.

---

## 11. Who decides what

Claude decides alone: shot picks and timing, the look mix within the kit, levels, file names, and fixing anything the checks find.

Claude asks you about:
- conflicts between the brief and the product page;
- anything a brief bans (an AI voice, AI music);
- true-story facts about you and your family;
- spending credits beyond the plan (a re-roll, a retry after the music filter);
- which version to submit.

Claude never submits, posts or messages a brand without your yes.
