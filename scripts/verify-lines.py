#!/usr/bin/env python3
"""Hear each line of a finished render on its own and compare it with the script, then check every word had a caption.

  python3 scripts/verify-lines.py renders/<brand>/<ID>-<slug>.mp4 edits/<brand>/<folder>

Lines come from the edit's plan.json (B-roll ad) or the script named in takes.json (talking head). Whisper over a whole
video skips words; one short cut per line doesn't. "??" lines need a listen: a clipped word, a doubled word, a line
that runs into the next one. Also lists any word said while no caption is on screen.
"""
import sys as _sy; [_x.reconfigure(encoding='utf-8', errors='replace') for _x in (_sy.stdout, _sy.stderr) if hasattr(_x, 'reconfigure')]  # Windows consoles default to cp1252
import difflib, json, os, sys, tempfile
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
from common import ROOT, ff, whisper, toks, same_words

if len(sys.argv) < 3:
    sys.exit(__doc__)
video, d = sys.argv[1], sys.argv[2]
ws = json.load(open(os.path.join(d, 'words.json'), encoding='utf-8'))['words']
e = json.load(open(os.path.join(d, 'edit.json'), encoding='utf-8')); fps = e.get('fps', 30)
if os.path.exists(os.path.join(d, 'plan.json')):
    lines = [l['text'] for l in json.load(open(os.path.join(d, 'plan.json'), encoding='utf-8'))['lines']]
elif os.path.exists(os.path.join(d, 'takes.json')):
    cfg = json.load(open(os.path.join(d, 'takes.json'), encoding='utf-8')); data = json.load(open(os.path.join(ROOT, cfg['script']['file']), encoding='utf-8'))
    v = next(x for x in data.get('videos', data.get('scripts', [])) if x.get('id', x.get('n')) == cfg['script'].get('id', cfg['script'].get('n')))
    lines = [b.get('said') or b.get('say') or b.get('text') for b in v.get('lines', v.get('beats', []))]
else:  # sentences of words.json
    lines, cur = [], []
    for w in ws:
        cur.append(w['text'])
        if w['text'].rstrip('"”').endswith(('.', '!', '?')): lines.append(' '.join(cur)); cur = []
    if cur: lines.append(' '.join(cur))
# line -> its words in words.json, by alignment
heardT = [toks(w['text'])[0] if toks(w['text']) else '' for w in ws]
pos, bad = 0, 0
tmp = tempfile.mkdtemp()
for n, line in enumerate(lines):
    want = toks(line)
    sm = difflib.SequenceMatcher(a=heardT[pos:pos + len(want) + 8], b=want, autojunk=False)
    blocks = [b for b in sm.get_matching_blocks() if b.size]
    if not blocks:
        print(f'  ??  (not found in words.json)  script: {line}'); bad += 1; continue
    i0, i1 = pos + blocks[0].a, pos + blocks[-1].a + blocks[-1].size - 1
    pos = i1 + 1
    a, b = max(0, ws[i0]['start'] - 0.12), ws[i1]['end'] + 0.15
    f = os.path.join(tmp, f'{n}.wav')
    ff('-ss', f'{a:.3f}', '-t', f'{b - a:.3f}', '-i', video, '-ac', '1', '-ar', '16000', f)
    heard = whisper(f, words=False)
    ok = same_words(toks(heard), want)
    bad += not ok
    print(f"  {'ok' if ok else '??'}  {a:6.2f}-{b:6.2f}  script: {line}" + ('' if ok else f"\n{'':20}heard:  {heard}"))
caps = e.get('captions', [])
miss = [f"{w['text']}@{w['start']:.2f}" for w in ws if caps and not any(c['from'] <= round(w['start'] * fps) + 1 and c['to'] >= round(w['end'] * fps) - 1 for c in caps)]
print(f"\n{len(lines)} lines, {bad} to check by ear; words said with no caption on screen: {', '.join(miss) or 'none'}")
