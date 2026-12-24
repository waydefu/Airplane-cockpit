# loudness, bands, tones, envelope of a recording: me.py file [start dur]
import sys,subprocess,re,numpy as np
SR=32000
def load(f,s=None,d=None):
    c=["ffmpeg","-v","error"]+(["-ss",str(s),"-t",str(d)] if s is not None else [])+["-i",f,"-ac","1","-ar",str(SR),"-f","f32le","-"]
    return np.frombuffer(subprocess.run(c,capture_output=True).stdout,np.float32)
def aw(f):
    f2=np.maximum(f,1.)**2
    return 20*np.log10(12194**2*f2**2/((f2+20.6**2)*np.sqrt((f2+107.7**2)*(f2+737.9**2))*(f2+12194**2)))+2
def spec(x,n=16384):
    w=np.hanning(n);k=max(1,(len(x)-n)//(n//2)+1)
    if len(x)<n:x=np.pad(x,(0,n-len(x)))
    P=np.mean([np.abs(np.fft.rfft(x[i*n//2:i*n//2+n]*w))**2 for i in range(k)],0)/(w**2).sum()/n*2
    return np.fft.rfftfreq(n,1/SR),P
B=[31.5*2**i for i in range(9)]
def rep(x,name):
    f,P=spec(x);db=lambda v:10*np.log10(v+1e-15)
    bands=" ".join("%d:%.0f"%(b,db(P[(f>=b/2**.5)&(f<b*2**.5)].sum())) for b in B)
    A=db((P*10**(aw(f)/10)).sum())
    c=(P*f)[(f>30)].sum()/P[f>30].sum()
    # tones: bins >10 dB above local median over +-60 bins
    L=db(P);t=[]
    for i in range(25,len(L)-1):
        if f[i]>9000:break
        if L[i]==L[max(0,i-6):i+7].max():
            m=np.median(L[max(0,i-60):i+61])
            if L[i]-m>9:t.append((L[i]-m,f[i],L[i]))
    t=sorted(t,reverse=True)[:9]
    print(f"{name}: dur {len(x)/SR:.1f}s rms {db(np.mean(x**2)):.1f} peak {20*np.log10(np.abs(x).max()+1e-9):.1f} dBFS, A-w {A:.1f}, centroid {c:.0f} Hz\n  oct {bands}\n  tones(+dB over local) "+", ".join("%.0f Hz +%.0f"%(b,a) for a,b,_ in sorted(t,key=lambda z:z[1])))
if __name__=="__main__":
    a=sys.argv;s=float(a[2]) if len(a)>2 else None;d=float(a[3]) if len(a)>3 else None
    x=load(a[1],s,d);rep(x,a[1].split("/")[-1]+(f"@{s}+{d}" if s is not None else ""))
    r=subprocess.run(["ffmpeg","-nostats"]+(["-ss",str(s),"-t",str(d)] if s is not None else [])+["-i",a[1],"-af","ebur128","-f","null","-"],capture_output=True,text=True).stderr
    m=re.findall(r"I:\s+(-?[\d.]+) LUFS",r);print("  LUFS",m[-1:])
    if len(a)>4:
        st=float(a[4]);n=int(SR*st);print("  env",st,"s:"," ".join("%.0f"%(10*np.log10(np.mean(x[i:i+n]**2)+1e-12)) for i in range(0,len(x)-n,n)))
