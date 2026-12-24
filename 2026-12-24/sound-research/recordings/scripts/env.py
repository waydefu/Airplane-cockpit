import sys,numpy as np
sys.path.insert(0,__import__("os").environ["A320_WORK"]+'/sfx/recordings/scripts')
import meas
f=sys.argv[1];s=float(sys.argv[2]);x=meas.dec(f);n=int(s*32000)
print(f.split('/')[-1],len(x)//32000,' '.join(f"{20*np.log10(np.sqrt((x[i:i+n]**2).mean())+1e-9):.0f}" for i in range(0,len(x)-n,n)))
