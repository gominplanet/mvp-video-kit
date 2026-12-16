# MVP Video Kit · setup guide

About 15 minutes, once, on a Mac or a Windows PC. You'll need your computer's password once, and a good internet
connection: the kit downloads about 2 GB.

## What you need

- **A Mac** with macOS 13 (Ventura) or newer. Apple silicon (M1 or later) is fastest; Intel Macs work but render slower.
- **Or a Windows PC**: Windows 10 or 11, 64-bit, Intel or AMD. Windows on ARM (Snapdragon laptops) isn't supported yet.
  16 GB of memory is comfortable; renders are slower than on an Apple silicon Mac.
- About 5 GB free, plus room for your footage.
- A Claude **Pro** or **Max** plan. Long batches go faster on Max (see costs-and-licences).
- Google Chrome for the PDFs the kit makes (on Windows, Microsoft Edge works too).

## 1. Install Claude Code

Download the **Claude** desktop app from claude.ai/download and sign in. Open the **Code** tab. That's where you'll work
with the kit.

(Already use Claude Code in a terminal? That works too.)

## 2. Put the kit in a folder

1. Go to **github.com/gominplanet/mvp-video-kit**, click the green **Code** button, then **Download ZIP**. You don't
   need a GitHub account.
2. Open the zip in your Downloads: double-click it on a Mac; on Windows, right-click it, choose **Extract All**, then
   **Extract**. You get a folder called `mvp-video-kit-main`.
3. Move that folder to a simple place, for example your home folder or Documents (on Windows, a short path such as
   `C:\Users\you\mvp-video-kit` is best). Don't keep it in iCloud Drive, OneDrive or Dropbox: syncing big video files
   slows everything down. You can rename it `mvp-video-kit` if you like.

(Know git? You can clone the repository instead, and update with `git pull`.)

## 3. Run the installer

### On a Mac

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

### On Windows

Open the kit folder and double-click **`setup.cmd`**. A blue-and-black window opens and works through the steps.

- If Windows says "Windows protected your PC", click **More info**, then **Run anyway**. If it asks whether to run a
  file from the internet, click **Run**.
- When an installer asks "Do you want to allow this app to make changes?", click **Yes**. That happens for Node.js,
  Git and the Microsoft runtime, only when they're missing.
- When it says **Setup finished**, press a key to close the window, then **quit and reopen the Claude app** so it
  finds the new tools.

The installer:
1. installs Node.js, Python and Git with winget, Windows' own installer (Claude Code uses Git's "Git Bash");
2. adds a `python3` command, so Claude runs the kit's scripts the same way as on a Mac;
3. downloads whisper.cpp (speech to text, runs on your PC, nothing is uploaded) into `tools\whisper`;
4. downloads the speech model (1.5 GB, once);
5. installs the video engine (Remotion);
6. runs a test render.

The Mac's three extras (lip-sync check, noise cleanup, cutting a person out of the background) use Apple's own tools,
so they aren't on Windows yet. Everything else works the same.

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

## 7. Updates

Your copy of the kit doesn't update by itself. `/setup-check` tells you when a new version is out. To get it, tell Claude:

> Update the kit.

It takes a minute or two. Claude shows you what's new first, then replaces only the kit's own files. Your footage, brands,
voiceovers, music, edits, finished videos and `CLAUDE.md` aren't touched, and if you had Claude change the kit itself (a new
title style, for example), your change is kept. The old files are saved in a folder called `.kit-backup`. If you don't like
the new version, say "undo the kit update".

## If something goes wrong

Type `/setup-check` and say "help me fix it". The most common fixes:

| Problem | Fix |
|---|---|
| **Mac** | |
| "xcode-select: note: install requested" | finish the pop-up install, run `./setup.sh` again |
| `brew: command not found` or `node: command not found` | close Terminal (and restart the Claude app), then run `./setup.sh` again |
| "Homebrew isn't installed yet… needs your Mac password" | you ran it through Claude: run it in Terminal as in step 3 |
| the model download stopped | run `./setup.sh` again (it starts over) |
| the test render fails with "Chrome" or a timeout | check your internet (fonts download on the first render) and run it again |
| "Operation not permitted" | the folder is in a protected place: move it to your home folder |
| **Windows** | |
| "winget is not recognized" or "winget is missing" | install **App Installer** from the Microsoft Store, then double-click `setup.cmd` again |
| `python3` not found, or the Microsoft Store opens | Windows Settings, search "App execution aliases", turn off both python entries, then run `setup.cmd` again |
| `node` or `python3` not found right after setup | quit and reopen the Claude app (it reads the new paths when it starts) |
| the window closes at once | right-click `setup.cmd`, choose **Run as administrator** |
| "This PC is ARM64" | Windows on ARM isn't supported yet; use a Mac or an Intel/AMD PC |

You're ready: go to **quick-start**.
