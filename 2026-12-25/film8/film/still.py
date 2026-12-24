"""python3 still.py DIR...: the largest local change from picture to picture, so that a small thing that jerks shows"""
import sys,glob,numpy as np;from PIL import Image
for d in sys.argv[1:]:
    q=None;m=[]
    for f in sorted(glob.glob(d+"/*.jpg")):
        x=np.asarray(Image.open(f).convert("L").resize((960,402)),float)
        if q is not None:m.append(np.abs(x-q)[:400,:].reshape(20,20,32,30).mean((1,3)).max())
        q=x
    m=np.array(m);print(d,len(m)+1,"median %.1f"%np.median(m),"peaks",[(i,round(float(v),1)) for i,v in enumerate(m) if v>2.5*np.median(m[max(0,i-6):i+7])+2]);
    if len(sys.argv)<4:print(" ".join("%.0f"%v for v in m))
