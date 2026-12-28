"""python3 film/skies.py: do the clouds of a shot change their kind while it runs? contrast of the upper part of the picture at five moments"""
import sys,os,numpy as np;sys.path.insert(0,'film')
from PIL import Image
from edit15 import *
for t,n,a,d in SHOTS[FLY0:]:
    if n[:5]=='card:':continue
    F=sorted(f for f in os.listdir('clipsHD/'+n) if '_' not in f)[1:-1];r=[]
    for u in (0,.25,.5,.75,1):
        im=np.asarray(Image.open(f'clipsHD/{n}/{F[int((len(F)-1)*u)]}').convert('L').resize((480,201)),float)[:80];g=np.hypot(np.diff(im,axis=0)[:,:-1],np.diff(im,axis=1)[:-1]);r.append(round(float(g.mean()/im.mean()*100),1))
    print(n,r)
