import sys,subprocess,numpy as np
f,t0,t1=sys.argv[1],float(sys.argv[2]),float(sys.argv[3]);lo,hi=float(sys.argv[4]),float(sys.argv[5]);sr=3000;n=6000
x=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-ss",str(t0),"-t",str(t1-t0),"-i",f,"-vn","-ac","1","-ar",str(sr),"-f","f32le","-"],capture_output=True).stdout,np.float32)
w=np.hanning(n);P=np.mean([np.abs(np.fft.rfft(x[i:i+n]*w,4*n))**2 for i in range(0,len(x)-n+1,n//4)],0);L=10*np.log10(P);fr=np.fft.rfftfreq(4*n,1/sr);h=100
m=[i for i in range(8,len(L)-8) if lo<fr[i]<hi and L[i]==L[max(0,i-8):i+9].max()]
r=sorted(((L[i]-np.median(L[max(0,i-h):i+h]),fr[i]) for i in m),reverse=True)[:7];print(f"{t0}-{t1}"," ".join(f"{b:.2f}(+{a:.0f})" for a,b in r))
