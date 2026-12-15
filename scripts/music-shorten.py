#!/usr/bin/env python3
"""Shorten a music bed to an exact length and keep its real ending.

A sale version and its evergreen twin can differ by several seconds; a track fitted to one cuts off mid-phrase under the
other. This cuts a stretch out of the middle where the drum pattern on both sides of the cut matches (a whole number of bars
when the music repeats), joins them with a short
equal-power crossfade just before a beat, and fits the small remainder with atempo (within 4 %). The intro and the
track's own ending stay as they are.

  python3 scripts/music-shorten.py <in.mp3> <seconds> <out.mp3> [--keep-start 3] [--keep-end 8] [--trim-start]

--trim-start drops the opening instead (up to the strongest kick that fits), for a track whose harmony doesn't repeat
within reach of a cut : no join at all, the music starts on a downbeat.
"""
import sys as _sy; [_x.reconfigure(encoding='utf-8', errors='replace') for _x in (_sy.stdout, _sy.stderr) if hasattr(_x, 'reconfigure')]  # Windows consoles default to cp1252
import array, math, os, subprocess, sys, wave

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import sys as _s, os as _o; _s.path.insert(0, _o.path.join(_o.path.dirname(_o.path.abspath(__file__)), 'lib')); from common import B, ENV, FFMPEG, FFPROBE, WHISPER; env = ENV
env = {**os.environ, 'DYLD_LIBRARY_PATH': B}
RATE = 44100

args = [a for a in sys.argv[1:]]
def opt(name, default):
    if name in args:
        i = args.index(name); v = float(args[i + 1]); del args[i:i + 2]; return v
    return default
keep_start, keep_end = opt('--keep-start', 3.0), opt('--keep-end', 8.0)
trim_start = '--trim-start' in args
if trim_start: args.remove('--trim-start')
if len(args) != 3: sys.exit(__doc__)
src, target, out = args[0], float(args[1]), args[2]

tmp = out + '.in.wav'
subprocess.check_call([FFMPEG, '-v', 'error', '-y', '-i', src, '-ac', '2', '-ar', str(RATE), '-c:a', 'pcm_s16le', tmp], env=env)
with wave.open(tmp) as w: x = array.array('h', w.readframes(w.getnframes()))
os.remove(tmp)
n = len(x) // 2
dur = n / RATE
if target >= dur - 0.05: sys.exit(f'{src} is {dur:.2f}s, not longer than {target:.2f}s')

# features at 10 ms hops from a 4x-decimated mono copy: the onset (log energy rise) of a low band (kick, bass) and of
# a high band (snare, hats), and the level in dB
dec, HOP = 4, 0.010
fs = RATE / dec
mono = [(x[2 * i] + x[2 * i + 1]) * 0.5 for i in range(0, n, dec)]
def onepole(sig, fc):
    a, y, out_ = 1 - math.exp(-2 * math.pi * fc / fs), 0.0, []
    for v in sig: y += a * (v - y); out_.append(y)
    return out_
low = onepole(mono, 150)
high = [v - u for v, u in zip(mono, onepole(mono, 2000))]
h = int(fs * HOP)
def onsets(sig):
    e = [math.log(1e3 + sum(v * v for v in sig[i:i + h]) / h) for i in range(0, len(sig) - h, h)]
    return [0.0] + [max(0.0, e[k] - e[k - 1]) for k in range(1, len(e))]
oL, oH = onsets(low), onsets(high)
level = [10 * math.log10(1 + sum(v * v for v in mono[i:i + h]) / h) for i in range(0, len(mono) - h, h)]
NF = min(len(oL), len(oH), len(level))
comb = [oL[k] + oH[k] for k in range(NF)]

# strong onsets: local peaks (100 ms apart) in the top 25 %
thr = sorted(comb)[int(NF * 0.75)]
peaks = [k for k in range(10, NF - 10) if comb[k] >= thr and comb[k] == max(comb[k - 10:k + 11])]

def corr(u, v):
    mu, mv = sum(u) / len(u), sum(v) / len(v)
    su = math.sqrt(sum((a - mu) ** 2 for a in u)) or 1e-9; sv = math.sqrt(sum((b - mv) ** 2 for b in v)) or 1e-9
    return sum((a - mu) * (b - mv) for a, b in zip(u, v)) / (su * sv)
W0, W1 = int(3 / HOP), int(3 / HOP)   # compare 3 s before and after both cut points
def score(k1, k2):
    if k1 - W0 < 0 or k2 + W1 > NF: return None
    cl = corr(oL[k1 - W0:k1 + W1], oL[k2 - W0:k2 + W1])
    ch = corr(oH[k1 - W0:k1 + W1], oH[k2 - W0:k2 + W1])
    dl = sum(abs(level[k1 + q] - level[k2 + q]) for q in range(-W0, W1, 5)) / ((W0 + W1) / 5)
    return cl + ch - 0.05 * dl, cl, ch, dl

# how much to take out: anything the 4 % atempo can absorb
Rmin, Rmax = dur - 1.04 * target, dur - 0.96 * target
D = dur - target
if trim_start:
    ks = [k for k in peaks if max(Rmin, 0.5) <= k * HOP <= Rmax]
    if not ks: sys.exit('no downbeat to start from within 4 % of the length')
    k0 = max(ks, key=lambda k: oL[k] - 0.05 * abs(k * HOP - D))
    s0 = int(k0 * HOP * RATE) - int(0.005 * RATE)
    y = array.array('h', x[2 * s0:])
    f = int(0.03 * RATE)
    for q in range(f):
        for ch in range(2): y[2 * q + ch] = int(y[2 * q + ch] * q / f)
    tempo = len(y) / 2 / RATE / target
    wav = out + '.cut.wav'
    with wave.open(wav, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(y.tobytes())
    subprocess.check_call([FFMPEG, '-v', 'error', '-y', '-i', wav, '-af', f'atempo={tempo:.5f}', '-c:a', 'libmp3lame', '-b:a', '192k', out], env=env)
    os.remove(wav)
    print(f'{os.path.basename(src)}: {dur:.2f}s -> {target:.2f}s  starts at {k0 * HOP:.2f}s (kick {oL[k0]:.2f}), atempo {tempo:.4f}')
    sys.exit(0)

cands = []
for k1 in peaks:
    t1 = k1 * HOP
    if t1 < keep_start: continue
    for k2 in peaks:
        R = (k2 - k1) * HOP
        if not (max(Rmin, 0.5) <= R <= Rmax) or k2 * HOP > dur - keep_end: continue
        sc = score(k1, k2)
        if sc: cands.append((sc[0] - 0.02 * abs(R - D), k1, k2, sc))
if not cands: sys.exit('no place to cut: the track is too short for the keep-start/keep-end margins')
cands.sort(reverse=True)

# harmony: pitch-class profiles (Goertzel over 3 octaves, 200 ms frames) for 4 s after and 2 s before both points must
# agree, or the cut jumps chords mid-progression even when the drums line up
cfs = 8000
tmpc = out + '.c.wav'
subprocess.check_call([FFMPEG, '-v', 'error', '-y', '-i', src, '-ac', '1', '-ar', str(cfs), '-c:a', 'pcm_s16le', tmpc], env=env)
with wave.open(tmpc) as w: xc = array.array('h', w.readframes(w.getnframes()))
os.remove(tmpc)
GF = [(pc, 2 * math.cos(2 * math.pi * 130.81 * 2 ** ((pc + 12 * o) / 12) / cfs)) for o in range(3) for pc in range(12)]
CN = int(0.2 * cfs)
_cache = {}
def chroma(t):
    key = round(t, 2)
    if key in _cache: return _cache[key]
    s0 = int(t * cfs); seg = xc[max(0, s0):s0 + CN]; c = [0.0] * 12
    for pc, k in GF:
        a = b = 0.0
        for v in seg: a, b = v + k * a - b, a
        c[pc] += a * a + b * b - k * a * b
    nn = math.sqrt(sum(v * v for v in c)) or 1
    _cache[key] = [v / nn for v in c]
    return _cache[key]
def harmony(t1, t2, a, z, step=0.25):
    m = int(round((z - a) / step))
    return sum(sum(p * q for p, q in zip(chroma(t1 + a + i * step), chroma(t2 + a + i * step))) for i in range(m)) / m
ranked = []
for c in cands[:40]:
    ta, tb = c[1] * HOP, c[2] * HOP
    hA, hB = harmony(ta, tb, 0, 4), harmony(ta, tb, -2, 0)
    ranked.append((c[0] + 2 * hA + hB, hA, hB, c))
ranked.sort(reverse=True)
if os.environ.get('SHOW'):
    for r in ranked[:8]: print(f'   {r[3][1] * HOP:6.2f}-{r[3][2] * HOP:6.2f}s  total {r[0]:.2f}  drums {r[3][0]:.2f}  harmony after {r[1]:.2f} before {r[2]:.2f}')
_, hA, hB, (_, k1, k2, sc) = ranked[0]
# fine-tune the second point by one hop either way
k2 = max((k2 + q for q in (-1, 0, 1)), key=lambda kk: (score(k1, kk) or (-9,))[0])
t1, t2 = k1 * HOP, k2 * HOP
sc = score(k1, k2)
diff = sc[3]

# splice: equal-power crossfade of 15 ms, ending 5 ms before the beat, so the new beat's attack plays whole
c, d = int(0.015 * RATE), int(0.005 * RATE)
s1, s2 = int(t1 * RATE) - d, int(t2 * RATE) - d
y = array.array('h', x[:2 * (s1 - c)])
for q in range(c):
    g = (q + 0.5) / c; ga, gb = math.cos(g * math.pi / 2), math.sin(g * math.pi / 2)
    for ch in range(2):
        v = x[2 * (s1 - c + q) + ch] * ga + x[2 * (s2 - c + q) + ch] * gb
        y.append(max(-32768, min(32767, int(round(v)))))
y.extend(x[2 * s2:])
mid = len(y) / 2 / RATE
tempo = mid / target

wav = out + '.cut.wav'
with wave.open(wav, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(y.tobytes())
subprocess.check_call([FFMPEG, '-v', 'error', '-y', '-i', wav, '-af', f'atempo={tempo:.5f}', '-c:a', 'libmp3lame', '-b:a', '192k', out], env=env)
os.remove(wav)
print(f'{os.path.basename(src)}: {dur:.2f}s -> {target:.2f}s  cut {t1:.2f}-{t2:.2f}s ({t2 - t1:.2f}s out), match: kick {sc[1]:.2f}, hats {sc[2]:.2f}, level {diff:.1f} dB, harmony {hA:.2f}/{hB:.2f}; '
      f'atempo {tempo:.4f}; splice at {(t1 - 0.005) / tempo:.2f}s of the output')
