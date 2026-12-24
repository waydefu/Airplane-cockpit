import os
WHICH=os.environ.get("W","base,snd").split(",")
import sys,json,subprocess
from lev import *
# voice alone, as played: volume .9*.8
r=subprocess.run(["ffmpeg","-v","quiet","-i","../snd/public/audio/atc/clearance-2.mp3","-ar","48000","-ac","1","-f","f32le","-"],capture_output=True).stdout
v=np.frombuffer(r,np.float32).astype(float)*.72;V=np.stack([v,v],1);kv=kw(V);band=signal.butter(4,[1000,4000],"bp",fs=FS,output="sos")
Lv=L(kv);bv=L(signal.sosfilt(band,kv,axis=0));print("voice alone %.1f LUFS, 1-4 kHz %.1f, %.1f s"%(Lv,bv,len(v)/FS))
for n in sys.argv[1:]:
    for w in WHICH:
        x=load(w+"-"+n);best=None;s=4*FS;seg=slice(s+FS,s+2*FS)
        # where the voice begins to the sample (limiter delay)
        c=signal.correlate(x[s-200:s+3*FS,0],v[:2*FS],"valid");lag=int(np.argmax(c))-200
        bg=x.copy();m=min(len(v),len(x)-s-lag);bg[s+lag:s+lag+m]-=V[:m];kb=kw(bg)
        a,b=int(5*FS),int((4+len(v)/FS-.3)*FS);before=L(kw(x)[int(1.5*FS):int(3.9*FS)]);dur=L(kb[a:b]);tot=L(kw(x)[a:b]);bb=L(signal.sosfilt(band,kb[a:b],axis=0))
        t,cu=curve(kw(bg));E=4+len(v)/FS
        print("%-5s%-12s before %.1f background during %.1f total during %.1f | speech over background %+.1f LU, 1-4 kHz %+.1f dB | back: "%(w,n,before,dur,tot,Lv-dur,bv-bb)," ".join("%+.1f:%.1f"%(d,np.interp(E+d,t,cu)) for d in (.5,.8,1.05,1.3,1.8,2.3,2.8) if E+d<19), "rise %.1f at %.2f"%biggest(kw(bg)))
