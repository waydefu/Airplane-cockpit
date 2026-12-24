import os
WHICH=os.environ.get("W","base,snd").split(",")
import sys,json
from lev import *
for n in sys.argv[1:]:
    for w in WHICH:
        try:x,k,p=rep(w+"-"+n)
        except FileNotFoundError:continue
        t,c=curve(k);u,at=biggest(k);u2,at2=biggest(p)
        print("%-5s%-12s LUFS %.1f/%.1f peak %.1f | rise/.5s %.1f at %.2f; phone %.1f at %.2f"%(w,n,L(k[48000:]),L(p[48000:]),20*np.log10(np.abs(x).max()),u,at,u2,at2))
        ev=[l for l in json.load(open(R+w+"-"+n+".json"))["lines"]];last=None
        for l in ev:
            if len(l)>2 and isinstance(l[2],str) and l[2]!=last and not str(l[1]).startswith("L") :
                if last is not None:
                    T=l[0];print("    -> %s at %s:"%(l[2],T)," ".join("%+.2f:%.1f"%(d,np.interp(T+d,t,c)) for d in (-.3,0,.1,.2,.3,.4,.5,.75,1,1.5,2)))
                last=l[2]
