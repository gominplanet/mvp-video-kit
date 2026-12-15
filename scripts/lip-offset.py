"""Lip-sync check. A/V offset from lip closures (p, b, m): while the lips are shut the sound is quiet, and it jumps when they part.
For each candidate offset d, score = sound level during the visual closures (shifted by d) minus the level just after
each visual release (shifted by d). The most negative score is the offset. + d = the sound comes later than the lips.
  scripts/.bin/lip-landmarks <video> > lips.txt  (build: swiftc -O scripts/lip-landmarks.swift -o scripts/.bin/lip-landmarks)
  python3 scripts/lip-offset.py lips.txt <video> [from-to ...]   (env TH=0.038 MAXF=14; EACH=1 lists every closure)
Run it with 2-3 TH values: a true offset stays put, a syllable-rhythm alias (about +-130 ms) moves around. 0 should be the valley."""
import sys as _sy; [_x.reconfigure(encoding='utf-8', errors='replace') for _x in (_sy.stdout, _sy.stderr) if hasattr(_x, 'reconfigure')]  # Windows consoles default to cp1252
import sys, subprocess, os, wave, array, math
import sys as _s, os as _o; _s.path.insert(0, _o.path.join(_o.path.dirname(_o.path.abspath(__file__)), 'lib')); from common import B, ENV, FFMPEG, FFPROBE, WHISPER; env = ENV
lips=[tuple(map(float,l.split())) for l in open(sys.argv[1], encoding='utf-8')]
media=sys.argv[2]; ranges=[tuple(map(float,r.split('-'))) for r in sys.argv[3:]] or [(0,1e9)]
SR=8000; import tempfile; tmp=os.path.join(tempfile.mkdtemp(),'cl.wav')
subprocess.run([FFMPEG,'-v','error','-y','-i',media,'-vn','-ac','1','-ar',str(SR),'-c:a','pcm_s16le',tmp],env=ENV,check=True)
w=wave.open(tmp); a=array.array('h',w.readframes(w.getnframes()))
hop=40; Lv=[20*math.log10(math.sqrt(sum(x*x for x in a[i:i+80])/80)+1) for i in range(0,len(a)-80,hop)]  # 10 ms windows, 5 ms hop
def lev(t0,t1):
    i0=max(0,int((t0-0.005)/0.005)); i1=max(i0+1,int((t1-0.005)/0.005))
    s=Lv[i0:i1]; return sum(s)/len(s) if s else None
fr=[(t,g) for t,g,o,f in lips if g>=0 and f>0.05]
TH=float(os.environ.get("TH","0.028")); MAXF=int(os.environ.get("MAXF","8"))
ev=[]
i=1
while i<len(fr)-1:
    t,g=fr[i]
    if g<TH and fr[i-1][1]>=TH:
        j=i
        while j<len(fr) and fr[j][1]<TH: j+=1
        if j<len(fr) and 2<=j-i<=MAXF and fr[j][0]-fr[i][0]<MAXF/55:
            before=max(x[1] for x in fr[max(0,i-6):i]); after=max(x[1] for x in fr[j:j+6])
            if before>0.045 and after>0.045 and any(r0<=t<=r1 for r0,r1 in ranges):
                ev.append((fr[i][0], fr[j][0]))   # closure start, release
        i=j
    else: i+=1
print(f'{os.path.basename(media)}: {len(ev)} lip closures')
res=[]
for d in range(-300,301,5):
    D=d/1000; sc=[]
    for c0,r in ev:
        q=lev(c0+D+0.01, r+D-0.005); l=lev(r+D+0.005, r+D+0.065)
        if q is not None and l is not None: sc.append(q-l)
    res.append((sum(sc)/len(sc),d))
res.sort()
print('  best offset', res[0][1], 'ms  score', round(res[0][0],2), '| next:', [(d,round(s,2)) for s,d in res[1:6]])
z=dict((d,s) for s,d in res); print('  score at -150/-100/-50/0/+50/+100/+150:', [round(z[x],2) for x in (-150,-100,-50,0,50,100,150)])
if os.environ.get('EACH'):
    for c0,r in ev:
        rr=[]
        for d in range(-300,301,5):
            D=d/1000; q=lev(c0+D+0.01, r+D-0.005); l=lev(r+D+0.005, r+D+0.065)
            if q is not None and l is not None: rr.append((q-l,d))
        rr.sort(); print(f'  closure {c0:7.3f}-{r:7.3f}: best {rr[0][1]:+4d} ms (contrast {rr[0][0]:6.1f} dB; at 0: {dict((d,s) for s,d in rr)[0]:6.1f})')
