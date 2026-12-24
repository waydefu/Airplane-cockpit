import sys,numpy as np,recipes,field
from recipes import SKY
base=SKY["few"]
F={"few":{}, "fewA":dict(parts=[("turb",1.,3600,1.3),("cells",.35,900,1.2),("waves",.15,2200,4)],fold=[(110,3000),(25,500)],lift=70,fray=60,foot=.28,erode=.36,H=470),
 "fewB":dict(parts=[("turb",1.,2600,1.2),("cells",.2,900,1.2)],fold=[(150,2200),(30,450)],lift=60,fray=70,foot=.25,erode=.42,H=520,gamma=.62),
 "fewC":dict(parts=[("turb",1.,5000,1.4,2.8),("cells",.5,1100,1.2)],fold=[(120,2600),(30,450)],lift=80,fray=60,foot=.25,erode=.40,H=500)}
from cmp import *
rows=[]
import os
for n,m in F.items():
    SKY[n]=dict(base,**m)
    t,b=field.build(SKY[n]);t.tofile(f"../out/{n}.t");b.tofile(f"../out/{n}.b")
    o=f"../out/c3-{n}-x.f32"
    if n not in ("few","fewA") and os.path.exists(o):os.remove(o)
    d=bake(n,"x");e,a=dirs(H,W);w=np.cos(e)*np.abs(np.gradient(e[:,0]))[:,None];print(n,"seen %.3f"%(((d[...,0]<.5)*w).sum()/w.sum()/(W if w.shape[1]==1 else 1)),flush=True)
    rows.append(np.concatenate([view(d,y) for y in (80,200)],1))
Image.fromarray(np.concatenate(rows,0)).save("../out/few.png")
