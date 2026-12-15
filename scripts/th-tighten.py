#!/usr/bin/env python3
"""Tighten a talking-head cut: start every piece on the speaker's first sound, cut out every pause of --gap s or more, and keep
only a short breath at each cut: a face on screen half a second before
anyone talks reads as dead air.

  python3 scripts/th-tighten.py <edit-dir> [--gap 0.3] [--pre 0.04] [--post 0.08] [--end 0.45] [--min 0.45] [--save 0.25] [--prompt '']

Reads the loose cut (pieces.json, words.json; kept as pieces-loose.json, words-loose.json, voice-loose.mp3 on the
first run, and always read from there, so it can be run again with other settings). Inside each loose piece it finds
the speech from the take's sound level (islands above max(noise + 14 dB, peak - 30 dB), widened through the soft
start and fading end), splits at every pause of --gap s or more, and keeps each run of speech from --pre s before its
first sound to --post s after its last (--end after the very last word, so the ending breathes). A run shorter than
--min s is joined to its neighbour instead (no flash pieces), and a pause is cut only when that saves --save s or more. Writes pieces.json, cuts.json, voice.mp3 and
voice-19lufs.mp3, and words.json: the loose words moved onto the new cut, with each piece's first word starting on
its first sound (whisper pulls a chunk's first word into the pause before it).
"""
import sys as _sy; [_x.reconfigure(encoding='utf-8', errors='replace') for _x in (_sy.stdout, _sy.stderr) if hasattr(_x, 'reconfigure')]  # Windows consoles default to cp1252
import array, difflib, json, math, os, re, shutil, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import sys as _s, os as _o; _s.path.insert(0, _o.path.join(_o.path.dirname(_o.path.abspath(__file__)), 'lib')); from common import B, ENV, FFMPEG, FFPROBE, WHISPER; env = ENV
ENV = {**os.environ, 'DYLD_LIBRARY_PATH': B}
FPS, HOP, FADE = 30, 0.01, 0.012

args = sys.argv[1:]
opt = {'gap': 0.3, 'pre': 0.04, 'post': 0.08, 'end': 0.45, 'min': 0.45, 'save': 0.25}
prompt = ''
if '--prompt' in args: i = args.index('--prompt'); prompt = args[i + 1]; del args[i:i + 2]
for k in list(opt):
    if f'--{k}' in args: i = args.index(f'--{k}'); opt[k] = float(args[i + 1]); del args[i:i + 2]
edit = os.path.abspath(args[0]); folder = os.path.basename(edit)
P = lambda f: os.path.join(edit, f)
for a, b in (('pieces.json', 'pieces-loose.json'), ('words.json', 'words-loose.json'), ('voice.mp3', 'voice-loose.mp3')):
    if not os.path.exists(P(b)): shutil.copy(P(a), P(b))
loose = json.load(open(P('pieces-loose.json'), encoding='utf-8')); lw = json.load(open(P('words-loose.json'), encoding='utf-8'))
take = loose['takes'][0]['file']
assert all(p['take'] == 0 for p in loose['pieces']), 'one take only'

def level(f):
    raw = subprocess.run([FFMPEG, '-v', 'error', '-i', os.path.join(ROOT, f), '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', '-f', 'wav', '-'],
                         env=ENV, capture_output=True).stdout
    raw = raw[raw.find(b'data') + 8:]; a = array.array('h'); a.frombytes(raw[:len(raw) // 2 * 2]); n = int(16000 * HOP)
    return [10 * math.log10(sum(x * x for x in a[i:i + n]) / n + 1e-9) - 90.3 for i in range(0, len(a) - n, n)]

db = level(take)
srt = sorted(db); noise, peak = srt[len(srt) // 10], srt[int(len(srt) * 0.99)]
thr = max(noise + 14, peak - 30); soft = thr - 10

def runs(a, b):
    """Speech islands in take seconds [a, b) above thr, each with its edges widened while above the soft level
    (at most 0.08 s, never into the next island): [(start, end, soft start, soft end)]. Pauses are measured
    between the unwidened islands, so a fading word or handling noise can't bridge a real pause."""
    i0, i1 = int(a / HOP), min(len(db), int(b / HOP))
    isl, j = [], i0
    while j < i1:
        if db[j] > thr:
            k = j
            while k < i1 and db[k] > thr: k += 1
            if isl and j - isl[-1][1] < 12: isl[-1][1] = k
            else: isl.append([j, k])
            j = k
        else: j += 1
    isl = [x for x in isl if x[1] - x[0] >= 4]
    # a click or a thump on its own (under 0.12 s, a full pause from anything else) isn't speech
    G = round(opt['gap'] / HOP)
    isl = [x for q, x in enumerate(isl) if x[1] - x[0] >= 12 or
           (q and x[0] - isl[q - 1][1] < G) or (q + 1 < len(isl) and isl[q + 1][0] - x[1] < G)]
    out = []
    for q, (s0, e0) in enumerate(isl):
        lo = isl[q - 1][1] if q else i0
        hi = isl[q + 1][0] if q + 1 < len(isl) else i1
        s1, e1 = s0, e0
        while s1 - 1 > lo and db[s1 - 1] > soft and s1 > s0 - 8: s1 -= 1
        while e1 < hi and db[e1] > soft and e1 < e0 + 15: e1 += 1  # a word's fading end runs longer than its attack
        out.append((s0 * HOP, e0 * HOP, s1 * HOP, e1 * HOP))
    return out

snap = lambda t: round(t * FPS) / FPS
new = []  # (a, b, first sound) in take seconds
for pi, p in enumerate(loose['pieces']):
    r = runs(p['a'], p['b'])
    if not r: print(f"  loose piece {pi} ({p['a']:.2f}-{p['b']:.2f}) has no speech: kept whole"); new.append([p['a'], p['b'], p['a']]); continue
    # speech running into the loose piece's edge: a word that fades out just past it is let finish (the hand-picked
    # spans could be a little tight); a sound that keeps going past it, after a pause, is the start of the next
    # attempt (K51: "That's" clipped onto the end of "love it?") and is dropped, likewise the tail of the one before
    ia, ib = int(p['a'] / HOP), int(p['b'] / HOP)
    if r and r[-1][3] >= p['b'] - 0.02:
        k = ib
        while k < min(len(db), ib + 25) and db[k] > soft: k += 1
        if k < ib + 25: r[-1] = (r[-1][0], max(r[-1][1], k * HOP), r[-1][2], k * HOP); grow_end = k * HOP
        elif len(r) > 1 and r[-1][0] - r[-2][1] >= opt['gap']: print(f"  dropped {r[-1][0]:.2f}-{p['b']:.2f}: the next attempt starting"); r = r[:-1]
        else: print(f"  WARNING: speech runs on past {p['b']:.2f} with no pause before it: check by ear")
    if r and r[0][2] <= p['a'] + 0.02:
        k = ia
        while k > max(0, ia - 15) and db[k - 1] > soft: k -= 1
        if k > ia - 15: r[0] = (min(r[0][0], k * HOP), r[0][1], k * HOP, r[0][3])
        elif len(r) > 1 and r[1][0] - r[0][1] >= opt['gap']: print(f"  dropped {p['a']:.2f}-{r[0][1]:.2f}: the end of the attempt before"); r = r[1:]
        else: print(f"  WARNING: speech runs in before {p['a']:.2f} with no pause after it: check by ear")
    groups = [list(r[0])]
    for x in r[1:]:
        if x[0] - groups[-1][1] >= opt['gap']: groups.append(list(x))
        else: groups[-1][1], groups[-1][3] = x[1], x[3]
    # a run under --min s joins its neighbour across the shorter pause
    while len(groups) > 1:
        short = [q for q, g in enumerate(groups) if g[1] - g[0] + opt['pre'] + opt['post'] < opt['min']]
        if not short: break
        q = short[0]
        left = groups[q][0] - groups[q - 1][1] if q > 0 else 1e9
        right = groups[q + 1][0] - groups[q][1] if q + 1 < len(groups) else 1e9
        m = q - 1 if left <= right else q
        groups[m:m + 2] = [[groups[m][0], groups[m + 1][1], groups[m][2], groups[m + 1][3]]]
    # a cut that would save under --save s isn't worth a jump cut: keep that pause
    q = 1
    while q < len(groups):
        cut_out = (groups[q][2] - opt['pre']) - (groups[q - 1][3] + opt['post'])
        if cut_out < opt['save']: groups[q - 1:q + 1] = [[groups[q - 1][0], groups[q][1], groups[q - 1][2], groups[q][3]]]
        else: q += 1
    last = pi == len(loose['pieces']) - 1
    for q, (s, e, ss, se) in enumerate(groups):
        post = opt['end'] if last and q == len(groups) - 1 else opt['post']
        new.append([max(p['a'] - 0.15, snap(ss - opt['pre'])), min(p['b'] + 0.25, snap(se + post)), ss])

segs, at = [], 0.0
for a, b, s in new:
    segs.append({'take': 0, 'file': take, 'a': round(a, 4), 'b': round(b, 4), 'at': round(at, 4), 'major': True, 'sound': round(s, 3)})
    at += b - a
json.dump({**loose, 'pieces': segs}, open(P('pieces.json'), 'w', encoding='utf-8'), indent=1)
json.dump([s['at'] for s in segs[1:]], open(P('cuts.json'), 'w', encoding='utf-8'))

fc = ''.join(f"[0:a]atrim=start={s['a']:.4f}:end={s['b']:.4f},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=mono,"
             f"volume='if(lt(t,{FADE}),t/{FADE},if(gt(t,{s['b'] - s['a']:.4f}-{FADE}),max(0,({s['b'] - s['a']:.4f}-t)/{FADE}),1))':eval=frame[a{i}];"
             for i, s in enumerate(segs)) + ''.join(f'[a{i}]' for i in range(len(segs))) + f'concat=n={len(segs)}:v=0:a=1[a]'
subprocess.run([FFMPEG, '-hide_banner', '-v', 'error', '-y', '-i', os.path.join(ROOT, take), '-filter_complex', fc, '-map', '[a]',
                '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '192k', P('voice.mp3')], env=ENV, check=True)
lv = subprocess.run(['node', 'scripts/broll-level.mjs', folder, '--edits', os.path.relpath(os.path.dirname(edit), ROOT)], cwd=ROOT, capture_output=True, encoding='utf-8', errors='replace')
if lv.returncode: sys.exit(lv.stderr)

# words: loose cut -> take -> tight cut; a word that falls in a removed pause moves to the nearest kept edge
def to_take(t):
    k = max(i for i, p in enumerate(loose['pieces']) if p['at'] <= t + 1e-6)
    p = loose['pieces'][k]; return p['a'] + (t - p['at'])
def to_new(tt):
    for s in segs:
        if s['a'] - 1e-6 <= tt <= s['b'] + 1e-6: return s['at'] + (tt - s['a'])
    nxt = [s for s in segs if s['a'] > tt]
    if nxt: return nxt[0]['at']
    return segs[-1]['at'] + segs[-1]['b'] - segs[-1]['a']
words = []
for w in lw['words']:
    a, b = to_new(to_take(w['start'])), to_new(to_take(w['end']))
    words.append({**w, 'start': round(a, 3), 'end': round(max(b, a + 0.08), 3)})
# whisper on the tight cut, lined up with those words: where they match, whisper's times win (the loose cut's times are
# off around the pauses that were cut out, where whisper's chunks started)
heardFile = P('words-heard-tight.json')
subprocess.run(['node', 'scripts/th-transcribe.mjs', P('voice.mp3'), heardFile], cwd=ROOT, env={**os.environ, 'TH_PROMPT': prompt}, capture_output=True, encoding='utf-8', errors='replace')
norm = lambda t: re.sub(r'[^a-z0-9]', '', t.lower())
heard = [w for w in json.load(open(heardFile, encoding='utf-8'))['words'] if norm(w['text'])]
sm = difflib.SequenceMatcher(a=[norm(w['text']) for w in heard], b=[norm(w['text']) for w in words], autojunk=False)
matched = 0
for op, i1, i2, j1, j2 in sm.get_opcodes():
    if op == 'equal' or (op == 'replace' and i2 - i1 == j2 - j1):
        for k in range(j2 - j1): words[j1 + k]['start'], words[j1 + k]['end'] = heard[i1 + k]['start'], heard[i1 + k]['end']; matched += 1
    elif op == 'replace':  # "Carry On" / "Carry-On", "50 millimeters" / "50mm": share whisper's span
        a, b = heard[i1]['start'], heard[i2 - 1]['end']; step = (b - a) / (j2 - j1)
        for k in range(j2 - j1): words[j1 + k]['start'], words[j1 + k]['end'] = round(a + k * step, 3), round(a + (k + 1) * step, 3)
    if op not in ('equal', 'replace') or (op == 'replace' and i2 - i1 != j2 - j1): print(f"  whisper differs: heard {' '.join(w['text'] for w in heard[i1:i2])!r} / words {' '.join(w['text'] for w in words[j1:j2])!r}")
# each piece's first word starts on its first sound
for s in segs:
    on = s['at'] + (s['sound'] - s['a'])
    nxt = s['at'] + (s['b'] - s['a'])
    inside = [w for w in words if s['at'] - 0.25 <= w['start'] < nxt - 1e-6]
    if inside and abs(inside[0]['start'] - on) < 0.3 and inside[0]['start'] < on: inside[0]['start'] = round(on, 3)
for i in range(1, len(words)):
    if words[i]['start'] < words[i - 1]['start'] + 0.04: words[i]['start'] = round(words[i - 1]['start'] + 0.04, 3)
# whisper gives a chunk's first words one shared start: spread them up to the next word
i = 0
while i < len(words):
    j = i
    while j + 1 < len(words) and words[j + 1]['start'] - words[i]['start'] < 0.05 * (j + 2 - i): j += 1
    if j > i and j + 1 < len(words):
        a, b = words[i]['start'], words[j + 1]['start']; step = (b - a) / (j - i + 1)
        for k in range(i, j + 1): words[k]['start'] = round(a + (k - i) * step, 3)
    i = j + 1
for i, w in enumerate(words):
    nx = words[i + 1]['start'] if i + 1 < len(words) else at
    w['end'] = round(min(max(w['end'], w['start'] + 0.08), max(nx, w['start'] + 0.08)), 3)
print(f'  words: {matched} of {len(words)} timed by whisper on the tight cut')
json.dump({**lw, 'source': lw.get('source', '') + ' + th-tighten.py', 'audio_duration_secs': round(at, 3), 'words': words}, open(P('words.json'), 'w', encoding='utf-8'), indent=1)

lp = loose['pieces']; loose_len = lp[-1]['at'] + lp[-1]['b'] - lp[-1]['a']
print(f"{folder}: {loose_len:.2f}s -> {at:.2f}s, {len(lp)} -> {len(segs)} pieces (gap {opt['gap']}, pre {opt['pre']}, post {opt['post']}); cuts at",
      [round(s['at'], 2) for s in segs[1:]])
