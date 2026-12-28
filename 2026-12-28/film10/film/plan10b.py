"""For every shot: where the ear is, and the state of the aircraft ten times a second -> plan/ears.json"""
import json,re,sys,subprocess
sys.path.insert(0,"film");from edit10 import *
cams=json.loads(subprocess.run(["node","-e","""
const fs=require('fs');let t=fs.readFileSync('film/fly13.mjs','utf8');t=t.slice(t.indexOf('const n=('),t.indexOf('let r=null')).replace('export ','');
const FPS=30;const c=eval(t+';clips');const o={};for(const k in c)if(k.startsWith('x_')){const p=c[k].cam(.5);o[k]={p:p.p,t:p.t,inside:!!p.inside,s:c[k].s};}console.log(JSON.stringify(o));"""],capture_output=True,text=True,check=True).stdout)
logs={s:json.load(open(f"plan/log-{s}.json")) for _,s,_,_ in SHOTS}
out=[]
for i,(t0,s,a,_) in enumerate(SHOTS):
    t1=SHOTS[i+1][0] if i+1<len(SHOTS) else B;L=logs[s];st=[]
    for k in range(int((t1-t0+.4+2)*10)+1):
        x=k/10-2+a;f=L[max(0,min(len(L)-1,round(x*30)))];n1=f[0] if x>=0 else max(20.1,f[0]-0)
        st.append([n1,f[1],f[2]])
    c=cams[s];out.append(dict(shot=s,t0=t0,t1=t1,ear=None if c["inside"] else c["p"]+c["t"],states=st))
json.dump(out,open("plan/ears.json","w"));print(len(out),[o["shot"] for o in out if o["ear"] is None])
