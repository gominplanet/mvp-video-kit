#!/usr/bin/env python3
"""Make a music bed's full-level part last longer, so the song ends with the video (generated tracks that are the right
length on paper often fade out 2-5 s before the last line). The partner of music-shorten.py.

It plays the track to a beat b, jumps back to an earlier beat a where the drums and the harmony match on both sides, and
plays on to the end: the stretch a-b is heard twice. The rest is fitted with atempo (within 4 %).

  python3 scripts/music-lengthen.py <in.mp3> <out.wav> --loud-end 42.2 --want 44.4 --total 45.7 [--start 2.0] [--lift 4.0,8]
    --loud-end  second in the source where the song stops being at full level      --want  where that should fall in the output
    --total     length of the output (the ring-out after it, with a 0.6 s fade)    --start drop a silent opening
    --lift      T,dB: raise everything before T (output seconds) by dB, for a quiet intro under a hook
"""
import sys as _sy; [_x.reconfigure(encoding='utf-8', errors='replace') for _x in (_sy.stdout, _sy.stderr) if hasattr(_x, 'reconfigure')]  # Windows consoles default to cp1252
import array, math, os, subprocess, sys, wave
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); import sys as _s, os as _o; _s.path.insert(0, _o.path.join(_o.path.dirname(_o.path.abspath(__file__)), 'lib')); from common import B, ENV, FFMPEG, FFPROBE, WHISPER; env = ENV
env = {**os.environ, 'DYLD_LIBRARY_PATH': B}; RATE = 44100
args = sys.argv[1:]
def opt(n, d=None):
    if n in args: i = args.index(n); v = args[i + 1]; del args[i:i + 2]; return v
    return d
loud, want, total, start, lift = float(opt('--loud-end')), float(opt('--want')), float(opt('--total')), float(opt('--start', 0)), opt('--lift')
src, out = args
def pcm(rate, ch):
    t = out + '.t.wav'; subprocess.check_call([FFMPEG, '-nostdin', '-v', 'error', '-y', '-i', src, '-ac', str(ch), '-ar', str(rate), '-c:a', 'pcm_s16le', t], env=env)
    with wave.open(t) as w: a = array.array('h', w.readframes(w.getnframes()))
    os.remove(t); return a
x, m, HOP = pcm(RATE, 2), pcm(8000, 1), 0.01; h = 80
def onepole(sig, fc):
    a, y, o = 1 - math.exp(-2 * math.pi * fc / 8000), 0.0, []
    for v in sig: y += a * (v - y); o.append(y)
    return o
low = onepole(m, 150); high = [v - u for v, u in zip(m, onepole(m, 1800))]
def ons(s):
    e = [math.log(1e3 + sum(v * v for v in s[i:i + h]) / h) for i in range(0, len(s) - h, h)]
    return [0.0] + [max(0.0, e[k] - e[k - 1]) for k in range(1, len(e))]
oL, oH = ons(low), ons(high); NF = min(len(oL), len(oH)); comb = [oL[k] + oH[k] for k in range(NF)]
thr = sorted(comb)[int(NF * 0.75)]; peaks = [k for k in range(10, NF - 10) if comb[k] >= thr and comb[k] == max(comb[k - 10:k + 11])]
def corr(u, v):
    mu, mv = sum(u) / len(u), sum(v) / len(v)
    return sum((a - mu) * (b - mv) for a, b in zip(u, v)) / ((math.sqrt(sum((a - mu) ** 2 for a in u)) or 1e-9) * (math.sqrt(sum((b - mv) ** 2 for b in v)) or 1e-9))
need = want - (loud - start)                       # seconds to add
lo, hi = want * 0.96 - (loud - start), want * 1.04 - (loud - start)
c = []
for a in peaks:
    if a * HOP < start + 5: continue
    for b in peaks:
        R = (b - a) * HOP
        if not max(lo, 0.4) <= R <= hi or b * HOP > loud - 4: continue
        s = corr(oL[a - 200:a + 200], oL[b - 200:b + 200]) + corr(oH[a - 200:a + 200], oH[b - 200:b + 200]); c.append((s, a, b))
c.sort(reverse=True)
GF = [(p, 2 * math.cos(2 * math.pi * 130.81 * 2 ** ((p + 12 * o) / 12) / 8000)) for o in range(3) for p in range(12)]; cache = {}
def chroma(t):
    k = round(t, 2)
    if k not in cache:
        s = m[int(t * 8000):int(t * 8000) + 1600]; v12 = [0.0] * 12
        for p, g in GF:
            u = w = 0.0
            for v in s: u, w = v + g * u - w, u
            v12[p] += u * u + w * w - g * u * w
        n = math.sqrt(sum(v * v for v in v12)) or 1; cache[k] = [v / n for v in v12]
    return cache[k]
def harm(a, b, p, q): return sum(sum(i * j for i, j in zip(chroma(a + t / 4), chroma(b + t / 4))) for t in range(p * 4, q * 4)) / ((q - p) * 4)
# the weaker side of the join counts most: a chord jump on either side is heard even when the drums line up
rank = []
for s, a, b in c[:400]:
    hA, hB = harm(a * HOP, b * HOP, 0, 2), harm(a * HOP, b * HOP, -2, 0); rank.append((s + 4 * min(hA, hB) + max(hA, hB), s, a, b, hA, hB))
rank.sort(reverse=True); best = rank[0][:4] if rank else None
if os.environ.get('SHOW'):
    for r in rank[:6]: print('  %.2f-%.2f  drums %.2f  harmony after %.2f before %.2f' % (r[2] * HOP, r[3] * HOP, r[1] / 2, r[4], r[5]))
if not best: sys.exit('no matching beats for that length')
_, s, a, b = best; ta, tb = a * HOP, b * HOP
# line the two beats up to the sample (within 12 ms), then a 25 ms equal-power crossfade just before them
A, Bb = int(ta * RATE), int(tb * RATE); W = 2200
ref = [x[2 * i] + x[2 * i + 1] for i in range(Bb - W, Bb + W, 4)]
def sim(d): return sum(r * (x[2 * i] + x[2 * i + 1]) for r, i in zip(ref, range(A + d - W, A + d + W, 4)))
A += max(range(-530, 531, 4), key=sim)
pre, F = int(0.012 * RATE), int(0.025 * RATE); s0 = int(start * RATE)
y = array.array('h', x[2 * s0:2 * (Bb - pre - F)])
for q in range(F):
    g = math.sin(q / F * math.pi / 2); k = math.cos(q / F * math.pi / 2)
    for ch in (0, 1): y.append(max(-32768, min(32767, int(x[2 * (Bb - pre - F + q) + ch] * k + x[2 * (A - pre - F + q) + ch] * g))))
y.extend(x[2 * (A - pre):])
tempo = ((loud - start) + (Bb - A) / RATE) / want
w1, w2 = out + '.a.wav', out + '.b.wav'
with wave.open(w1, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(y.tobytes())
subprocess.check_call([FFMPEG, '-nostdin', '-v', 'error', '-y', '-i', w1, '-af', f'atempo={tempo:.5f}', '-ar', str(RATE), '-c:a', 'pcm_s16le', w2], env=env)
with wave.open(w2) as w: z = array.array('h', w.readframes(w.getnframes()))
os.remove(w1); os.remove(w2); n = int(total * RATE); z = z[:2 * n] + array.array('h', [0] * max(0, 2 * n - len(z))); f = int(0.6 * RATE); i0 = int(0.01 * RATE)
T, dB = [float(v) for v in lift.split(',')] if lift else (0, 0); nt, g0 = int(T * RATE), 10 ** (dB / 20)
for i in range(n):
    g = min(1, i / i0, (n - i) / f) * (g0 if i < nt - 900 else 1 + (g0 - 1) * max(0, nt - i) / 900)
    if g != 1: z[2 * i] = max(-32768, min(32767, int(z[2 * i] * g))); z[2 * i + 1] = max(-32768, min(32767, int(z[2 * i + 1] * g)))
with wave.open(out, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(z.tobytes())
print(f'{os.path.basename(src)}: {ta:.2f}-{tb:.2f} s played twice (wanted +{need:.2f}), drums {s / 2:.2f}, harmony after {harm(ta, tb, 0, 2):.2f} / before {harm(ta, tb, -2, 0):.2f}, atempo {tempo:.3f}; join heard at {(tb - start) / tempo:.2f} s')
