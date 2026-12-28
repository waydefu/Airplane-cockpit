"""The ears of plan10.py, with the shots of the flight after them -> plan/ears.json"""
import json,sys,subprocess
sys.path.insert(0,"film");print(subprocess.run([sys.executable,"film/plan10b.py"],capture_output=True,text=True).stdout.strip())
from edit13 import *
o=json.load(open("plan/ears.json"));L=[s for s in SHOTS if s[0]>=AIR-1e-6 and s[1].startswith("x_")]
EAR=dict(x_airA=[-18,-.7,10,4,.5,0],x_airB=[38.5,2.4,-22.3,-3.5,3.5,3.7],x_airC=[32,1.5,-34.5,9.5,2.3,3],x_airD=None,x_dawnB=[54,2.5,2,5,2.2,0])
for k,(t,n,a,d) in enumerate(L):
    t1=L[k+1][0] if k+1<len(L) else TITLE-5;J=json.load(open(f"plan/log-{n}.json"))
    o.append(dict(shot=n,t0=round(t-HIT,3),t1=round(t1-HIT,3),ear=EAR[n],states=[J[max(0,min(len(J)-1,round((i/10-2+a)*30)))][:3] for i in range(int((t1-t+2.4)*10)+1)]))
json.dump(o,open("plan/ears.json","w"));print(len(o),[(x["shot"],x["t0"],x["t1"]) for x in o[-7:]])
