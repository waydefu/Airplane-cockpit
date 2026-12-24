"""python level.py IN OUT: rides the level of the score, so that nothing is suddenly loud. Points: second of the film, dB. Two points at one time: a step on the cut."""
import sys,wave,numpy as np
P=[(0,5),(7,6),(10,7.5),(13.09,8.5),(13.10,-2),(16.7,-2),(22,-1.5),(29.8,-1.5),(30.7,4),(32.93,6),(32.94,-6),(34.6,-2),(37.6,-1),(38.33,-2),(38.34,-5),(40.5,-2.5),(44,-1.5),(60,-1.5),(63.7,-2),(63.77,-3.5),(67.8,-2)]
w=wave.open(sys.argv[1]);r=w.getframerate();a=np.frombuffer(w.readframes(w.getnframes()),"<i2").reshape(-1,2)/32768
t=np.arange(len(a))/r;a=a*(10**(np.interp(t,*zip(*P))/20))[:,None];a*=min(1,.89/np.abs(a).max())
o=wave.open(sys.argv[2],"wb");o.setnchannels(2);o.setsampwidth(2);o.setframerate(r);o.writeframes((a*32767).astype("<i2").tobytes());o.close()
R=lambda x,y:20*np.log10(np.sqrt((a[int(x*r):int(y*r)]**2).mean())+1e-9)
print(" ".join(f"{s}:{R(s,s+1):.0f}" for s in range(67)))
for c in (13.10,32.94,38.34,63.77):print(c,"before %.1f after %.1f"%(R(c-.45,c-.05),R(c,c+.4)))
