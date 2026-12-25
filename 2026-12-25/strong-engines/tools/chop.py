# python3 chop.py before after : is it a turbofan or a propeller?
# 1. beats: how much the loudness of a band swells at the turning of the fan (N1) and at twice that, in % ; steady 18 s, and the clip of the start at 22-26 s
# 2. tones of the fan above the noise beside them, measured as in 2026-12-24/sound-research/engine/bin/comb.py: windows of 1 s, dB averaged, median of 8 Hz to each side
import sys,numpy as np
R=48000
def load(n):return np.frombuffer(open(n+'.pcm','rb').read(),'<i2').reshape(-1,2).mean(1)/32768
def beat(x,lo,hi,f0,wide):
    X=np.fft.rfft(x);f=np.fft.rfftfreq(len(x),1/R);y=np.fft.irfft(np.where((f>=lo)&(f<hi),X,0),len(x));k=R//480;e=np.sqrt((y[:len(y)//k*k]**2).reshape(-1,k).mean(1))
    E=np.abs(np.fft.rfft((e/e.mean()-1)*np.hanning(len(e))))*4/len(e);g=np.fft.rfftfreq(len(e),1/480)
    return [E[(g>m*f0*(1-wide))&(g<m*f0*(1+wide))].max()*100 for m in(1,2)]
def tones(x,f0,sr=12000):
    X=np.fft.rfft(x);x=np.fft.irfft(X[:int(len(x)/R*sr/2)+1],int(len(x)/R*sr))
    n=sr;N=96000;w=np.hanning(n);L=np.mean([20*np.log10(np.abs(np.fft.rfft(x[i:i+n]*w,N))+1e-9) for i in range(0,len(x)-n+1,n//4)],0);fr=np.fft.rfftfreq(N,1/sr);o=[]
    for m in range(1,7):
        c=m*f0
        if c*1.02>sr/2-20:break
        i=np.flatnonzero((fr>c*.985)&(fr<c*1.015));i=i[L[i].argmax()];h=int(8/fr[1]);o.append(L[i]-np.median(L[i-h:i+h+1]))
    return o
for n,f in [(f'hold-%s-{s}-{p}',n1*.6427) for s,n1 in(("idle",20.1),("takeoff",84)) for p in("inside","outFront","outTail")]+[("%s-start",12.55)]:
    for t in sys.argv[1:]:
        x=load(n%t);st="start" in n
        if st:x=x[22*R:26*R]
        b=[beat(x,lo,hi,f,.05 if st else .02) for lo,hi in((400,1600),(1600,6000))]
        print(f"{n%t:32} N1 {f:4.1f} Hz  400-1600: {b[0][0]:4.1f} {b[0][1]:4.1f} %  1600-6000: {b[1][0]:4.1f} {b[1][1]:4.1f} %   fan x1.. "+" ".join(f"{v:4.1f}" for v in tones(x,f*18)))
