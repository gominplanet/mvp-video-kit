# MVP Video Kit · quick start

Your first video, from your own clips, in about 30 minutes. Work in the Claude app's Code tab, inside the kit's folder.
You talk to Claude in plain words. The commands starting with / are shortcuts.

## 1. Start a brand

Type `/new-brand`, then paste the brand's brief (or drop the PDF or screenshots in `brands/<brand>/brief/`, or paste a
link). Claude:
- keeps the brief word for word;
- reads the product page;
- asks you about anything the brief and the page disagree on;
- writes the rules every script and edit is checked against.

> /new-brand: the brand is Acme, here's the brief: …

## 2. Add your footage

Make a folder `footage/acme/originals/` (use your brand's short name) and copy your clips into it, straight from your
phone: HEVC, 4K, 60 fps and vertical are all fine. Your originals are never changed. Then:

> /catalog-footage acme

Claude makes edit-ready copies and finds every cut and shaky stretch. It looks at every clip and writes down what
happens second by second, and what to avoid (another brand's logo, a card, a face you don't want). It tells you what
the footage covers well and what's missing.

## 3. Write the videos

> /write-videos: 3 videos for acme, my voice, one of them a gift angle

Claude writes three scripts, each with its own angle, hook and ending. Every line is matched to a shot you really
have. It checks them against the brief and sends you a PDF. **Read it and say yes, or say what to change.** Nothing
is voiced or made until you approve.

Lines marked **TO FILM** need a shot you don't have yet: ask for `/shoot-plan` to get shoot cards.

## 4. The voice

- **With ElevenLabs connected** (and the brief allows AI voices): Claude makes each voiceover in your clone.
- **Otherwise you record.** The PDF's first page and the teleprompter text in `brands/acme/teleprompter/` tell you how:
  say "Video one", pause, read the script. If you stumble, pause and say the whole line again: the last good attempt
  is kept. Voice Memos on your phone is fine. Drop the files in `voiceovers/acme/` and tell Claude "my recordings are
  in".

## 5. Music

- **With vidIQ connected:** one instrumental per video, checked for voices, fitted to the video.
- **Otherwise:** Claude asks once. Drop royalty-free instrumentals in `music/acme/`, or go voice-only. Some briefs ban
  music: then it's voice-only.

## 6. The edit

Claude builds each video:
- shots on the words;
- captions;
- a hook title and one or two more;
- a look (font, colours, caption style) that's different for each video;
- the end cue (LINK BELOW).

Then it renders and runs every check:
- each line heard against the script;
- the captions;
- stray frames;
- the 4:5 area;
- the end of every shot.

Your videos land in `renders/acme/`.

## 7. Review and fix

Watch each one. Tell Claude what you want changed, in your own words:

> In A02 the title covers the bottle, move it up. And make the music quieter.

Claude fixes it and renders it again. It keeps the earlier version if you ask.

## Other things to try

- **Talking heads:** film yourself reading the teleprompter text, drop the clips in `footage/acme/originals/`, then
  `/talking-head`.
- **Your own edit:** "finish my cut in Downloads, captions and titles only": `/overlay-cut` keeps your picture and sound
  exactly as they are.
- **See every style:** `/looks` renders a labelled preview reel over your own clips.
- **More of the same brand:** "10 more for acme, new angles". Claude reads your earlier batches, so the hooks, wording
  and endings don't repeat.

## Good habits

- One brand, one short folder name (`acme`, not `Acme Co. Holiday`).
- Keep each brief's PDF or screenshots in `brands/<brand>/brief/`; paste updates as they come.
- Tell Claude when a sale ends: it will list which videos mention it.
- Every time you correct something ("never put text over my face"), ask Claude to add it to "My own rules" in
  CLAUDE.md. That's how the kit learns your taste, and kit updates never touch that file.
