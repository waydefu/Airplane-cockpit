# our proposal for the outside, put through the same meter as the present sound (ours/an.py)
import sys,math,copy
sys.path.insert(0,__import__("os").environ["A320_WORK"]+"/sfx-space/ours")
from an import *
S=G["SOURCES"];CLEAR=20000
S["belly"]=dict(at=[17.5,-1.9,0],ref=20,level=1.4) # guess: hydraulic bay in the belly fairing
S["flaps"]=dict(at=[17.5,-1.9,0],ref=20,level=1.4)
FROM=dict(yellowPump="belly",bluePump="belly",ptu="belly",flaps="flaps",gpu="gpu",apu="apu",apuAir="apu",apuMotor="apu",apuLight="apu",wind="apron",gust="apron",apron="apron")
def src(n):
    if n in FROM:return FROM[n]
    if n.startswith("engine"):return ("jet" if "Core" in n else "engine")+n[6]
    return None
def hidden(p,q): # does the line from p to q cut the fuselage: a cylinder, radius 2.05 round y -.2, from x 2 to 34
    for i in range(1,200):
        t=i/200;x,y,z=[a+(b-a)*t for a,b in zip(p,q)]
        if 2<x<34 and math.hypot(y+.2,z)<2.0:return True
    return False
def shade(at,ear):
    if not hidden(at,ear):return 0
    im=[at[0],-8-at[1],at[2]]
    return -7 if hidden(im,ear) else -2.5
def way(n,ear,o):
    s=S[n]
    lv=s.get("level",1)*o["lv"].get(n[:3],1)
    if "at" not in s:return dict(gain=lv,cutoff=CLEAR,pan=0)
    x,y,z=[s["at"][i]-ear[i] for i in range(3)];d=max(.01,math.sqrt(x*x+y*y+z*z));h=max(.01,math.hypot(x,z))
    lx,lz=ear[3]-ear[0],ear[5]-ear[2];l=math.hypot(lx,lz);ahead=(x*lx+z*lz)/(h*l);right=(z*lx-x*lz)/(h*l)
    f=s.get("faces",0);b=s.get("back",[0,CLEAR]);sh=(1+f*x/d)/2 if f else 0
    g=lv*(s["ref"]/max(o["near"],d))**(o["roll"].get(n[:3],s.get("rolloff",.7)))*10**((sh*b[0]+max(0,-ahead)*-3)/20)
    if o["shade"] and n[:3] in ("eng","jet"):g*=10**(shade(s["at"],ear)/20)
    return dict(gain=g,cutoff=CLEAR*(b[1]/CLEAR)**sh,pan=.8*right)
OLD=dict(roll={},near=5,shade=False,lv={},places=False)
def run(state,e,o):
    cs=[]
    for c in G["states"][state][e]:
        n=src(c["name"]);c=dict(c)
        if c["way"] or o["places"]:
            if n:c["way"]=way(n,G["ears"][e],o)
        cs.append(c)
    return measure(cs)
if __name__=="__main__":
    v=-18.6
    opts={"now":OLD,"plan":dict(near=float(sys.argv[1]),shade=True,lv=dict(eng=float(sys.argv[2]),jet=float(sys.argv[3]),apu=float(sys.argv[4]),gpu=float(sys.argv[5])),places=True)}
    duck=float(sys.argv[6])
    for st in ("ext","apu","packs","start1_lit","idle2","ypump_ext","ptu_idle2","flap_idle2"):
        ins=measure(G["states"][st]["inside"]);print("==",st,"inside",round(ins["lufs"],1),round(ins["phone"],1))
        for e in G["ears"]:
            if e=="inside":continue
            r=[]
            for k,o in opts.items():
                m=run(st,e,o);r.append(f"{k} {m['lufs']:6.1f}/{m['phone']:6.1f} step {m['lufs']-ins['lufs']:+5.1f}/{m['phone']-ins['phone']:+5.1f} R-L {m['bal']:+5.1f} speech {v-m['lufs']+(6.02 if k=='now' else duck):+5.1f} top "+",".join(f"{n} {l:.0f}" for l,n in m["top"][:2]))
            print(f"{e:18s}"," | ".join(r))
