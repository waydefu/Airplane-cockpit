import sys
from plan import *
R=.5;NEAR=9
def o(e,j,a,g):return dict(roll=dict(eng=R,jet=R),near=NEAR,shade=True,lv=dict(eng=e,jet=j,apu=a,gpu=g),places=True)
P=o(*map(float,sys.argv[1:5]));v=-18.6;duck=float(sys.argv[5])
for st in sys.argv[6].split(","):
    i=measure(G["states"][st]["inside"]);print(st,f"inside {i['lufs']:.1f}/{i['phone']:.1f}")
    for e in list(G["ears"])[1:]:
        a=run(st,e,OLD);b=run(st,e,P);print(f"  {e:18s} now {a['lufs']:6.1f}/{a['phone']:6.1f} plan {b['lufs']:6.1f}/{b['phone']:6.1f} step {b['lufs']-i['lufs']:+.1f}/{b['phone']-i['phone']:+.1f} speech {v-b['lufs']+duck:+.1f} R-L {b['bal']:+.1f} "+",".join(f"{n} {l:.0f}" for l,n in b["top"][:3]))
