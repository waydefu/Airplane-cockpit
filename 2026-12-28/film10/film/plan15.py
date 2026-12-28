"""For every flying shot: where the ear is, and the state of the aircraft ten times a second -> plan/ears.json. The fly-by is heard from its nearest place; mix15.py moves it away."""
import json,sys,subprocess
sys.path.insert(0,"film");from edit15 import *
cams=json.loads(subprocess.run(["node","-e","""
const fs=require('fs');let t=fs.readFileSync('film/fly15.mjs','utf8');t=t.slice(t.indexOf('const n=('),t.indexOf('let r=null')).replace('export ','');
const FPS=30;const c=eval(t+';clips');const o={n_dawn:{inside:true,p:[0,0,0],t:[0,0,0]},n_go:{inside:true,p:[0,0,0],t:[0,0,0]}};for(const k in c)if(/^[xn]_/.test(k)){const p=c[k].cam(.5);o[k]={p:p.p,t:p.t,inside:!!p.inside};}console.log(JSON.stringify(o));"""],capture_output=True,text=True,check=True).stdout)
L=[s for s in SHOTS if HIT-8<=s[0]<MAN];out=[]
for i,(t,s,a,_) in enumerate(L):
    t1=L[i+1][0] if i+1<len(L) else TITLE-5;J=json.load(open(f"plan/log-{s}.json"));c=cams[s]
    ear=None if c["inside"] else [6,-9,-22,10,-1.5,0] if s=="n_flyby" else [8,1,46,8,1,0] if s=="n_orbit" else c["p"]+c["t"]
    out.append(dict(shot=s,t0=round(t-HIT,3),t1=round(t1-HIT,3),ear=ear,states=[J[max(0,min(len(J)-1,round((k/10-2+a)*30)))][:3] for k in range(int((t1-t+2.4)*10)+1)]))
json.dump(out,open("plan/ears.json","w"));print(len(out),[(o["shot"],o["t0"],o["t1"]) for o in out])
