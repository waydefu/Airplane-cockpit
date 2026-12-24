# order.py file t0 t1 fguess: follow the pump tone near fguess, resample the spectrum to orders of it, list the peaks
import sys,subprocess,numpy as np
f,t0,t1,fg=sys.argv[1],*map(float,sys.argv[2:5]);sr=12000;n=24000;N=96000
x=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-ss",str(t0),"-t",str(t1-t0),"-i",f,"-vn","-ac","1","-ar",str(sr),"-f","f32le","-"],capture_output=True).stdout,np.float32)
w=np.hanning(n);fr=np.fft.rfftfreq(N,1/sr);o=np.arange(.05,4,.0004);A=[];F=[]
for i in range(0,len(x)-n+1,n//4):
    S=20*np.log10(np.abs(np.fft.rfft(x[i:i+n]*w,N))+1e-9);m=(fr>fg-6)&(fr<fg+6);p=fr[m][S[m].argmax()];F.append(p);A.append(np.interp(o,fr/p,S))
F=np.array(F);ok=abs(F-np.median(F))<4;L=np.mean(np.array(A)[ok],0);h=60
ex=L-np.array([np.median(L[max(0,i-h):i+h+1]) for i in range(len(L))]);M=np.median(F[ok])
k=[i for i in range(8,len(L)-8) if ex[i]>2.0 and L[i]==L[i-8:i+9].max()]
print(f"{t0:.0f}-{t1:.0f} pump {F.min():.1f}-{F.max():.1f} med {M:.1f}Hz used {ok.sum()}/{len(ok)}")
for nm,r in (("CFM56",9*.256),("LEAP",9*.211),("PW",9*.1768)):print(f"   {nm}: N2 would be order {1/r:.4f} = {M/r:.1f} Hz, 2N2 {2/r:.4f}, excess {np.interp(1/r,o,ex):.1f}, {np.interp(2/r,o,ex):.1f} dB")
print("   "+" ".join(f"{o[i]:.4f}({o[i]*M:.1f}Hz,+{ex[i]:.0f})" for i in k))
