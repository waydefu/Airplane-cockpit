from lib import *
import sys
rows=json.load(open("raw/beds.json"));out=[]
for r in rows:
    x=load(("bed-" if r["kind"]=="bed" else "rec-")+r["name"],r["ch"]);rate=r["rate"];a,b=int(r["loopStart"]*rate),int(round(r["loopEnd"]*rate))
    y=x[:,a:b] if b>a else x
    m=measure(list(y),rate);e=env(y[0],rate) if y.shape[1]>rate else np.array([0]);loop=b>a and r["name"]!="slide"
    s=seam(y[0],rate) if loop else None
    print(f'{r["name"]:14s} {y.shape[1]/rate:6.3f}s rms {m["rms"]:6.1f} pk {m["peak"]:6.1f} LUFS {m["lufs"]:6.1f} dBA {m["dba"]:6.1f} >300 {m["a300"]:6.1f} >400 {m["a400"]:6.1f} bands '+" ".join(f'{v:6.1f}' for v in m["bands"])+f' env sd {e.std():.1f} range {np.percentile(e,95)-np.percentile(e,5):.1f}',(f'seam jump pct {s["jump_pct"]:.0f} flux pct {s["flux_pct"]:.0f}' if s else ''))
    if y.shape[1]>rate*.8: print("    tones "+", ".join(f'{t[0]:.1f}Hz(+{t[1]:.0f},{t[2]:.0f})' for t in tones(y[0],rate)[:12]))
