import sys,subprocess,numpy as np;sys.path.insert(0,"film")
from edit14 import *
SR=8000;x=np.frombuffer(subprocess.run(["ffmpeg","-loglevel","error","-i","plan/mix14.wav","-ac","1","-ar",str(SR),"-f","f32le","-"],capture_output=True).stdout,np.float32)
m=np.frombuffer(subprocess.run(["ffmpeg","-loglevel","error","-i","music/titan-full.wav","-ac","1","-ar",str(SR),"-f","f32le","-"],capture_output=True).stdout,np.float32)
db=lambda z:20*np.log10(np.sqrt((z**2).mean())+1e-6) if len(z) else -120
for i,(t,n,a,d) in enumerate(SHOTS):
    e=SHOTS[i+1][0] if i+1<len(SHOTS) else END;k=(t-LEAD-13.69)/6
    print(f"{t:6.1f} {e-t:5.1f}s {n:10s} beat {k:6.2f} all {db(x[int(t*SR):int(e*SR)]):5.0f} mus {db(m[int(max(0,t-LEAD)*SR):int(max(0,e-LEAD)*SR)]):5.0f} "+"#"*round((e-t)*3))
