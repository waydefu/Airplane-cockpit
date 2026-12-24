from lib import *
meta={r["name"]:r for r in json.load(open("raw/beds.json"))};C={}
def P(n):
    if n not in C:
        r=meta[n];x=load(("bed-" if r["kind"]=="bed" else "rec-")+n,r["ch"])[0];x=x[int(r["loopStart"]*r["rate"]):int(r["loopEnd"]*r["rate"])];C[n]=whole(x,r["rate"])
    return C[n]
for m in json.load(open("raw/contrib.json")):
    print("\n"+m["name"]);T=[]
    for l in m["loops"]:
        f,p=P(l["sample"]);f=f*l["rate"];p=p*l["gain"]**2/(1+(f/l["cutoff"])**4);b=np.array([p[(f>=a)&(f<c)].sum() for a,c in BANDS]);T.append((l["loop"],b,p[f>=400].sum(),l["rate"],(p*aw(f)).sum()))
    tot=sum(t[1] for t in T);t4=sum(t[2] for t in T)
    print(f'  {"ALL":16s} {db(tot.sum()):6.1f}  >400 {db(t4):6.1f}  dBA {db(sum(t[4] for t in T)):6.1f}  '+" ".join(f'{db(v):6.1f}' for v in tot))
    for n,b,a,r,da in sorted(T,key=lambda t:-t[2]): print(f'  {n:16s} {db(b.sum()):6.1f}  >400 {db(a):6.1f}  dBA {db(da):6.1f}  '+" ".join(f'{db(v):6.1f}' for v in b)+f'  rate {r:.2f}')
