#!/usr/bin/env python3
"""Hand-cut a talking-head take into the files th-cut.mjs writes: for a take whose restarts th-cut stitches wrongly
(words joined from different attempts), or when you pick each line's best attempt yourself from the speech map.

  python3 scripts/th-handcut.py <edit-dir> <take.mp4> a-b [a-b ...] [--pre 0.12] [--post 0.2]
  python3 scripts/th-handcut.py <edit-dir> --retime     only redo words.json for a th-cut edit (its word
                                                                  times come from the raw take and drift at piece starts)

Each a-b is a stretch of speech in the take (seconds, from the sound level), widened by --pre/--post and snapped to
the 30 fps grid. Writes pieces.json, cuts.json, voice.mp3 and voice-19lufs.mp3 (broll-level), then transcribes the
finished cut with the local whisper (th-transcribe, chunked at pauses) and writes words.json with the script's
spelling where the words match (the script is the edit's takes.json script).
"""
import sys as _sy; [_x.reconfigure(encoding='utf-8', errors='replace') for _x in (_sy.stdout, _sy.stderr) if hasattr(_x, 'reconfigure')]  # Windows consoles default to cp1252
import difflib, json, os, re, shutil, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import sys as _s, os as _o; _s.path.insert(0, _o.path.join(_o.path.dirname(_o.path.abspath(__file__)), 'lib')); from common import B, ENV, FFMPEG, FFPROBE, WHISPER; env = ENV
ENV = {**os.environ, 'DYLD_LIBRARY_PATH': B}
FPS, FADE = 30, 0.012

args = sys.argv[1:]
pre, post = 0.12, 0.2
if '--pre' in args: i = args.index('--pre'); pre = float(args[i + 1]); del args[i:i + 2]
if '--post' in args: i = args.index('--post'); post = float(args[i + 1]); del args[i:i + 2]
RETIME = '--retime' in args
if RETIME: args.remove('--retime')
edit = os.path.abspath(args[0])
take, spans = (args[1], args[2:]) if not RETIME else (None, [])
snap = lambda x: round(x * FPS) / FPS
folder = os.path.basename(edit)

segs, at = [], 0.0
if RETIME: at = json.load(open(os.path.join(edit, 'words.json'), encoding='utf-8'))['audio_duration_secs']
for s in spans:
    a, b = map(float, s.split('-'))
    a, b = snap(max(0, a - pre)), snap(b + post)
    segs.append({'take': 0, 'file': take, 'a': a, 'b': b, 'at': round(at, 4), 'major': True})
    at += b - a
if not RETIME:
  probe = json.loads(subprocess.run([FFPROBE, '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json',
                                   os.path.join(ROOT, take)], env=ENV, capture_output=True, encoding='utf-8', errors='replace').stdout)['streams'][0]
  json.dump({'takes': [{'file': take, 'hdr': False, 'width': probe['width'], 'height': probe['height']}], 'pieces': segs},
          open(os.path.join(edit, 'pieces.json'), 'w', encoding='utf-8'), indent=1)
  json.dump([s['at'] for s in segs[1:]], open(os.path.join(edit, 'cuts.json'), 'w', encoding='utf-8'))

  fc = ''.join(f"[0:a]atrim=start={s['a']:.4f}:end={s['b']:.4f},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=mono,"
             f"volume='if(lt(t,{FADE}),t/{FADE},if(gt(t,{s['b'] - s['a']:.4f}-{FADE}),max(0,({s['b'] - s['a']:.4f}-t)/{FADE}),1))':eval=frame[a{i}];"
             for i, s in enumerate(segs)) + ''.join(f'[a{i}]' for i in range(len(segs))) + f'concat=n={len(segs)}:v=0:a=1[a]'
  subprocess.run([FFMPEG, '-hide_banner', '-v', 'error', '-y', '-i', os.path.join(ROOT, take), '-filter_complex', fc, '-map', '[a]',
                '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '192k', os.path.join(edit, 'voice.mp3')], env=ENV, check=True)
  print(subprocess.run(['node', 'scripts/broll-level.mjs', folder, '--edits', os.path.relpath(os.path.dirname(edit), ROOT)], cwd=ROOT,
                     capture_output=True, encoding='utf-8', errors='replace').stdout.strip())

# words: transcribe the finished cut, then take the script's spelling where the words line up
heardFile = os.path.join(edit, 'words-heard.json')
subprocess.run(['node', 'scripts/th-transcribe.mjs', os.path.join(edit, 'voice.mp3'), heardFile], cwd=ROOT, env={**os.environ, 'TH_PROMPT': os.environ.get('TH_PROMPT', '')},
               capture_output=True, encoding='utf-8', errors='replace')
heard = [w for w in json.load(open(heardFile, encoding='utf-8'))['words'] if re.sub(r'[^a-z0-9]', '', w['text'].lower())]
cfg = json.load(open(os.path.join(edit, 'takes.json'), encoding='utf-8'))
data = json.load(open(os.path.join(ROOT, cfg['script']['file']), encoding='utf-8'))
sc = next(s for s in data.get('videos', data.get('scripts', [])) if s.get('id', s.get('n')) == cfg['script'].get('id', cfg['script'].get('n')))
script = ' '.join(b.get('said', b.get('say', b.get('text', ''))) for b in sc.get('lines', sc.get('beats', []))).split()
norm = lambda t: re.sub(r'[^a-z0-9]', '', t.lower())
sm = difflib.SequenceMatcher(a=[norm(w['text']) for w in heard], b=[norm(t) for t in script], autojunk=False)
words = []
for op, i1, i2, j1, j2 in sm.get_opcodes():
    if op == 'equal' or (op == 'replace' and i2 - i1 == j2 - j1):
        words += [{'text': script[j1 + k], 'start': heard[i1 + k]['start'], 'end': heard[i1 + k]['end']} for k in range(i2 - i1)]
    elif op in ('replace', 'delete'):
        words += [{'text': w['text'], 'start': w['start'], 'end': w['end']} for w in heard[i1:i2]]
    if op in ('replace', 'insert', 'delete') and not (op == 'replace' and i2 - i1 == j2 - j1):
        print(f"  differs: heard {' '.join(w['text'] for w in heard[i1:i2])!r} / script {' '.join(script[j1:j2])!r}")
if RETIME and not os.path.exists(os.path.join(edit, 'words-th-cut.json')): shutil.copy(os.path.join(edit, 'words.json'), os.path.join(edit, 'words-th-cut.json'))
json.dump({'source': 'th-handcut.py (whisper on the cut)', 'audio_duration_secs': round(at, 3), 'words': words},
          open(os.path.join(edit, 'words.json'), 'w', encoding='utf-8'), indent=1)
if RETIME:
    print(f'{folder}: words re-timed on the cut ({len(words)} words, {at:.2f}s); the earlier words are in words-th-cut.json')
else:
    print(f'{folder}: {len(segs)} pieces, {at:.2f}s, {len(words)} words; cuts at', [round(s["at"], 2) for s in segs[1:]])
