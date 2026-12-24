import wave,sys
import numpy as np
w=wave.open(sys.argv[1]);print(w.getparams());d=np.frombuffer(w.readframes(w.getnframes()),np.int16).reshape(-1,w.getnchannels())[:,0].astype(float);r=w.getframerate()
for t in np.arange(0,len(d)/r-.2,.2):
  x=d[int(t*r):int((t+.2)*r)]*np.hanning(int((t+.2)*r)-int(t*r));f=abs(np.fft.rfft(x,65536));k=np.argsort(f)[-1];print(round(t,1),round(k*r/65536,1),int(np.sqrt((x**2).mean())))
