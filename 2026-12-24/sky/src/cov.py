import sys,numpy as np
from cmp import *
n=sys.argv[1]
e,a=dirs(H,W);w=np.cos(e)*np.abs(np.gradient(e[:,0]))[:,None]
for tag,m in eval(sys.argv[2]).items():
    d=bake(n,tag,**m);q=1-d[...,0];print(n,tag,m,'mean %.3f'%((q*w).sum()/w.sum()),'over .3: %.3f'%(((q>.3)*w).sum()/w.sum()),flush=True)
