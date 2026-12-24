import sys,numpy as np
sys.path.insert(0,__import__("os").environ["A320_WORK"]+'/sfx/recordings/scripts')
import meas
f=sys.argv[1];step=float(sys.argv[2])
x=meas.dec(f);n=int(step*32000)
for i in range(0,len(x)-n+1,n):
  s=x[i:i+n];print(f"{i/32000:6.0f}s rms={20*np.log10(np.sqrt((s**2).mean())+1e-9):.0f} {[round(b) for b in meas.bands(s)[0]]} {meas.tones(s,k=8)}")
