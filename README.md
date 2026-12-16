# MVP Video Kit

**Edit your UGC brand videos with Claude Code, on your own Mac or Windows PC.** From [MVP Affiliate](https://mvpaffiliate.io) · free
TRYBE app at [trybemvp.com](https://trybemvp.com).

You drop your clips in a folder and paste a brand's brief. Claude writes the scripts from the footage you really have,
voices them (your own recording, or your ElevenLabs voice if you've connected it), cuts the video, and adds captions,
titles and music. It renders the video and checks it before you post. You approve every script before anything is
made, and nothing is ever posted for you.

## What it makes

| | You give it | You get |
|---|---|---|
| **B-roll ads** | your clips + a voiceover (recorded or AI) | clips cut to the words, captions, titles, music, end cue |
| **Talking heads** | your takes to camera (teleprompter or free talk) | best attempt of each line, pauses tightened, B-roll over the cuts, captions, titles |
| **Your own cut, finished** | a video you edited yourself | the same video, untouched, with captions, titles, B-roll on your cuts and an end cue |
| **Batches** | "make me 10 unique videos from this footage" | 10 scripts, each with its own angle, hook, ending and look, checked against the brief |

Every video is checked before it's called done:
- each line is heard on its own against the script;
- the captions cover every word;
- there are no stray frames;
- titles and captions sit inside the 4:5 area that Instagram and Facebook ads crop to;
- the end of every shot is clean;
- nothing the brief bans is said or shown.

## Get started

1. **Download**: on [github.com/gominplanet/mvp-video-kit](https://github.com/gominplanet/mvp-video-kit), click
   the green **Code** button, then **Download ZIP**. No GitHub account needed.
2. **Install** (once, about 15 minutes): follow [docs/setup-guide.pdf](docs/setup-guide.pdf).
3. **First video** (about 30 minutes): follow [docs/quick-start.pdf](docs/quick-start.pdf).

You need a Mac (Apple silicon or Intel, macOS 13 or newer) or a Windows 10/11 PC (64-bit Intel or AMD), Claude Code
with a Claude Pro or Max plan, and about 5 GB free. On Windows, three Mac extras aren't available yet: see
[docs/windows.md](docs/windows.md).

## The commands you'll use in Claude Code

| Type | What it does |
|---|---|
| `/setup-check` | checks the install and which connectors you have |
| `/new-brand` | turns a brief (pasted, PDF, screenshot or link) into the brand's rules |
| `/catalog-footage` | looks at every clip and writes down what's in it, second by second |
| `/write-videos` | writes a batch of unique videos from your footage, for your approval |
| `/shoot-plan` | shoot cards for the shots your footage is missing |
| `/broll-ad` | edits one voiceover ad |
| `/talking-head` | cuts your takes to camera |
| `/overlay-cut` | finishes a video you edited yourself |
| `/check-render` | runs every check on a finished video |
| `/update-kit` | gets the newest version of the kit, and leaves your work alone |
| `/looks` | a preview reel of every font, title, caption and colour style |

Or just say what you want: "make 5 videos for acme from the new footage", "finish my cut in Downloads", "the hook title
covers my face in A03, move it".

## Optional connectors

Add them in the Claude app (Settings, then Connectors). The kit works without them.
- **ElevenLabs:** voiceovers in your own voice clone, when a brief allows AI voices. Without it, the kit writes you a
  recording sheet and cuts your own recording.
- **vidIQ:** a fresh instrumental music track for every video. Without it, drop royalty-free tracks in `music/<brand>/`,
  or go voice-only.

A brief that bans AI voices or music always wins over a connector.

## What's inside

- `CLAUDE.md`: about you, your own rules and your brands (fill in "About me" first). It loads the kit's rules from
  `docs/kit-rules.md`.
- `.claude/skills/`: the commands above.
- `scripts/`: the tools (cutting, transcribing, building, rendering, checking).
- `src/`: the Remotion video template and the look kit.
- `docs/`: guides (the full workflow spec, look kit, scripts, hooks, recording, intent editing).
- `templates/`, `brands/_template/`: starting files.

Your footage, edits, renders, music and briefs stay on your computer: `.gitignore` keeps them out of any repo.

## Updates

Downloaded kits don't update by themselves. When there's a new version, `/setup-check` says so; tell Claude "update the kit".
It replaces only the kit's own files. Your footage, brands, voiceovers, music, edits, videos and `CLAUDE.md` stay as they
are, changes you made to the kit are kept or merged, the old files are backed up, and you can undo it. What's new is in
[CHANGELOG.md](CHANGELOG.md).

**Have version 1.0?** (There's no `/update-kit` command.) Open your kit in Claude Code and paste this once:

> Download https://raw.githubusercontent.com/gominplanet/mvp-video-kit/main/scripts/update-kit.mjs into this kit's scripts
> folder, then run node scripts/update-kit.mjs, show me what it says, and update the kit.

## Licence

Free to download, use and share, including for paid creator work. Don't sell it or pass it off as your own. See [LICENSE.md](LICENSE.md), and
[docs/costs-and-licences.md](docs/costs-and-licences.md) for Remotion's licence and what each service costs.
