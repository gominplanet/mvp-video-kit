#!/usr/bin/env python3
"""Turn your own voiceover recordings into one clean voice file per video.

  python3 scripts/vo-split.py brands/<brand>/scripts.json voiceovers/<brand>/recording.m4a [more files...] [--show]

Record the way docs/recording-guide.md says: before each video say its slate, "Video one", "Video two"... (the number
in the video's id: A03 is "Video three"), then read the script straight through. If you stumble, pause and say the line
again: the LAST good attempt of every line is kept. One file per video works too (a slate is still best).

For each video it writes voiceovers/<brand>/<ID>-voice.mp3 and <ID>-words.json, cut only inside silences:
  - the slate and the air before the first line are dropped;
  - each script line's last good attempt is kept, in script order (earlier attempts and stumbles are dropped);
  - pauses between lines become 0.35 s after a sentence, 0.2 s otherwise; a pause inside a line over 0.6 s becomes 0.4 s.
It prints, per video, the lines it could not find (record those again) and the lines it found with a different wording
(the captions will follow what you said). --show prints the plan and writes nothing.
"""
import sys as _sy; [_x.reconfigure(encoding='utf-8', errors='replace') for _x in (_sy.stdout, _sy.stderr) if hasattr(_x, 'reconfigure')]  # Windows consoles default to cp1252
import array, json, os, re, subprocess, sys, tempfile, difflib
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
from common import ROOT, ff, pcm, levels, tok, toks, write_wav

RATE = 16000
NUM = {'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10, 'eleven': 11, 'twelve': 12,
       'thirteen': 13, 'fourteen': 14, 'fifteen': 15, 'sixteen': 16, 'seventeen': 17, 'eighteen': 18, 'nineteen': 19, 'twenty': 20}

args = [a for a in sys.argv[1:] if not a.startswith('--')]
SHOW = '--show' in sys.argv
if len(args) < 2:
    sys.exit(__doc__)
scripts = json.load(open(args[0], encoding='utf-8'))
brand = scripts.get('brand') or os.path.basename(os.path.dirname(os.path.abspath(args[0])))
videos = scripts['videos']
outdir = os.path.join(ROOT, 'voiceovers', brand)
os.makedirs(outdir, exist_ok=True)


def num_of(v, i):
    m = re.search(r'(\d+)\s*$', v['id'])
    return int(m.group(1)) if m else i + 1


by_num = {num_of(v, i): v for i, v in enumerate(videos)}
prompt = ' '.join(scripts.get('spellings', []) + [scripts.get('brandName', brand)])

# 1. Every recording: words, levels, slates ("video three").
segments = []   # (file, samples, words, start, end, video)
for f in args[1:]:
    print(f'listening to {f}...', flush=True)
    a = pcm(f, RATE)
    # chunked at real pauses: one whisper pass over a whole recording skips repeated attempts and drifts
    wj = os.path.join(tempfile.mkdtemp(), 'words.json')
    subprocess.run(['node', os.path.join(ROOT, 'scripts', 'th-transcribe.mjs'), f, wj], check=True, env={**os.environ, 'TH_PROMPT': prompt}, stdout=subprocess.DEVNULL)
    W = [w for w in json.load(open(wj, encoding='utf-8'))['words'] if w['text'].strip()]
    slates = []
    for i, w in enumerate(W[:-1]):
        if tok(w['text']) in ('video', 'take') and (tok(W[i + 1]['text']) in NUM or tok(W[i + 1]['text']).isdigit()):
            n = NUM.get(tok(W[i + 1]['text'])) or int(tok(W[i + 1]['text']))
            if n in by_num:
                slates.append((W[i + 1]['end'], n))
    if not slates:  # one file per video: match by file name, else by order
        m = re.search(r'(\d+)', os.path.basename(f))
        n = int(m.group(1)) if m and int(m.group(1)) in by_num else None
        if n is None:
            sys.exit(f'{f}: no slate ("Video one"...) heard and no video number in the file name')
        slates = [(0.0, n)]
    for k, (t0, n) in enumerate(slates):
        t1 = slates[k + 1][0] - 1.2 if k + 1 < len(slates) else len(a) / RATE
        segments.append((f, a, [w for w in W if t0 <= w['start'] < t1], t0, t1, by_num[n]))

# 2. Per video: the last good attempt of each line.
WORDNUM = {str(v): k for k, v in NUM.items()}


def norm(ts):
    return [WORDNUM.get(t, t) for t in ts]


def ratio(x, y):
    return difflib.SequenceMatcher(a=norm(x), b=norm(y), autojunk=False).ratio()


def attempts(cands):
    """Group overlapping matching windows into attempts; each attempt is represented by its best window."""
    groups = []
    for c in sorted(cands):
        if groups and c[0] < groups[-1][-1][1] - 1:
            groups[-1].append(c)
        else:
            groups.append([c])
    # best ratio; on a tie the window that starts first and is shortest (no stray words)
    return [max(g, key=lambda c: (round(c[2], 3), -c[0], -(c[1] - c[0]))) for g in groups]


def quiet_point(db, t, lo, hi):
    """The quietest 10 ms frame between lo and hi seconds, nearest t."""
    i0, i1 = max(0, int(lo * 100)), min(len(db) - 1, int(hi * 100))
    if i1 <= i0:
        return t
    m = min(db[i0:i1 + 1])
    best = min((i for i in range(i0, i1 + 1) if db[i] <= m + 3), key=lambda i: abs(i / 100 - t))
    return best / 100


report = {}
for f, a, W, t0, t1, v in segments:
    db = levels(a, RATE)
    heard = [tok(w['text']) for w in W]
    picks, missing, reworded = [], [], []
    def matches(want, after):
        """Every window of the heard words that matches a line well, after word index `after`."""
        out = []
        for st in range(after + 1, len(W)):
            for L in {max(1, len(want) - 1), len(want), len(want) + 1, len(want) + 2}:
                if st + L <= len(W):
                    r = ratio(heard[st:st + L], want)
                    if r >= 0.75:
                        out.append((st, st + L, r))
        return out
    lines = [(li, toks(l.get('say') or l.get('text', ''))) for li, l in enumerate(v['lines'])]
    lines = [(li, w) for li, w in lines if w]
    for k, (li, want) in enumerate(lines):
        prev_end = picks[-1][1] if picks else -1
        cands = matches(want, prev_end)
        # the last good attempt, but before the last attempt of the next line (a phrase repeated later doesn't count)
        nxt = matches(lines[k + 1][1], prev_end) if k + 1 < len(lines) else []
        limit = max((c[0] for c in nxt), default=len(W))
        cands = [c for c in cands if c[0] < limit] or cands
        if not cands:
            missing.append(v['lines'][li].get('say') or v['lines'][li].get('text')); continue
        best = attempts(cands)[-1]
        said = ' '.join(w['text'] for w in W[best[0]:best[1]])
        if norm(toks(said)) != norm(want):
            reworded.append((v['lines'][li].get('say') or v['lines'][li].get('text'), said))
        picks.append((best[0], best[1] - 1, li, said))
    if not picks:
        report[v['id']] = {'missing': missing}; continue
    # kept stretches, cut in silence
    pieces = []
    for k, (s, e, li, said) in enumerate(picks):
        a_t, b_t = W[s]['start'], W[e]['end']
        lo = W[s - 1]['end'] if s > 0 else t0
        hi = W[e + 1]['start'] if e + 1 < len(W) else t1
        start = quiet_point(db, a_t - 0.08, max(lo, a_t - 0.5), a_t - 0.02)
        end = quiet_point(db, b_t + 0.12, b_t + 0.02, min(hi, b_t + 0.6))
        pieces.append([start, end, li, said])
    # shorten long pauses inside a line (find silent runs over 0.6 s)
    final = []
    for start, end, li, said in pieces:
        i, cur = int(start * 100), start
        while i < int(end * 100):
            if db[i] < min(db[int(start * 100):int(end * 100) + 1]) + 6:
                j = i
                while j < int(end * 100) and db[j] < min(db[int(start * 100):int(end * 100) + 1]) + 6:
                    j += 1
                if (j - i) / 100 > 0.6:
                    mid = (i + j) / 200
                    final.append([cur, mid - 0.2, li]); cur = mid + 0.2
                i = j
            else:
                i += 1
        final.append([cur, end, li])
    # join: a sentence end gets 0.35 s, a mid-sentence join 0.2 s (the piece edges already hold some air)
    out = array.array('h'); words = []; xf = int(0.012 * RATE)
    for k, (s, e, li) in enumerate(final):
        if k and final[k - 1][2] != li:
            prev = v['lines'][final[k - 1][2]]
            gap = 0.35 if re.search(r'[.!?]["”]?\s*$', prev.get('say') or prev.get('text', '')) else 0.2
            out.extend(array.array('h', [0] * int(gap * RATE * 0.5)))
        seg = a[int(s * RATE):int(e * RATE)]
        if out and len(seg) > xf:
            for i in range(xf):
                fr = i / xf; out[-xf + i] = int(out[-xf + i] * (1 - fr) + seg[i] * fr)
            seg = seg[xf:]
        t_at = len(out) / RATE
        for w in W:
            if s <= w['start'] and w['end'] <= e + 0.05:
                words.append({'text': w['text'], 'start': round(t_at + w['start'] - s, 3), 'end': round(t_at + w['end'] - s, 3)})
        out.extend(seg)
    out.extend(array.array('h', [0] * int(0.3 * RATE)))
    dur = len(out) / RATE
    report[v['id']] = {'seconds': round(dur, 2), 'lines': len(picks), 'missing': missing, 'reworded': [f'script: {x} | said: {y}' for x, y in reworded]}
    if SHOW:
        continue
    wav = os.path.join(outdir, f"{v['id']}-voice.wav")
    write_wav(out, RATE, wav)
    ff('-i', wav, '-c:a', 'libmp3lame', '-b:a', '192k', os.path.join(outdir, f"{v['id']}-voice.mp3"))
    os.remove(wav)
    json.dump({'source': 'vo-split (whisper, re-time with th-retime.py in the edit)', 'audio_duration_secs': round(dur, 3), 'words': words},
              open(os.path.join(outdir, f"{v['id']}-words.json"), 'w', encoding='utf-8'), indent=1)

print(json.dumps(report, indent=1, ensure_ascii=False))
todo = [k for k, r in report.items() if r.get('missing')]
if todo:
    print(f"\nRecord again: {', '.join(todo)} (lines listed under 'missing'). Videos not heard at all: {', '.join(v['id'] for v in videos if v['id'] not in report) or 'none'}")
