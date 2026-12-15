#!/usr/bin/env python3
"""Fit a music track to a video and level it, ready to use as a bed (volume 0.15-0.2 under a voice).

  python3 scripts/music-fit.py <track.mp3> <video seconds> <out.mp3> [--trim-start]

Within 8 % of the length it is a plain tempo change (you can't hear it). Longer than that, whole bars are cut out of the
middle where the drums and the harmony match (scripts/music-shorten.py), or with --trim-start the opening is dropped
instead (use it when music-shorten reports a poor match). A track more than 8 % too SHORT is refused: make a longer
one, or repeat a stretch of it by hand with scripts/music-lengthen.py (see its notes). Then it is levelled to -20 LUFS. Check the result ends with the video, not before.
Run scripts/music-voicecheck.py on every new track first.
"""
import sys as _sy; [_x.reconfigure(encoding='utf-8', errors='replace') for _x in (_sy.stdout, _sy.stderr) if hasattr(_x, 'reconfigure')]  # Windows consoles default to cp1252
import os, subprocess, sys, tempfile
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
from common import ROOT, ff, duration

args = [a for a in sys.argv[1:] if not a.startswith('--')]
if len(args) != 3:
    sys.exit(__doc__)
src, need, out = args[0], float(args[1]), args[2]
have = duration(src); src2, af = src, ''
tmp = tempfile.mkdtemp()
if have / need > 1.08:
    src2 = os.path.join(tmp, 'short.mp3')
    subprocess.check_call([sys.executable, os.path.join(ROOT, 'scripts/music-shorten.py'), src, f'{need:.3f}', src2] + (['--trim-start'] if '--trim-start' in sys.argv else []))
elif have / need < 0.92:
    sys.exit(f'{src} is {have:.1f}s, the video needs {need:.1f}s: make a longer track, or see scripts/music-lengthen.py')
else:
    af = f'atempo={have / need:.4f},'
ff('-i', src2, '-af', af + 'loudnorm=I=-20:TP=-2:LRA=11', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '192k', out)
print(f'{src}: {have:.2f}s -> {duration(out):.2f}s (wanted {need:.2f}s) -> {out}')
