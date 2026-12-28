"""python3 film/hit.py WAV: loudness in steps around the lamps"""
import sys,wave,numpy as np
sys.path.insert(0,"film");from edit15 import HIT
w=wave.open(sys.argv[1]);sr=w.getframerate();w.setpos(int((HIT-8)*sr));x=np.frombuffer(w.readframes(int(24*sr)),"<i2").reshape(-1,w.getnchannels())/32768
db=lambda a,b:round(float(20*np.log10(np.sqrt((x[int((a+8)*sr):int((b+8)*sr)]**2).mean())+1e-9)),1)
print("before",[db(t,t+.5) for t in np.arange(-8,0,1)]);print("after, .25 s",[db(t,t+.25) for t in np.arange(0,3,.25)]);print("1 s",[db(t,t+1) for t in range(3,15)])
