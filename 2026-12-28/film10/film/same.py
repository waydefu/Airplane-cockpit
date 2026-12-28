"""python3 film/same.py [NAMES]: is the big picture the same as the small one the user has seen? mean difference per shot at three places; writes plan/same.jpg of the worst"""
import sys,os,numpy as np
from PIL import Image,ImageDraw
D="clips15/";E="clipsHD/";N=sys.argv[1:] or sorted(os.listdir(E));W=[]
for n in N:
    if n.startswith("orbit") or n=="n_go" or not os.path.isdir(D+n):continue
    h=sorted(f for f in os.listdir(E+n) if "_" not in f and os.path.exists(D+n+"/"+f))[2:-1]
    if len(h)<4:continue
    r=[]
    for f in (h[0],h[len(h)//2],h[-1]):
        a=np.asarray(Image.open(D+n+"/"+f).convert("RGB").resize((160,67),Image.BOX),float);b=np.asarray(Image.open(E+n+"/"+f).convert("RGB").resize((160,67),Image.BOX),float);v=abs(a-b).mean();r.append(round(v,1));W.append((v,n,f))
    print(n,r)
W=sorted(W,reverse=True)[:8];s=Image.new("RGB",(1920,4*201))
for i,(v,n,f) in enumerate(W):
    for j,q in enumerate((D,E)):
        im=Image.open(q+n+"/"+f).convert("RGB").resize((480,201));ImageDraw.Draw(im).text((4,2),f"{q}{n} {f} {v:.1f}",fill="yellow");s.paste(im,(480*(2*(i%2)+j),201*(i//2)))
s.save("plan/same.jpg")
