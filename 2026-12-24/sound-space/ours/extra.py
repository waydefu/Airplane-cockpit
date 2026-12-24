from an import *
# one-shots: level at cockpit volume, inside vs outside; compare with distance law of the site to the flight deck
for n,g in (("relay",.6),("chime",.35),("switch",.8)):
    x=np.fromfile(D+f"buf-{n}-0.f32",dtype="<f4")*g*.72;print(n,"peak dBFS inside",round(20*np.log10(np.abs(x).max()),1),"outside (all 6 views)",round(20*np.log10(np.abs(x).max()*.6),1))
# what distance would do to a source at the flight deck / PTU in belly with the same rule (ref 5 m)
for e,p in G["ears"].items():
    if p and "land" in e:
        for n,a in(("cockpit",[0,0,0]),("ptu belly",[15,-2,0]),("flaps",[17,-1,0])):print(e,n,round(math.dist(a,p[:3]),1),"m",end="; ")
        print()
# dual mono share inside
for s in ["cold","ext","apu","packs","idle2","cold_rain"]:
    cs=G["states"][s]["inside"];m=measure(cs);un=sum(10**(measure([c])["lufs"]/10) for c in cs if c["name"] in("gust","rain") or c["name"].startswith("engine"));print(s,"share identical in both ears %",round(100*(1-un/10**(m["lufs"]/10)),1))
# sources K level each state inside
for s in ["cold","apu","packs","start1_lit","idle2","idle2_L1"]:print(s,[(n,round(l,1)) for l,n in measure(G["states"][s]["inside"])["top"]])
