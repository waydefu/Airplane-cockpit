# usage: an.py file [t0 t1 ...]: loudness per slice, bands, strongest narrow tones
import sys,subprocess,numpy as np
f=sys.argv[1];sr=int(subprocess.run(["ffprobe","-v","error","-select_streams","a:0","-show_entries","stream=sample_rate","-of","csv=p=0",f],capture_output=True,text=True).stdout.split()[0].strip(","))
sr=min(sr,48000)
x=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",f,"-vn","-ac","1","-ar",str(sr),"-f","f32le","-"],capture_output=True).stdout,np.float32)
db=lambda v:10*np.log10(v+1e-15)
def ana(a,b,n=16384):
    s=x[int(a*sr):int(b*sr)]
    if len(s)<n:return
    w=np.hanning(n);P=np.median([np.abs(np.fft.rfft(s[i:i+n]*w))**2 for i in range(0,len(s)-n+1,n//2)],0);P/= (w**2).sum()*sr/2
    fr=np.fft.rfftfreq(n,1/sr);df=fr[1]
    bands=[20,80,160,315,630,1250,2500,5000,10000]
    bl=[db(P[(fr>=lo)&(fr<hi)].sum()*df) for lo,hi in zip(bands,bands[1:])]
    L=db(P)
    med=np.array([np.median(L[max(0,i-40):i+41]) for i in range(len(L))]);ex=L-med
    pk=[i for i in range(8,len(L)-3) if ex[i]>7 and L[i]==L[max(0,i-4):i+5].max() and fr[i]<9000]
    pk=sorted(pk,key=lambda i:-ex[i])[:16]
    print(f"{a:7.1f}-{b:7.1f}s rms {db((s**2).mean()):6.1f} peak {20*np.log10(abs(s).max()+1e-9):5.1f} bands "+" ".join(f"{v:.0f}" for v in bl))
    print("      tones "+", ".join(f"{fr[i]:.0f}Hz+{ex[i]:.0f}" for i in sorted(pk)))
T=[float(v) for v in sys.argv[2:]]
if not T:T=list(np.linspace(0,len(x)/sr,min(12,max(2,int(len(x)/sr/3)))))
print(f,"dur %.1f sr %d peak %.1f dBFS rms %.1f"%(len(x)/sr,sr,20*np.log10(abs(x).max()+1e-9),db((x**2).mean())),"bands 20 80 160 315 630 1250 2500 5000 10000")
for a,b in zip(T,T[1:]):ana(a,b)
