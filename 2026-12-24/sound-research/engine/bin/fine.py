# fine.py file t0 t1 [fmax] [minex] [n]: long-window tones up to fmax
import sys,subprocess,numpy as np
f,t0,t1=sys.argv[1],float(sys.argv[2]),float(sys.argv[3]);fm=float(sys.argv[4]) if len(sys.argv)>4 else 1300;mx=float(sys.argv[5]) if len(sys.argv)>5 else 7;n=int(sys.argv[6]) if len(sys.argv)>6 else 32768
sr=12000
x=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-ss",str(t0),"-t",str(t1-t0),"-i",f,"-vn","-ac","1","-ar",str(sr),"-f","f32le","-"],capture_output=True).stdout,np.float32)
w=np.hanning(n);P=np.median([np.abs(np.fft.rfft(x[i:i+n]*w))**2 for i in range(0,len(x)-n+1,n//4)],0)/((w**2).sum()*sr/2)
L=10*np.log10(P+1e-15);fr=np.fft.rfftfreq(n,1/sr);h=int(12/fr[1])
ex=L-np.array([np.median(L[max(0,i-h):i+h+1]) for i in range(len(L))])
k=[i for i in range(20,len(L)-6) if fr[i]<fm and ex[i]>mx and L[i]==L[max(0,i-6):i+7].max()]
print(f"{t0}-{t1}:"," ".join(f"{fr[i]:.1f}(+{ex[i]:.0f})" for i in k))
