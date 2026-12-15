"""Shared helpers for the kit's Python scripts: Remotion's bundled ffmpeg/ffprobe, the local whisper, sound as numbers."""
import array, json, math, os, platform, re, shutil, subprocess, tempfile, wave

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WIN = os.name == 'nt'
EXE = '.exe' if WIN else ''
# npm installs only this computer's compositor: darwin-arm64, darwin-x64, win32-x64-msvc or linux-x64-gnu.
_rem = os.path.join(ROOT, 'node_modules', '@remotion')
_comps = sorted(d for d in (os.listdir(_rem) if os.path.isdir(_rem) else []) if d.startswith('compositor-')
                and os.path.exists(os.path.join(_rem, d, 'ffmpeg' + EXE)))
B = os.path.join(_rem, _comps[0] if _comps else 'compositor-' + ('win32-x64-msvc' if WIN else 'darwin-' + ('arm64' if platform.machine() == 'arm64' else 'x64')))
ENV = {**os.environ, 'DYLD_LIBRARY_PATH': B}
FFMPEG, FFPROBE = os.path.join(B, 'ffmpeg' + EXE), os.path.join(B, 'ffprobe' + EXE)
MODEL = os.path.join(ROOT, 'models', 'ggml-large-v3-turbo.bin')
# whisper.cpp: the copy setup.ps1 puts in tools/whisper (Windows), Homebrew's (Mac), or one on the PATH.
WHISPER = next((p for p in [os.path.join(ROOT, 'tools', 'whisper', 'whisper-cli' + EXE), '/opt/homebrew/bin/whisper-cli',
                            '/usr/local/bin/whisper-cli', shutil.which('whisper-cli') or ''] if p and os.path.exists(p)), None)


def ff(*args):
    subprocess.run([FFMPEG, '-nostdin', '-v', 'error', '-y', *args], env=ENV, check=True)


def duration(f):
    return float(subprocess.check_output([FFPROBE, '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], env=ENV))


def pcm(src, rate=16000):
    """Mono 16-bit samples of any audio or video file."""
    t = tempfile.mktemp(suffix='.wav')
    ff('-i', src, '-vn', '-ac', '1', '-ar', str(rate), '-c:a', 'pcm_s16le', t)
    with wave.open(t) as w:
        a = array.array('h', w.readframes(w.getnframes()))
    os.remove(t)
    return a


def write_wav(samples, rate, path):
    with wave.open(path, 'w') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(samples.tobytes())


def levels(a, rate=16000, hop_s=0.01):
    """dB level of every 10 ms frame."""
    hop = int(rate * hop_s)
    return [20 * math.log10(max(1, math.sqrt(sum(x * x for x in a[i:i + hop]) / hop))) for i in range(0, len(a) - hop + 1, hop)]


def run_whisper(args):
    """whisper-cli with these arguments. A failure is tried again, then on the CPU (-ng): whisper sometimes fails on
    the graphics chip of a virtual or busy machine. If all three fail, its own error is shown."""
    errs = []
    for extra in ([], [], ['-ng']):
        r = subprocess.run([WHISPER, *args, *extra], capture_output=True, encoding='utf-8', errors='replace')
        if r.returncode == 0:
            if errs: print(f'  (whisper needed {len(errs) + 1} tries)', file=__import__('sys').stderr)
            return r
        errs.append(f'exit {r.returncode}: ' + ' / '.join((r.stderr or r.stdout or '').strip().splitlines()[-3:]))
    raise SystemExit('whisper failed:\n  ' + '\n  '.join(errs))


def whisper(src, prompt='', words=True):
    """Whisper on a file: word list [{text, start, end}] (words=True) or plain text."""
    if not WHISPER or not os.path.exists(MODEL):
        raise SystemExit('whisper is not installed: run the installer again (setup.sh on a Mac, setup.cmd on Windows)')
    t = tempfile.mkdtemp()
    ff('-i', src, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', t + '/a.wav')
    if not words:
        r = run_whisper(['-m', MODEL, '-f', t + '/a.wav', '-nt', '-np', '-l', 'en', '--prompt', prompt])
        shutil.rmtree(t, ignore_errors=True)
        return r.stdout.strip().replace('\n', ' ')
    run_whisper(['-m', MODEL, '-f', t + '/a.wav', '-l', 'en', '-np', '-ml', '1', '-sow', '-ojf', '-of', t + '/w', '--prompt', prompt])
    out = []
    for s in json.load(open(t + '/w.json', encoding='utf-8'))['transcription']:
        raw = s['text']; txt = raw.strip()
        if not txt or re.fullmatch(r'\[.*\]', txt):
            continue
        a, b = s['offsets']['from'] / 1000, s['offsets']['to'] / 1000
        if out and not raw.startswith(' '):
            out[-1]['text'] += txt; out[-1]['end'] = b
        else:
            out.append({'text': txt, 'start': a, 'end': b})
    shutil.rmtree(t, ignore_errors=True)
    return out


def tok(t):
    return re.sub(r"[^a-z0-9']", '', t.lower().replace('’', "'"))


def toks(text):
    return [x for x in (tok(w) for w in re.sub(r'[-—–/]', ' ', text).split()) if x]


def load_brief_rules(brand):
    """The ```json rules block of brands/<brand>/brief.md (written by /new-brand)."""
    f = os.path.join(ROOT, 'brands', brand, 'brief.md')
    if not os.path.exists(f):
        return {}
    m = re.search(r'```json\s*\n(\{.*?\})\s*\n```', open(f, encoding='utf-8').read(), re.S)
    return json.loads(m.group(1)) if m else {}


NUMWORDS = {str(i): w for i, w in enumerate('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split())}
NUMWORDS.update({'30': 'thirty', '40': 'forty', '50': 'fifty', '60': 'sixty', '90': 'ninety', '100': 'hundred'})


def same_words(a, b):
    """Two token lists say the same thing (digits and number words count as equal)."""
    n = lambda ts: [NUMWORDS.get(t, t) for t in ts]
    return n(a) == n(b)
