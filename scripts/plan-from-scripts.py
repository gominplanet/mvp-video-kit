#!/usr/bin/env python3
"""Turn approved B-roll scripts into plan.json files and build them.

  python3 scripts/plan-from-scripts.py brands/<brand>/scripts/<batch>.json [A01 A03 ...] [--no-build]

For every B-roll video ("format": "broll") whose edit folder is set up ("folder" in the batch file, made with
scripts/edit-setup.mjs voice ...), it writes edits/<brand>/<folder>/plan.json from:
  - the lines and their shots (a line's "shot", or "shots" for several; "missing" lines need a stand-in first),
  - the brief's rules (bannedWords, mustSay, productFreeUntil, captionReplace from brands/<brand>/brief.md),
  - the video's "look" (font, grade, captions, titles, accents, cta...) and "plan" (any other plan setting),
  - its music bed (music/<brand>/music-<id>.mp3 if it exists; set "bedVolume" to change 0.18),
then runs broll-build and prints its report. A plan.json you edited by hand is kept as plan-hand.json when rewritten.
"""
import sys as _sy; [_x.reconfigure(encoding='utf-8', errors='replace') for _x in (_sy.stdout, _sy.stderr) if hasattr(_x, 'reconfigure')]  # Windows consoles default to cp1252
import json, os, re, subprocess, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
from common import ROOT, load_brief_rules

args = [a for a in sys.argv[1:] if not a.startswith('--')]
if not args:
    sys.exit(__doc__)
batch = json.load(open(args[0], encoding='utf-8'))
brand = batch.get('brand') or os.path.basename(os.path.dirname(os.path.dirname(os.path.abspath(args[0]))))
R = load_brief_rules(brand)
only = set(args[1:])
for v in batch['videos']:
    if (only and v['id'] not in only) or v.get('format', 'broll') != 'broll':
        continue
    folder = v.get('folder')
    d = os.path.join(ROOT, 'edits', brand, folder or '')
    if not folder or not os.path.exists(os.path.join(d, 'words.json')):
        print(f"{v['id']}: no edit folder with words.json yet (scripts/edit-setup.mjs voice ...; then set \"folder\" in the batch file)"); continue
    lines = []
    for l in v['lines']:
        if l.get('missing') and not (l.get('shot') or l.get('shots')):
            sys.exit(f"{v['id']}: \"{l.get('say')}\" has no shot yet ({l['missing']}): film it or pick a stand-in first")
        shots = l.get('shots') or [l['shot']]
        shots = [s if isinstance(s, dict) else {'clip': s} for s in shots]
        lines.append({'text': l.get('said') or l.get('say') or l.get('text'), 'shots': [{k: x for k, x in s.items() if k != 'note'} for s in shots]})
    plan = {'brand': brand, 'width': 1080, 'height': 1920, 'fps': 30, 'voice': 'voice-19lufs.mp3', 'tail': 0.8, 'captions': True,
            **({'captionReplace': R['spellings']} if isinstance(R.get('spellings'), dict) else {}),
            **{k: R[k] for k in ('bannedWords', 'mustSay', 'productFreeUntil') if k in R},
            **({'product': {'name': brand, 'words': R['productWords']}} if R.get('productWords') else {}),
            'lines': lines, 'look': v.get('look', {}), **v.get('plan', {})}
    bed = os.path.join('music', brand, f"music-{v['id'].lower()}.mp3")
    if os.path.exists(os.path.join(ROOT, bed)) and 'beds' not in plan:
        plan['beds'] = [{'file': bed, 'volume': v.get('bedVolume', 0.18), 'fadeOut': 0.8}]
    pf = os.path.join(d, 'plan.json')
    if os.path.exists(pf) and json.load(open(pf, encoding='utf-8')).get('_hand'):
        os.replace(pf, os.path.join(d, 'plan-hand.json'))
    json.dump(plan, open(pf, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    print(f"{v['id']}: wrote {os.path.relpath(pf, ROOT)}")
    if '--no-build' in sys.argv:
        continue
    index = next((os.path.relpath(os.path.join(dp, 'index.json'), ROOT) for dp, _, fs in os.walk(os.path.join(ROOT, 'footage', brand)) if dp.endswith('.index') and 'index.json' in fs), f'footage/{brand}/.index/index.json')
    r = subprocess.run(['node', 'scripts/broll-build.mjs', folder, '--edits', f'edits/{brand}', '--index', index], cwd=ROOT, capture_output=True, encoding='utf-8', errors='replace')
    print(r.stdout[-3000:] if r.returncode == 0 else r.stderr[-4000:])
