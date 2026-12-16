---
name: setup-check
description: Check that the MVP Video Kit is installed and working on this Mac or Windows PC (Node, Remotion, ffmpeg, whisper and its model, Python, Chrome or Edge for PDFs, the Mac tools, Git Bash on Windows) and which connectors (ElevenLabs, vidIQ) this session has. Use on first run, after an update, or when any script fails to start.
---

# Setup check

1. Run `node scripts/setup-check.mjs`. It checks every tool and runs a 3-second test render; read its report.
2. Anything missing: tell the creator in plain words and offer the fix. Most fixes are running the installer again:
   `./setup.sh` on a Mac, a double-click on `setup.cmd` on Windows. Never run `sudo` (or an administrator prompt)
   yourself; if Homebrew, Xcode tools or a Windows installer need a password, tell them exactly what to run and where.
   On Windows, a tool that's installed but "not found" usually means the Claude app was open during setup: ask them to
   quit and reopen it. Rows marked `--` don't apply to this computer (the Mac extras on Windows): not a problem.
3. If the last line says a new version of the kit is out, mention it and offer `/update-kit`.
4. Connectors: check whether this session has the ElevenLabs tools (`creative_generate_speech`) and the vidIQ tools
   (`vidiq_generate_music`). Report each as on or off and what it means:
   - ElevenLabs on: Claude can voice scripts in their own voice clone (only where a brief allows AI voices).
   - ElevenLabs off: Claude writes a recording sheet and they record their own voice (always works).
   - vidIQ on: one fresh instrumental per video. Off: they drop royalty-free tracks in music/<brand>/, or go voice-only.
   Connectors are added in the Claude app (Settings, Connectors); they are optional.
5. End with what they can do next: `/new-brand` to start their first brand.
