from plan import *
V=G["views"]
# --- 1 level at the 13 eyes. Sources: guesses. Room sound from the critical distance .54 m (9 m3, 0.1 s): everywhere the same.
src_={"vents":[[-.3,.9,.9],[-.3,.9,-.9],[-.35,-.35,.5],[-.35,-.35,-.5],[1.3,1.0,.5],[1.3,1.0,-.5]],"fans":[[-.55,-.2,0],[-.1,-.35,0],[1.4,.2,-.9]]}
dc=.54
def room(e,ps):return 10*math.log10(sum(1/max(.3,math.dist(e,p))**2+1/dc**2 for p in ps)/len(ps))
def direct(e,ps):return 10*math.log10(sum(1/max(.3,math.dist(e,p))**2 for p in ps)/len(ps))
ref={k:room(V["captain"][:3],p) for k,p in src_.items()};refd={k:direct(V["captain"][:3],p) for k,p in src_.items()}
pos={"engine1":[8.81,-2.3,5.75],"engine2":[8.81,-2.3,-5.75],"gpu":[-5.6,-3,-4.7],"apu":[34.9,1.9,0],"doorL1":[2.9,-.3,1.95],"doorR1":[2.9,-.3,-1.95],"winL":[0,.6,1.11],"winR":[0,.6,-1.11]}
def bearing(v,p):
    e=v[:3];yaw=math.atan2(v[5]-e[2],v[3]-e[0]);b=math.atan2(p[2]-e[2],p[0]-e[0])-yaw;return math.degrees(math.atan2(math.sin(b),math.cos(b)))
for n,v in V.items():print(f"{n:13s} room-model vents {room(v[:3],src_['vents'])-ref['vents']:+.1f} fans {room(v[:3],src_['fans'])-ref['fans']:+.1f} (free field {direct(v[:3],src_['vents'])-refd['vents']:+.1f} {direct(v[:3],src_['fans'])-refd['fans']:+.1f}) | "+" ".join(f"{k} {bearing(v,p):+.0f}" for k,p in pos.items()))
# --- 2 openings at idle and with APU+packs, external power: what the meter says
def withopen(st,gain_db,cut,pan=0,all_=True):
    cs=[c for c in G["states"][st]["inside"] if not("Outside" in c["name"])]
    if gain_db is None:return measure(cs)
    w=dict(gain=10**(gain_db/20),cutoff=cut,pan=pan);out=[]
    for c in cs:
        c=dict(c)
        if c["name"] in("gpu","wind","gust","apron"):c["way"]=w
        out.append(c)
    for c in G["states"][st]["outFrontLeft/land"]:
        if c["name"].endswith("Outside") and (all_ or "Core" in c["name"]):out.append(dict(c,way=dict(w,pan=pan if c["name"][6]=="1" else pan*.6)))
        if c["name"]=="apu" or c["name"]=="apuAir":out.append(dict(c,name=c["name"]+"O",amp=c["amp"],way=dict(w,gain=w["gain"]*.6,cutoff=cut)))
    return measure(out)
for st in("ext","apu","packs","idle2"):
    for lab,a in {"shut":(None,0),"now open -6/4k core only":(-6,4000,0,False),"door, flight deck shut -14/1.5k":(-14,1500),"door -7/8k":(-7,8000),"window -3/14k":(-3,14000,-.5),"window 0/16k":(0,16000,-.5),"window +2/16k":(2,16000,-.5)}.items():
        m=withopen(st,*a);print(st,lab,f"{m['lufs']:.1f}/{m['phone']:.1f} R-L {m['bal']:+.1f} >4k {m['bands'][3]:.0f}")
# --- 3 taps with the measured box of the model: sides 1.11, ceiling 1.07, floor -.49, rear 1.62, front -1.0 (front guessed)
walls=dict(left=(2,1.11),right=(2,-1.11),ceiling=(1,1.07),floor=(1,-.49),rear=(0,1.62),front=(0,-1.0))
for en in("captain","firstOfficer"):
    e=V[en][:3]
    for sn,s in dict(overhead=[.1,1.0,0],fcu=[-.37,.48,0],pedestal=[-.05,-.05,0]).items():
        r=math.dist(s,e);o=[]
        for w,(ax,at) in walls.items():
            m=list(s);m[ax]=2*at-m[ax];q=math.dist(m,e);o.append((round((q-r)/.343,1),round(20*math.log10(r/q),1),w))
        print(en,sn,round(r,2),"m",sorted(o))
for p in(.2,.3,.4,.5,.55,.6,.8):print("pan",p,"ILD",round(20*math.log10(math.tan((p+1)/4*math.pi)),1))
# --- 4 speech / chime margins inside
import numpy as np
c=G["states"]
print("chime inside LUFS about",round(-12.8+20*math.log10(.35*.72),1),"beds",{s:round(measure(c[s]["inside"])["lufs"],1) for s in("ext","packs","idle2","idle2_rain","ptu_idle2")})
