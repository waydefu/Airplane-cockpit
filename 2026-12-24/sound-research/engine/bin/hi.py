import sys,subprocess,numpy as np
f,t0,t1,shaft,lo,hi=sys.argv[1],*map(float,sys.argv[2:7]);sr=48000;n=96000
x=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-ss",str(t0),"-t",str(t1-t0),"-i",f,"-vn","-ac","1","-ar",str(sr),"-f","f32le","-"],capture_output=True).stdout,np.float32)
w=np.hanning(n);P=np.median([np.abs(np.fft.rfft(x[i:i+n]*w))**2 for i in range(0,len(x)-n+1,n//4)],0);L=10*np.log10(P+1e-12);fr=np.fft.rfftfreq(n,1/sr);h=100
r=sorted(((L[i]-np.median(L[max(0,i-h):i+h]),fr[i]) for i in range(int(lo*2),int(hi*2)) if L[i]==L[max(0,i-10):i+11].max()),reverse=True)[:22]
print(f"{t0}-{t1}"," ".join(f"{b:.1f}={b/shaft:.3f}x(+{a:.0f})" for a,b in sorted(r,key=lambda v:v[1])))
