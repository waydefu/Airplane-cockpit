import os
WHICH=os.environ.get("W","base,snd").split(",")
import sys,os
from lev import *
V=["captain","tablet","outFrontLeft","outFront","outEngine","outWing","outTail","outTerminal"]
for st in sys.argv[1:]:
    for w in WHICH:
        row=[]
        for v in V:
            n=f"{w}-still-{st}-{v}"
            if not os.path.exists(R+n+".f32"):row.append("-");continue
            x,k,p=rep(n);s=slice(int(2*FS),None);row.append("%.1f/%.1f(%+.0f)"%(L(k[s]),L(p[s]),db((k[s,1]**2).mean())-db((k[s,0]**2).mean())))
        print("%-8s%-5s"%(st,w)," ".join("%-18s"%r for r in row))
