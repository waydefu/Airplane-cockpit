"""The ears of plan10.py, with the shots of the flight after them -> plan/ears.json"""
import json,sys,subprocess
sys.path.insert(0,"film");print(subprocess.run([sys.executable,"film/plan10.py"],capture_output=True,text=True).stdout.strip())
from edit12 import *
o=json.load(open("plan/ears.json"));L=[s for s in SHOTS if s[0]>=AIR-1e-6 and s[1].startswith("x_")]
EAR=dict(x_airA=[-11.5,-1,-9.3,1.3,-.3,-2.6],x_airB=[23.5,13.5,-21,-5.5,-2,1.5],x_airC=[1.8,2.5,-19.5,-2.2,-.3,-2.5],x_airD=None,x_dawnB=[50,2.5,13,0,.8,0])
for k,(t,n,a,d) in enumerate(L):
    t1=L[k+1][0] if k+1<len(L) else TITLE-5;J=json.load(open(f"plan/log-{n}.json"))
    o.append(dict(shot=n,t0=round(t-HIT,3),t1=round(t1-HIT,3),ear=EAR[n],states=[J[max(0,min(len(J)-1,round((i/10-2+a)*30)))][:3] for i in range(int((t1-t+2.4)*10)+1)]))
json.dump(o,open("plan/ears.json","w"));print(len(o),[(x["shot"],x["t0"],x["t1"]) for x in o[-7:]])
