from an import *
for s,v in G["states"].items():
    print("==",s)
    for e,cs in v.items():
        m=measure(cs);print(f"{e:18s} LUFS {m['lufs']:6.1f} phone {m['phone']:6.1f} rms {m['rms']:6.1f} R-L {m['bal']:+5.1f} bands "+"/".join(f"{b:.0f}" for b in m["bands"])+f" cen {m['cent']:.0f} | "+", ".join(f"{n} {l:.1f}" for l,n in m["top"][:4]))
