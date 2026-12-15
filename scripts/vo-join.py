#!/usr/bin/env python3
"""Join one mix of voiceover lines cut out of a single recording.

A shoot sheet with interchangeable hooks, bodies and CTAs is read in one take, line by line. A cuts file lists every
line by id: its source seconds a-b (the edges of its sound, silence on both sides) and the words as said. Its "mixes"
name the line ids of each video. This joins one mix in order with a short pause between lines ("gaps": afterHook
after the first line, beforeCta before the last, default otherwise) and writes the edit folder's voice.mp3 and
words.json. Nothing inside a line is cut.

Word times come from the local whisper transcript (th-transcribe). The line's own text is what the captions show:
its words are matched to whisper's ("2" = "two"), and a word whisper dropped is spread over the gap where it was said.

  python3 scripts/vo-join.py voiceovers/<brand>/vo-cuts.json A01 edits/<brand>/<folder>
"""
import sys as _sy; [_x.reconfigure(encoding='utf-8', errors='replace') for _x in (_sy.stdout, _sy.stderr) if hasattr(_x, 'reconfigure')]  # Windows consoles default to cp1252
import array, difflib, json, os, re, subprocess, sys, wave

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import sys as _s, os as _o; _s.path.insert(0, _o.path.join(_o.path.dirname(_o.path.abspath(__file__)), 'lib')); from common import B, ENV, FFMPEG, FFPROBE, WHISPER; env = ENV
env = {**os.environ, 'DYLD_LIBRARY_PATH': B}
RATE = 44100

if len(sys.argv) < 4: sys.exit(__doc__)
cuts_file, mix, E = sys.argv[1], sys.argv[2], os.path.abspath(sys.argv[3])
spec = json.load(open(os.path.join(root, cuts_file), encoding='utf-8'))
wwords = json.load(open(os.path.join(root, spec['words']), encoding='utf-8'))['words']
ids = spec['mixes'][mix]
G = {'afterHook': 0.4, 'beforeCta': 0.45, 'default': 0.3, **spec.get('gaps', {})}

NUM = {'zero': '0', 'one': '1', 'two': '2', 'three': '3', 'four': '4', 'five': '5', 'six': '6', 'seven': '7', 'eight': '8', 'nine': '9', 'ten': '10'}
def toks(word):
    t = re.sub(r"[^a-z0-9]", '', word.lower())
    t = NUM.get(t, t)
    return [t] if t else []

os.makedirs(E, exist_ok=True)
tmp = os.path.join(E, '.src.wav')
subprocess.check_call([FFMPEG, '-v', 'error', '-y', '-i', os.path.join(root, spec['src']), '-vn', '-ac', '1', '-ar', str(RATE), '-c:a', 'pcm_s16le', tmp], env=env)
with wave.open(tmp) as w: src = array.array('h', w.readframes(w.getnframes()))
os.remove(tmp)

out, words, t, rep = array.array('h'), [], 0.0, []
for i, lid in enumerate(ids):
    L = spec['lines'][lid]
    a, b = L['a'], L['b']
    s, e = int(a * RATE), min(len(src), int(b * RATE))
    seg = src[s:e]
    fi, fo = int(0.008 * RATE), int(0.03 * RATE)
    for k in range(min(fi, len(seg))): seg[k] = int(seg[k] * k / fi)
    for k in range(min(fo, len(seg))): seg[len(seg) - 1 - k] = int(seg[len(seg) - 1 - k] * k / fo)
    if i:
        g = L.get('gap') or (G['afterHook'] if i == 1 else G['beforeCta'] if i == len(ids) - 1 else G['default'])
        out.extend([0] * int(g * RATE)); t += g
    ww = [x for x in wwords if a - 0.02 <= (x['start'] + x['end']) / 2 <= b]
    mine = L['text'].split()
    mt, owner = [], []
    for j, mw in enumerate(mine):
        for tk in toks(mw): mt.append(tk); owner.append(j)
    wt, wown = [], []
    for j, x in enumerate(ww):
        for tk in toks(x['text']): wt.append(tk); wown.append(j)
    times = [[None, None] for _ in mine]
    def put(j, st, en):
        if times[j][0] is None or st < times[j][0]: times[j][0] = st
        if times[j][1] is None or en > times[j][1]: times[j][1] = en
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(a=mt, b=wt, autojunk=False).get_opcodes():
        if op == 'equal' or (op == 'replace' and i2 - i1 == j2 - j1):
            for k in range(i2 - i1): x = ww[wown[j1 + k]]; put(owner[i1 + k], x['start'], x['end'])
        elif op == 'replace':
            st, en = ww[wown[j1]]['start'], ww[wown[j2 - 1]]['end']
            n = i2 - i1
            for k in range(n): put(owner[i1 + k], st + (en - st) * k / n, st + (en - st) * (k + 1) / n)
    j = 0
    while j < len(mine):
        if times[j][0] is not None: j += 1; continue
        k = j
        while k < len(mine) and times[k][0] is None: k += 1
        lo = times[j - 1][1] if j else a + 0.05
        hi = times[k][0] if k < len(mine) else b - 0.05
        n = k - j
        for q in range(n): times[j + q] = [lo + (hi - lo) * q / n, lo + (hi - lo) * (q + 1) / n]
        rep.append(f'   timed by the gap: {" ".join(mine[j:k])} {lo:.2f}-{hi:.2f}s')
        j = k
    for mw, (st, en) in zip(mine, times):
        words.append({'text': mw, 'start': round(t + max(0, st - a), 3), 'end': round(t + min(b, en) - a, 3)})
    rep.append(f'{i + 1:2d} {lid:10s} src {a:6.2f}-{b:6.2f} at {t:6.2f}s  {L["text"][:72]}')
    out.extend(seg); t += len(seg) / RATE

wav = os.path.join(E, '.voice.wav')
with wave.open(wav, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(out.tobytes())
subprocess.check_call([FFMPEG, '-v', 'error', '-y', '-i', wav, '-c:a', 'libmp3lame', '-b:a', '192k', os.path.join(E, 'voice.mp3')], env=env)
os.remove(wav)
json.dump({'source': f'{spec["src"]} ({mix}: {" ".join(ids)}), cut by scripts/vo-join.py', 'words': words, 'audio_duration_secs': round(t, 3)},
          open(os.path.join(E, 'words.json'), 'w', encoding='utf-8'), indent=1)
print('\n'.join(rep))
print(f'{mix}: {len(ids)} lines, {t:.2f}s -> {os.path.relpath(E, root)}/voice.mp3, words.json')
