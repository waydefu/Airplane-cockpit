import sys;N=sys.argv[1]
from PIL import Image
import numpy as np,json,re,glob
def L(f): return np.asarray(Image.open(f).convert('L'),dtype=np.float32)
seqs=sys.argv[2].split(',')
for s in seqs:
    r={}
    for t in ['fb',N,'fx']:
        a=np.stack([L(f'{t}-{s}{i}.png') for i in range(5)])
        d2=np.abs(a[1:-1]*2-a[:-2]-a[2:]);d1=np.abs(np.diff(a,axis=0))
        r[t]=(d2.mean(),(d2>6).mean()*100,d1.mean())
    b,n,x=r['fb'],r[N],r['fx']
    print(f"{s:3} jump base {b[0]:.3f} new {n[0]:.3f} norivets {x[0]:.3f} | new/base {n[0]/b[0]:.3f} norivets/base {x[0]/b[0]:.3f} | px>6: {b[1]:.2f} {n[1]:.2f} {x[1]:.2f}% | step {b[2]:.2f} {n[2]:.2f}")
