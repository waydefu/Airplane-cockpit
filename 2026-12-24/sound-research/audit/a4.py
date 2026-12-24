from lib import *
def line(n,step):
    x=load(n,2);rate=24000;L=x.shape[1]/rate;print("\n"+n)
    for t in np.arange(0,L-1,step):
        y=x[:,int(t*rate):int((t+step)*rate)];m=measure(list(y),rate);tt=[f'{a:.0f}' for a,p,l in tones(y.mean(0),rate,12,n=int(rate*min(2,step))) if l>m["rms"]-22][:5]
        print(f'{t:5.0f}s rms {m["rms"]:6.1f} pk {m["peak"]:6.1f} LUFS {m["lufs"]:6.1f} >400 {m["a400"]:6.1f} '+" ".join(f'{v:6.1f}' for v in m["bands"])+"  "+" ".join(tt))
line("line1",3);line("line2",3)
