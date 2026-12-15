#!/usr/bin/env python3
"""Check a batch of scripts against the brand's brief, then write the scripts PDF, teleprompter text and recording sheet.

  python3 scripts/script-check.py brands/<brand>/scripts/<batch>.json            checks only
  python3 scripts/script-check.py brands/<brand>/scripts/<batch>.json --doc      checks, then writes the documents

The rules come from the ```json block in brands/<brand>/brief.md (written by /new-brand; see brands/_template/brief.md).
The batch file's shape is templates/scripts.json. Checks, per video:
  - banned words and claims (bannedWords), in what is said AND what is written on screen;
  - every required point (mustSay) said somewhere;
  - the hook: the first line fits in hookSeconds at the speaker's pace; the product named by nameWithinSeconds if set;
  - the length within lengthSeconds; the last line is one of the brand's CTA lines (ctaLines) if the brief gives them;
  - an offer whose end date has passed;
  - every line has a shot: a catalog clip ("clip": "<id>") or a "missing": "<what to film>" (listed for /shoot-plan);
  - no run of 5 words repeated from another video of this brand (this batch or an earlier one), and no ending reused.
Errors stop the documents; warnings are listed for you to judge.
"""
import sys as _sy; [_x.reconfigure(encoding='utf-8', errors='replace') for _x in (_sy.stdout, _sy.stderr) if hasattr(_x, 'reconfigure')]  # Windows consoles default to cp1252
import datetime, glob, json, os, re, subprocess, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
from common import ROOT, load_brief_rules, toks

args = [a for a in sys.argv[1:] if not a.startswith('--')]
if not args:
    sys.exit(__doc__)
path = os.path.abspath(args[0])
batch = json.load(open(path, encoding='utf-8'))
brand = batch.get('brand') or os.path.basename(os.path.dirname(os.path.dirname(path)))
R = load_brief_rules(brand)
if not R:
    print(f'warning: no ```json rules block in brands/{brand}/brief.md: only the general checks run')
name = R.get('brandName', brand)
WPS = R.get('wordsPerSecond', 2.6)            # a natural read; AI voices run about 2.9
HOOK = R.get('hookSeconds', 3.5)
LEN = R.get('lengthSeconds', [20, 60])
errors, warnings = [], []


def rx(b):
    if b.startswith('/') and b.rfind('/') > 0:
        return re.compile(b[1:b.rfind('/')], re.I)
    return re.compile(r'\b' + re.escape(b) + r'\b', re.I)


BANNED = [(b, rx(b)) for b in R.get('bannedWords', [])]
catalog = {}
for f in glob.glob(os.path.join(ROOT, 'footage', brand, 'catalog.json')) + glob.glob(os.path.join(ROOT, 'footage', brand, '*', 'catalog.json')):
    catalog.update(json.load(open(f, encoding='utf-8')))
index_ids = set()
for f in glob.glob(os.path.join(ROOT, 'footage', brand, '**', '.index', 'index.json'), recursive=True):
    index_ids |= {c['id'] for c in json.load(open(f, encoding='utf-8'))['clips']}


def said(line):
    return line.get('say') or line.get('text') or ''


def screen_texts(v):
    out = [v.get('hook_screen', '')] + [l.get('screen', '') for l in v['lines']] + [v.get('end_card', '')]
    return [t for t in out if t]


# earlier scripts of this brand, for repeats and endings
others = []
for f in glob.glob(os.path.join(ROOT, 'brands', brand, 'scripts', '*.json')):
    if os.path.abspath(f) == path:
        continue
    for v in json.load(open(f, encoding='utf-8')).get('videos', []):
        others.append((f'{os.path.basename(f)}:{v["id"]}', v))
grams = {}
def five(text):
    t = toks(text)
    return {' '.join(t[i:i + 5]) for i in range(len(t) - 4)}
for key, v in others:
    for g in five(' '.join(said(l) for l in v['lines'])):
        grams.setdefault(g, key)
endings = {toks(said(v['lines'][-1])) and ' '.join(toks(said(v['lines'][-1]))): k for k, v in others if v.get('lines')}

missing_shots = []
today = datetime.date.today()
off = R.get('offer') or {}
if off.get('ends'):
    try:
        if datetime.date.fromisoformat(off['ends']) < today:
            errors.append(f"the brief's offer ({off.get('text', '')}) ended on {off['ends']}: update brief.md before writing sale lines")
    except ValueError:
        pass

summary = []
for v in batch['videos']:
    vid = v['id']; E = lambda m: errors.append(f'{vid}: {m}'); Wn = lambda m: warnings.append(f'{vid}: {m}')
    lines = v.get('lines', [])
    if not lines:
        E('no lines'); continue
    text = ' '.join(said(l) for l in lines)
    nwords = len(toks(text)); secs = nwords / WPS
    summary.append(f"{vid} {v.get('title', '')}: {nwords} words, about {secs:.0f}s, voice: {v.get('speaker', '?')}")
    hook_s = len(toks(said(lines[0]))) / WPS
    if hook_s > HOOK + 0.5:
        E(f'the hook line takes about {hook_s:.1f}s: keep it under {HOOK}s ("{said(lines[0])}")')
    if not (LEN[0] <= secs <= LEN[1]):
        (E if secs > LEN[1] + 3 or secs < LEN[0] - 3 else Wn)(f'about {secs:.0f}s; the brief wants {LEN[0]}-{LEN[1]}s')
    for b, r in BANNED:
        for t in [text] + screen_texts(v):
            m = r.search(t)
            if m:
                E(f'banned by the brief: "{m.group(0)}" in "{t[:70]}"')
    for m in R.get('mustSay', []):
        if not any(' '.join(toks(x)) in ' '.join(toks(text)) for x in m.get('any', [m['name']])):
            E(f'never says "{m["name"]}" (required by the brief)')
    pw = [w.lower() for w in R.get('productWords', [])]
    if R.get('nameWithinSeconds') and pw:
        first = next((i for i, w in enumerate(toks(text)) if w in pw), None)
        if first is None or first / WPS > R['nameWithinSeconds']:
            E(f'the product is not named in the first {R["nameWithinSeconds"]}s')
    if R.get('productFreeUntil') and pw:
        first = next((i for i, w in enumerate(toks(text)) if w in pw), None)
        if first is not None and first / WPS < R['productFreeUntil']:
            E(f'names the product at about {first / WPS:.0f}s; the brief says not before {R["productFreeUntil"]}s')
    cta = R.get('ctaLines')
    if cta and not any(c.lower().strip('. ') in said(lines[-1]).lower() for c in cta):
        Wn(f'the last line isn\'t one of the brief\'s CTA lines ({" / ".join(cta)})')
    end = ' '.join(toks(said(lines[-1])))
    if end in endings:
        E(f'the last line repeats the ending of {endings[end]}: every video ends its own way')
    endings.setdefault(end, vid)
    for g in five(text):
        if g in grams and grams[g] != vid:
            Wn(f'repeats "{g}" from {grams[g]}')
    for g in five(text):
        grams.setdefault(g, vid)
    for i, l in enumerate(lines):
        sh = l.get('shot') or {}
        if isinstance(sh, str):
            sh = {'clip': sh.split()[0]}
        if l.get('missing') or sh.get('missing'):
            missing_shots.append((vid, i + 1, said(l), l.get('missing') or sh.get('missing')))
        elif not sh.get('clip'):
            E(f'line {i + 1} has no shot ("{said(l)[:50]}"): pick a catalog clip or write "missing": "<what to film>"')
        elif index_ids and sh['clip'] not in index_ids:
            E(f'line {i + 1}: clip "{sh["clip"]}" is not in the footage index')
        elif catalog and sh['clip'] not in catalog:
            Wn(f'line {i + 1}: clip "{sh["clip"]}" has no catalog notes')

print('\n'.join(summary))
if missing_shots:
    print(f'\n{len(missing_shots)} lines need a shot we don\'t have (run /shoot-plan):')
    for vid, n, s, what in missing_shots:
        print(f'  {vid} line {n}: {what}   ("{s[:60]}")')
if warnings:
    print('\nWARNINGS (judge each one):\n  ' + '\n  '.join(warnings))
if errors:
    print('\nERRORS (fix before anything is voiced):\n  ' + '\n  '.join(errors))
    sys.exit(2)
print('\nall checks passed')
if '--doc' not in sys.argv:
    sys.exit(0)

# ---- documents ----
bname = os.path.splitext(os.path.basename(path))[0]
outdir = os.path.join(ROOT, 'brands', brand, 'scripts')
tdir = os.path.join(ROOT, 'brands', brand, 'teleprompter', bname); os.makedirs(tdir, exist_ok=True)
record = batch.get('voice') == 'record'
md = [f'# {name}: {batch.get("title", bname)}', '', f'{len(batch["videos"])} videos. Generated {today.isoformat()} by scripts/script-check.py. '
      'Approve these before any voice or music is made.', '']
if record:
    md += ['## How to record', '', 'For each video: say its slate first ("Video one"), wait a second, then read the script straight through. '
           'If you stumble, pause and say the whole line again: the last good attempt of each line is kept. '
           'Quiet room, phone 15-20 cm from your mouth, no music or TV. Drop the files in `voiceovers/' + brand + '/`. '
           'Then tell Claude: "my recordings are in".', '']
num = lambda v, i: (re.search(r'(\d+)\s*$', v['id']) or [None, i + 1])[1]
tele_all = []
for i, v in enumerate(batch['videos']):
    n = int(num(v, i))
    md += [f'## {v["id"]} · {v.get("title", "")}', '', f'**Angle:** {v.get("angle", "")}  ', f'**Voice:** {v.get("speaker", "")}  ',
           f'**On-screen hook:** {v.get("hook_screen", "")}', '', '| # | Said | Shot | On screen |', '|---|---|---|---|']
    for k, l in enumerate(v['lines']):
        sh = l.get('shot') or {}
        sh_txt = l.get('missing') and f'**TO FILM:** {l["missing"]}' or (sh if isinstance(sh, str) else f'{sh.get("clip", "")} {sh.get("in", "")}'.strip() + (f' ({sh["note"]})' if sh.get('note') else ''))
        who = f'**{l["speaker"]}:** ' if l.get('speaker') and l.get('speaker') != v.get('speaker') else ''
        md.append(f'| {k + 1} | {who}{said(l)} | {sh_txt} | {l.get("screen", "")} |')
    if v.get('look'):
        md += ['', f'**Look:** ' + ', '.join(f'{a} {b}' for a, b in v['look'].items() if isinstance(b, (str, int, float)))]
    md += ['']
    tp = f'Video {n}.\n\n' + '\n\n'.join(said(l) for l in v['lines']) + '\n'
    open(os.path.join(tdir, f'{v["id"]}.txt'), 'w', encoding='utf-8').write(tp)
    tele_all.append(tp)
if missing_shots:
    md += ['## Shots to film', '', '| Video | Line | What to film |', '|---|---|---|'] + [f'| {a} | {b} | {d} |' for a, b, c, d in missing_shots] + ['']
mdf = os.path.join(outdir, f'{bname}.md')
open(mdf, 'w', encoding='utf-8').write('\n'.join(md))
open(os.path.join(ROOT, 'brands', brand, 'teleprompter', f'{bname}.txt'), 'w', encoding='utf-8').write('\n\n'.join(tele_all))
subprocess.run([sys.executable, os.path.join(ROOT, 'scripts', 'doc-pdf.py'), mdf], check=True)
print(f'wrote {os.path.relpath(mdf[:-3] + ".pdf", ROOT)} and the teleprompter text in {os.path.relpath(tdir, ROOT)}/')
