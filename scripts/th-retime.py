#!/usr/bin/env python3
"""Re-time an edit's words from the sound, without changing the words themselves.

Whisper's ordinary word times (th-transcribe) can run up to a second early or late inside a long take, so captions and B-roll
placed on a word miss it. This listens again in short stretches cut at real pauses, reads
whisper's DTW time for every word, puts each start at the end of the pause before it, and lines the result up with words.json.

  python3 scripts/th-retime.py <edit-dir> [--write] [--min 0.3]   e.g. edits/acme/2026-01-10-a01-first-video

Lists every word that moves by --min seconds or more. --write saves words.json (the old one is kept once as words-before-retime.json)."""
import sys as _sy; [_x.reconfigure(encoding='utf-8', errors='replace') for _x in (_sy.stdout, _sy.stderr) if hasattr(_x, 'reconfigure')]  # Windows consoles default to cp1252
import array, difflib, json, math, os, re, subprocess, sys, tempfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import sys as _s, os as _o; _s.path.insert(0, _o.path.join(_o.path.dirname(_o.path.abspath(__file__)), 'lib')); from common import B, ENV, FFMPEG, FFPROBE, WHISPER; env = ENV
MODEL = ROOT + '/models/ggml-large-v3-turbo.bin'; TMP = tempfile.mkdtemp(); HOP = 0.02

def wav(src, a, b, out):
    subprocess.run([FFMPEG, '-v', 'error', '-y', '-i', src, '-af', f'atrim=start={a:.3f}:end={b:.3f},asetpts=PTS-STARTPTS', '-ac', '1', '-ar', '16000', out], env=ENV, check=True)
def levels(src, dur):
    wav(src, 0, dur, TMP + '/all.wav'); d = open(TMP + '/all.wav', 'rb').read(); i = d.find(b'data') + 8
    s = array.array('h', d[i:i + (len(d) - i) // 2 * 2]); n = int(16000 * HOP)
    return [20 * math.log10(max(1, math.sqrt(sum(x * x for x in s[k:k + n]) / n)) / 32768) for k in range(0, len(s) - n, n)]
def quiet(L):
    """Per 20 ms frame: is it a pause? Against the local floor, so a running pump or fridge doesn't hide the pauses."""
    W, out = int(2.5 / HOP), []
    for i in range(0, len(L), 5):
        near = sorted(L[max(0, i - W):i + W]); lo, hi = near[len(near) // 12], near[len(near) * 9 // 10]
        out += [min(lo + 9, hi - 14)] * 5
    return [v <= max(t, -52) for v, t in zip(L, out)]
def runs(Q, a, b, least):  # pauses of `least` s or more between a and b
    i, r = int(a / HOP), []; end = min(len(Q), int(b / HOP))
    while i < end:
        if Q[i]:
            j = i
            while j < end and Q[j]: j += 1
            if (j - i) * HOP >= least - 1e-6: r.append((i * HOP, j * HOP))
            i = j
        else: i += 1
    return r
def hear(src, a, b):
    wav(src, a, b + 0.1, TMP + '/w.wav')
    subprocess.run([WHISPER, '-m', MODEL, '-f', TMP + '/w.wav', '-l', 'en', '-np', '-ojf', '-of', TMP + '/w', '-dtw', 'large.v3.turbo', '-nfa'], capture_output=True, check=True)
    out = []
    for seg in json.load(open(TMP + '/w.json', encoding='utf-8'))['transcription']:
        for x in seg['tokens']:
            t = x['text']
            if t.startswith('[_') or not any(c.isalnum() for c in t): continue
            at = a + x['t_dtw'] / 100
            if t.startswith(' ') or not out: out.append([t.strip(), at, at])
            else: out[-1][0] += t; out[-1][2] = at
    return out

def main():
    d = sys.argv[1].rstrip('/'); least = float(sys.argv[sys.argv.index('--min') + 1]) if '--min' in sys.argv else 0.3
    J = json.load(open(f'{d}/words.json', encoding='utf-8')); W, dur = J['words'], J['audio_duration_secs']
    src = next(f for f in (f'{d}/voice.mp3', f'{d}/voice-19lufs.mp3') if os.path.exists(f))
    Q = quiet(levels(src, dur)); pauses = runs(Q, 0, dur, 0.16)
    edges, t = [0.0], 0.0                                   # stretches of 6-13 s, cut in the middle of the longest pause
    while dur - t > 13:
        c = [p for p in pauses if t + 5 <= sum(p) / 2 <= t + 13]
        t = sum(max(c, key=lambda p: p[1] - p[0])) / 2 if c else t + 11; edges.append(t)
    edges.append(dur); H = []
    for a, b in zip(edges, edges[1:]): H += hear(src, a, b)
    # starts: the end of the pause before the word, else just after the word before it (a DTW time sits late in its word)
    T = []
    for i, (w, f, l) in enumerate(H):
        p = H[i - 1][2] if i else 0; gap = runs(Q, p, f, 0.14)
        if not gap: gap = [g for g in runs(Q, p, f, 0.06) if g[0] - p <= 0.2][:1]   # a short one right after the last word; later ones are consonants
        T.append([w, gap[-1][1] if gap else min(p + 0.08, f - 0.04), l])
    n = lambda w: re.sub(r"[^a-z0-9]", '', w.lower())
    def atoms(w):  # "going to", "gonna" and "game-changer" line up whichever way each side wrote them
        w = re.sub(r"\bwanna\b", 'want to', re.sub(r"\bgonna\b", 'going to', w.lower())); return [n(x) for x in re.split(r"[\s-]+", w) if n(x)]
    A = [(x, i) for i, w in enumerate(W) for x in atoms(w['text'])]; C = []
    for w, f, l, d0 in ((T[i][0], T[i][1], T[i][2], H[i][1]) for i in range(len(T))):
        k = atoms(w)
        for j, x in enumerate(k): C.append((x, f if j == 0 else f + (l - f) * j / len(k), l if j == len(k) - 1 else f + (l - f) * (j + 1) / len(k), d0 if j == 0 else 0))
    new, pair = [None] * len(W), {}
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, [x for x, _ in A], [x[0] for x in C], autojunk=False).get_opcodes():
        if op == 'equal' or (op == 'replace' and i2 - i1 == j2 - j1):
            for k in range(i2 - i1):
                if op == 'equal' or difflib.SequenceMatcher(None, A[i1 + k][0], C[j1 + k][0]).ratio() >= 0.5: pair[i1 + k] = j1 + k
    for i, j in pair.items():
        s, l = C[j][1], C[j][2]; w = A[i][1]
        if i and i - 1 not in pair and C[j][3]: s = max(s, C[j][3] - 0.15)   # words whisper skipped sit before this one
        new[w] = (min(s, new[w][0]), max(l, new[w][1])) if new[w] else (s, l)
    miss = [x['text'] for x, y in zip(W, new) if y is None]
    i = 0
    while i < len(W):  # words not heard this time: their old times if those still fit, else spread between their neighbours
        if new[i] is None:
            j = i
            while j < len(W) and new[j] is None: j += 1
            a = new[i - 1][1] + 0.05 if i else 0; b = new[j][0] if j < len(W) else dur
            if a <= W[i]['start'] and W[j - 1]['start'] + 0.1 <= b:
                for k in range(i, j): new[k] = (W[k]['start'], min(W[k]['end'], b))
            else:
                s0, e0 = W[i]['start'], max(W[j - 1]['end'], W[i]['start'] + 0.05)
                if b - a > 0.45 * (j - i): a = b - 0.45 * (j - i)
                for k in range(i, j): new[k] = (a + (b - a) * (W[k]['start'] - s0) / (e0 - s0), a + (b - a) * (W[k]['end'] - s0) / (e0 - s0))
            print('  not heard:', [(W[k]['text'], round(W[k]['start'], 2), '->', round(new[k][0], 2)) for k in range(i, j)])
            i = j
        else: i += 1
    out = []
    for k, (x, (s, l)) in enumerate(zip(W, new)):
        nxt = new[k + 1][0] if k + 1 < len(W) else dur; stop = runs(Q, l, min(nxt, l + 1) + 0.02, 0.1)
        e = min(nxt, stop[0][0] if stop else l + 0.4)  # no pause heard (a laugh, the pump): don't hold the word
        out.append({**x, 'start': round(s, 3), 'end': round(max(e, s + 0.05), 3)})
    moved = [(o['start'] - x['start'], x, o) for x, o in zip(W, out) if abs(o['start'] - x['start']) >= least]
    print(f"{os.path.basename(d)}: {len(W)} words, {len(moved)} move {least} s or more; heard differently: {miss or 'none'}")
    print('  ' + ' '.join(f"{o['start']:.2f}:{x['text']}({g:+.2f})" for g, x, o in moved))
    back = [(a['text'], b['text'], b['start']) for a, b in zip(out, out[1:]) if b['start'] < a['start']]
    if back: print('  OUT OF ORDER', back)
    if '--write' in sys.argv and not back:
        if not os.path.exists(f'{d}/words-before-retime.json'): json.dump(J, open(f'{d}/words-before-retime.json', 'w', encoding='utf-8'), indent=1)
        json.dump({**J, 'words': out}, open(f'{d}/words.json', 'w', encoding='utf-8'), indent=1); print('  written')
    return out
if __name__ == '__main__': main()
