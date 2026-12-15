#!/usr/bin/env python3
# Dropped-word scan: whisper's transcript of a long take drops words, and the captions then miss them. This listens to the
# edit's voice.mp3 again in overlapping 7 s windows, word by word, and lists words heard there that words.json lacks.
# Word-level mode scrambles word order a little, so some lines are noise: look for whole words or phrases that are really
# missing, confirm each with a short listen, then fix words.json (keeping the times in order) and rebuild.
# Run it on every talking head and every creator's own cut before rendering.
#   python3 scripts/th-dropscan.py edits/<brand>/<folder> [more folders]
import subprocess, os, json, re, sys, difflib
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
C=os.path.join(ROOT,'node_modules/@remotion/compositor-darwin-' + ('arm64' if __import__('os').uname().machine == 'arm64' else 'x64') + ''); env={**os.environ,'DYLD_LIBRARY_PATH':C}
import tempfile
T=tempfile.mkdtemp(prefix='th-dropscan-')
norm=lambda s: re.sub(r"[^a-z0-9']",'',s.lower())
for d in sys.argv[1:]:
    src=os.path.join(d,'voice.mp3')
    ours=json.load(open(f'{d}/words.json'))['words']
    dur=float(subprocess.run([f'{C}/ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',src],env=env,capture_output=True,text=True).stdout)
    heard=[]
    a=0.0
    while a < dur-0.5:
        w=f'{T}/w.wav'
        subprocess.run([f'{C}/ffmpeg','-v','error','-y','-ss',f'{a:.2f}','-t','7','-i',src,'-vn','-ar','16000','-ac','1','-c:a','pcm_s16le',w],env=env,check=True)
        r=subprocess.run([next(p for p in ['/opt/homebrew/bin/whisper-cli','/usr/local/bin/whisper-cli','whisper-cli'] if p=='whisper-cli' or os.path.exists(p)),'-m',os.path.join(ROOT,'models/ggml-large-v3-turbo.bin'),'-f',w,'-ml','1','-sow','-np'],capture_output=True,text=True)
        for l in r.stdout.splitlines():
            if ']' in l and l.split(']')[-1].strip():
                s=sum(float(x)*m for x,m in zip(l[1:13].split(':'),(3600,60,1)))
                t=a+s
                if 0.6 < s < 6.4 or (a==0 and s<=0.6) or (a+7>=dur and s>=6.4):  # keep the middle of each window
                    heard.append((t, l.split(']')[-1].strip()))
        a+=3.5
    heard.sort()
    # drop duplicates from overlapping windows (same word within 0.4 s)
    dd=[]
    for t,x in heard:
        if dd and norm(dd[-1][1])==norm(x) and t-dd[-1][0]<0.6: continue
        dd.append((t,x))
    A=[norm(w['text']) for w in ours]; B=[norm(x) for _,x in dd]
    sm=difflib.SequenceMatcher(None,A,B,autojunk=False)
    miss=[]
    for op,i1,i2,j1,j2 in sm.get_opcodes():
        if op in ('insert','replace') and j2>j1:
            got=' '.join(x for _,x in dd[j1:j2]); had=' '.join(w['text'] for w in ours[i1:i2])
            miss.append(f"{dd[j1][0]:.1f}s heard '{got}'" + (f" / ours '{had}'" if had else ''))
    print(f"== {os.path.basename(d)[11:]}"); print('   ' + ('\n   '.join(miss) if miss else 'no differences'))
