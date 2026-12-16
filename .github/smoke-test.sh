#!/usr/bin/env bash
# The kit's install test: what Claude does for a creator, end to end, on a fresh machine.
# Runs after the installer, from the kit folder, in bash (Git Bash on Windows). Needs voice.wav (any short speech)
# saying: "This is my test video. The colors change in the second shot. That is the whole test."
set -euo pipefail
echo "== setup check"
node scripts/setup-check.mjs --no-render > check.txt || true   # it exits 1 while CLAUDE.md isn't filled in
cat check.txt
if grep "NO " check.txt | grep -v "CLAUDE.md"; then echo "setup check failed"; exit 1; fi
echo "== tools"; python3 --version; node --version
python3 -c "import sys; sys.path.insert(0,'scripts/lib'); import common; print(common.FFMPEG, common.WHISPER)"

echo "== voiceover edit"
node scripts/edit-setup.mjs voice _test ci-voice voice.wav
python3 scripts/th-retime.py edits/_test/ci-voice --write
python3 scripts/th-dropscan.py edits/_test/ci-voice
cat > edits/_test/ci-voice/plan.json <<'JSON'
{"brand": "_test", "voice": "voice-19lufs.mp3", "tail": 0.3,
 "lines": [{"text": "This is my test video.", "shots": [{"clip": "test-clip", "in": 0.2}]},
           {"text": "The colors change in the second shot.", "shots": [{"clip": "test-clip-2", "in": 0.2}]},
           {"text": "That is the whole test.", "shots": [{"clip": "test-clip", "in": 3.0}]}],
 "look": {"font": "bebas", "captionStyle": "karaoke", "captionText": "#ffd166",
          "titles": [{"style": "tape", "text": "CURLY “QUOTES” → OK", "at": 0.2, "dur": 2}]}}
JSON
node scripts/broll-build.mjs ci-voice --edits edits/_test --index footage/_test/.index/index.json
node scripts/th-render.mjs ci-voice --edits edits/_test --scale 0.5 --out renders/_test/ci-voice.mp4 --flashscan
python3 scripts/verify-lines.py renders/_test/ci-voice.mp4 edits/_test/ci-voice | tee verify.txt
grep -q "0 to check by ear" verify.txt
node scripts/crop45-sheet.mjs renders/_test/ci-voice.mp4 edits/_test/ci-voice/edit.json renders/_test/ci-voice-45.jpg

echo "== footage copies and index"
node scripts/prep-footage.mjs footage/_test footage/_test/h264
node scripts/broll-index.mjs --dir footage/_test/h264 --out footage/_test/h264/.index
grep -q '"file": "footage/_test/h264/' footage/_test/h264/.index/index.json

echo "== overlay on a finished cut"
node scripts/edit-setup.mjs overlay _test ci-overlay renders/_test/ci-voice.mp4
cat > edits/_test/ci-overlay/th-plan.json <<'JSON'
{"brand": "_test", "voice": "voice-19lufs.mp3", "tail": 0, "punch": [1, 1], "captions": true, "captionY": 0.74,
 "inserts": [],
 "look": {"font": "poppins", "captionStyle": "outline",
          "titles": [{"style": "stackbox", "text": "!THREE THINGS\nI *quit*", "at": 0.1, "dur": 2.5, "y": 0.3, "accent": "#EC1D1D"}],
          "cta": {"variant": "arrow", "text": "LINK BELOW", "capY": 0.6}}}
JSON
node scripts/th-build.mjs ci-overlay --edits edits/_test
node scripts/th-render.mjs ci-overlay --edits edits/_test --scale 0.5 --out renders/_test/ci-overlay.mp4

echo "== music and documents"
python3 -c "import sys; sys.path.insert(0,'scripts/lib'); import common; common.ff('-f','lavfi','-i','sine=frequency=330:duration=40','-c:a','libmp3lame','renders/_test/tone.mp3')"
python3 scripts/music-fit.py renders/_test/tone.mp3 25 renders/_test/tone-fit.mp3
python3 scripts/doc-pdf.py docs/quick-start.md
test -s docs/quick-start.pdf
bash .github/update-test.sh
echo "== all passed"
