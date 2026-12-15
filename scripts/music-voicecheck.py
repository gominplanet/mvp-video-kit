#!/usr/bin/env python3
"""Check a music track for voices before it goes under a video (no lyrics, talking or vocal chops in a bed, ever).

  python3 scripts/music-voicecheck.py music/<brand>/raw/track.mp3 [more...]

Whisper listens to the whole track, then to 4 s windows every 3 s at two offsets. Read the list:
  - "Music", silence, or one filler line repeated in every window ("Thank you.") = no voice: fine.
  - Different words in different windows, or the same word in overlapping windows ("oh", "hey") = a voice: don't use it.
"""
import sys as _sy; [_x.reconfigure(encoding='utf-8', errors='replace') for _x in (_sy.stdout, _sy.stderr) if hasattr(_x, 'reconfigure')]  # Windows consoles default to cp1252
import os, sys, tempfile
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
from common import ff, duration, whisper

for src in sys.argv[1:]:
    tmp = tempfile.mkdtemp(); n = duration(src)
    print(f'== {src} ({n:.1f}s)\nwhole track: {whisper(src, words=False)}')
    outs = []
    for off in (0, 1.5):
        t = off
        while t + 4 <= n:
            o = os.path.join(tmp, f'w{t:.1f}.wav'); ff('-ss', str(t), '-t', '4', '-i', src, '-ac', '1', '-ar', '16000', o)
            outs.append((t, whisper(o, words=False))); t += 3
    for t, txt in sorted(outs):
        print(f'  {t:5.1f}s  {txt}')
