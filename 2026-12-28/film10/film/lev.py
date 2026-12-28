import subprocess,numpy as np
from scipy.signal import butter,sosfilt
SR=48000;a=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i","music/titan.mp3","-ac","2","-ar",str(SR),"-f","f32le","-"],capture_output=True).stdout,np.float32).reshape(-1,2).astype(float)
S=lambda k:13.69+6*k
db=lambda z:20*np.log10(np.sqrt((z**2).mean())+1e-9)
lo=sosfilt(butter(4,120,fs=SR,output="sos"),a,axis=0)
for k in range(13,26):
  print(k,round(S(k),2)," ".join(f"{db(a[int((S(k)+x)*SR):int((S(k)+x+.5)*SR)]):.0f}/{db(lo[int((S(k)+x)*SR):int((S(k)+x+.5)*SR)]):.0f}" for x in np.arange(0,6,.5)))
