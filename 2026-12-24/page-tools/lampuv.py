import json;from PIL import Image;import numpy as np
from collections import Counter
Image.MAX_IMAGE_PIXELS=None
S=__import__("os").environ["A320_WORK"]+"/"
a=np.asarray(Image.open(S+"bake/g-dec.png").convert("RGB")).astype(int);H,W=a.shape[:2]
r=json.load(open(S+"lampuv.json"))
for kind in "bg":
    c=Counter();bad=[]
    for k,u,v,x,y in r:
        if k!=kind: continue
        if x<0: c["outside"]+=1;continue
        px=int((x%1)*W);py=min(H-1,int(y*H));m=a[max(0,py-1):py+2,max(0,px-2):px+3].reshape(-1,3).mean(0)
        g=m[1]-m[0]>8;c["grass" if g else "paved"]+=1
        if g: bad.append((round(u),round(v)))
    print(kind,c,bad[:12])
