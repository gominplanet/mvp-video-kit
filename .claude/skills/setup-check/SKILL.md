---
name: setup-check
description: Check that the MVP Video Kit is installed and working on this Mac (Node, Remotion, ffmpeg, whisper and its model, Python, Chrome for PDFs, the Mac tools) and which connectors (ElevenLabs, vidIQ) this session has. Use on first run, after an update, or when any script fails to start.
---

# Setup check

1. Run `node scripts/setup-check.mjs`. It checks every tool and runs a 3-second test render; read its report.
2. Anything missing: tell the creator in plain words and offer the fix. Most fixes are `./setup.sh` again. Never run
   `sudo` yourself; if Homebrew or Xcode tools need a password, give them the exact line to paste in Terminal.
3. Connectors: check whether this session has the ElevenLabs tools (`creative_generate_speech`) and the vidIQ tools
   (`vidiq_generate_music`). Report each as on or off and what it means:
   - ElevenLabs on: Claude can voice scripts in their own voice clone (only where a brief allows AI voices).
   - ElevenLabs off: Claude writes a recording sheet and they record their own voice (always works).
   - vidIQ on: one fresh instrumental per video. Off: they drop royalty-free tracks in music/<brand>/, or go voice-only.
   Connectors are added in the Claude app (Settings, Connectors); they are optional.
4. End with what they can do next: `/new-brand` to start their first brand.
