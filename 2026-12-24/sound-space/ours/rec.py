import numpy as np,sys,os
from scipy import signal
import an
kb=(an.kb1,an.ka1);kc=(an.kb2,an.ka2)
def load(n):return np.stack([np.fromfile(f"rec-{n}-{i}.f32",dtype="<f4").astype(float) for i in (0,1)])
kw=lambda x:signal.lfilter(*kc,signal.lfilter(*kb,x,axis=1),axis=1)
L=lambda x:-.691+10*np.log10((x**2).mean(1).sum()+1e-20)
if __name__=="__main__":
    for n,s,e in [("s-idle-in","idle2","inside"),("s-idle-eng","idle2","outEngine/land"),("s-ext-front","ext","outFront/land"),("s-packs-tail","packs","outTail/land"),("s-L1-in","idle2_L1","inside")]:
        x=kw(load(n))[:,96000:];m=an.measure(an.G["states"][s][e]);print(n,"browser",round(L(x),1),"R-L",round(10*np.log10((x[1]**2).mean()/(x[0]**2).mean()),1),"| computed",round(m["lufs"],1),round(m["bal"],1))
    for n in ["t-idle","t-ext"]:
        r=load(n);x=kw(r);print(n)
        for at in (3,6,9):
            print(at,[f"{t:+.1f}s {L(x[:,int((at+t)*48000):int((at+t+.1)*48000)]):.1f} ({10*np.log10((x[1,int((at+t)*48000):int((at+t+.1)*48000)]**2).mean()/(x[0,int((at+t)*48000):int((at+t+.1)*48000)]**2).mean()):+.1f})" for t in (-.3,-.2,-.1,0,.1,.2,.3,.4,.5,.6,.8,1,1.3)])
            # click search: energy above 8 kHz in 2 ms steps near the change against the rest
            hp=signal.sosfilt(signal.butter(4,9000,"hp",fs=48000,output="sos"),r,axis=1);e=lambda a,b:np.abs(hp[:,int(a*48000):int(b*48000)]).max()
            print("   HF peak before/at/after",*(round(20*np.log10(v),1) for v in (e(at-.8,at-.05),e(at-.02,at+.6),e(at+.9,at+1.7))))
    for n in sys.argv[1:] or ["l-eng","l-near","l-in"]:
        a,b=load(n+"-d"),load(n+"-l");c=signal.correlate(b[0,200000:260000],a[0,200000:259000],"valid");lag=int(np.argmax(c));print(n,"lag",lag)
        best=max(range(0,1200),key=lambda d:(a[0,200000:210000]*b[0,200000+d:210000+d]).sum())
        N=960;g=[]
        for i in range(48000,a.shape[1]-best-N,N):
            A=a[:,i:i+N];B=b[:,i+best:i+best+N];g.append(10*np.log10((B**2).sum()/(A**2).sum()))
        g=np.array(g);print("  lag",best,"limiter gain dB min/5%/median",g.min().round(2),np.percentile(g,5).round(2),np.median(g).round(2),"share <-1 dB",(g<-1).mean().round(3),"peak direct",round(20*np.log10(np.abs(a).max()),1))
        x=kw(b);print("  LUFS before speech",round(L(x[:,72000:140000]),1),"during",round(L(x[:,170000:300000]),1))
