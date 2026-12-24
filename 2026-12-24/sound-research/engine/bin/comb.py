# comb.py file t0 t1 fguess: BPF-normalised spectrum; mean excess at k/B for B=16..40 -> number of fan blades
import sys,subprocess,numpy as np
f,t0,t1,fg=sys.argv[1],*map(float,sys.argv[2:5]);sp=float(sys.argv[5]) if len(sys.argv)>5 else 15;sr=12000;n=12000;N=96000
x=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-ss",str(t0),"-t",str(t1-t0),"-i",f,"-vn","-ac","1","-ar",str(sr),"-f","f32le","-"],capture_output=True).stdout,np.float32)
w=np.hanning(n);fr=np.fft.rfftfreq(N,1/sr);o=np.arange(.04,2.2,.0005);A=[];F=[]
for i in range(0,len(x)-n+1,n//4):
    S=20*np.log10(np.abs(np.fft.rfft(x[i:i+n]*w,N))+1e-9);m=(fr>fg-sp)&(fr<fg+sp);p=fr[m][S[m].argmax()];F.append(p);A.append(np.interp(o,fr/p,S))
F=np.array(F);M=np.median(F);ok=abs(F-M)<sp*.8;L=np.mean(np.array(A)[ok],0);h=70
ex=L-np.array([np.median(L[max(0,i-h):i+h+1]) for i in range(len(L))])
print(f"{t0:.0f}-{t1:.0f} BPF track {F.min():.1f}..{F.max():.1f} med {M:.1f} used {ok.sum()}/{len(ok)}")
sc=sorted(((np.mean([np.interp(k/B,o,ex) for k in range(3,int(1.9*B)) if k%B]),B) for B in range(14,41)),reverse=True)[:5];print("  blade count score",[(b,round(s,2)) for s,b in sc])
for B in(18,20,36):print("  B",B,"shaft %.1f Hz"%(M/B)," ".join(f"{k}:{np.interp(k/B,o,ex):.0f}" for k in range(1,int(2*B)) if k/B>.05))
