import json,numpy as np
from PIL import Image,ImageDraw
d=json.load(open('inside.json'));S=330
# nearest surface depth from the front (looking aft, +x), from the left side (looking -z), top
def draw(ax,ay,dep,sgn,fn,cond=lambda t:True,rng=((-1.6,1.6),(-.6,1.7))):
    (a0,a1),(b0,b1)=rng;W=int((a1-a0)*S);H=int((b1-b0)*S);im=Image.new('RGB',(W,H),(0,0,40));dr=ImageDraw.Draw(im);T=[]
    cols={}
    for o in d:
        q=np.array(o['q']).reshape(-1,3);ix=np.array(o['ix']).reshape(-1,3);t=q[ix]
        c=cols.setdefault(o['m'],tuple(int(60+x) for x in np.random.RandomState(abs(hash(o['m']))%1000).randint(0,190,3)))
        n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]);l=np.linalg.norm(n,axis=1)+1e-12;sh=.35+.65*abs(n[:,dep])/l
        for k in range(len(t)):
            if cond(t[k]):T.append((sgn*t[k][:,dep].mean(),t[k],c,sh[k]))
    T.sort(key=lambda x:x[0])
    for _,t,c,s in T:dr.polygon([((p[ax]-a0)*S,(b1-p[ay])*S) for p in t],fill=tuple(int(x*s) for x in c))
    for i in np.arange(-1.5,1.7,.25):
        dr.line([((i-a0)*S,0),((i-a0)*S,H)],fill=(255,255,255) if abs(i)<.01 else (110,110,110));dr.line([(0,(b1-i)*S),(W,(b1-i)*S)],fill=(255,255,255) if abs(i)<.01 else (110,110,110))
    im.save(fn)
draw(2,1,0,-1,'in-front.png',lambda t:t[:,0].min()>-.45 and t[:,1].max()<1.0)
draw(0,1,2,1,'in-side.png',lambda t:t[:,2].max()<.8 )
draw(0,2,1,1,'in-top.png',lambda t:t[:,1].max()<.9,((-1.1,1.7),(-1.6,1.6)))
