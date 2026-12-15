# MVP Video Kit · setup guide

About 15 minutes, once. You'll need your Mac's password once, and a good internet connection: the kit downloads about
2 GB.

## What you need

- A Mac with macOS 13 (Ventura) or newer. Apple silicon (M1 or later) is fastest; Intel Macs work but render slower.
- About 5 GB free, plus room for your footage.
- A Claude **Pro** or **Max** plan. Long batches go faster on Max (see costs-and-licences).
- Google Chrome (only for the PDFs the kit makes).

## 1. Install Claude Code

Download the **Claude** desktop app from claude.ai/download and sign in. Open the **Code** tab. That's where you'll work
with the kit.

(Already use Claude Code in Terminal? That works too.)

## 2. Put the kit in a folder

1. Go to **github.com/gominplanet/mvp-video-kit**, click the green **Code** button, then **Download ZIP**. You don't
   need a GitHub account.
2. Double-click the zip in your Downloads. You get a folder called `mvp-video-kit-main`.
3. Move that folder to a simple place, for example your home folder or Documents. Don't keep it in iCloud Drive or
   Dropbox: syncing big video files slows everything down. You can rename it `mvp-video-kit` if you like.

(Know git? You can clone the repository instead, and pull updates later.)

## 3. Run the installer

The first time, run it in **Terminal**: Homebrew asks for your Mac password, and only Terminal can ask you for it.
Open Terminal (Applications, then Utilities), then type `cd ` (with a space) and drag the kit folder onto
the window, press Return, and run:

```bash
./setup.sh
```

When you type your password, nothing shows on screen: that's normal. Type it and press Return.

Later runs (after an update) can go through Claude: in the Code tab, ask "Run ./setup.sh". If Homebrew is missing,
the installer stops and tells you to use Terminal instead.

The installer:
1. installs Apple's command line tools (a window may pop up: click Install, wait, then run `./setup.sh` again);
2. installs Homebrew (it asks for your Mac password; that's normal) and adds it to your Terminal settings, so new
   windows and Claude can find it;
3. installs Node.js, Python and whisper.cpp (speech to text, runs on your Mac, nothing is uploaded);
4. downloads the speech model (1.5 GB, once);
5. installs the video engine (Remotion);
6. builds three small Mac tools (lip-sync check, noise cleanup, cutting a person out of the background);
7. runs a test render.

Running it again is safe: it skips what's already done.

## 4. Check it

In the Code tab, type `/setup-check`. Everything should say **ok**, and you'll find a 3-second test video in
`renders/_test/setup-test.mp4`. The only thing still to fix is "CLAUDE.md filled in". That's next.

## 5. Tell Claude about you

Open `CLAUDE.md` and fill in **About me**, or just tell Claude:

> Fill in the About me part of CLAUDE.md: I'm Sam, I film alone, my dog is called Max, no ElevenLabs clone yet.

## 6. Optional connectors

In the Claude app, open Settings, then Connectors:
- **ElevenLabs**: lets Claude voice scripts in your own voice clone (you make the clone on elevenlabs.io).
- **vidIQ**: lets Claude make a new instrumental music track for each video.

Both use your own accounts and credits. You don't need either: without ElevenLabs, you record your own voiceovers;
without vidIQ, you add your own royalty-free music or go voice-only. Run `/setup-check` again to see what Claude sees.

## If something goes wrong

Type `/setup-check` and say "help me fix it". The most common fixes:

| Problem | Fix |
|---|---|
| "xcode-select: note: install requested" | finish the pop-up install, run `./setup.sh` again |
| `brew: command not found` or `node: command not found` | close Terminal (and restart the Claude app), then run `./setup.sh` again |
| "Homebrew isn't installed yet… needs your Mac password" | you ran it through Claude: run it in Terminal as in step 3 |
| the model download stopped | run `./setup.sh` again (it starts over) |
| the test render fails with "Chrome" or a timeout | check your internet (fonts download on the first render) and run it again |
| "Operation not permitted" | the folder is in a protected place: move it to your home folder |

You're ready: go to **quick-start**.
