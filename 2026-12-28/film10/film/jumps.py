"""python3 film/jumps.py: inside the shots of the film, is there a picture that differs from the one before far more than its neighbours do?"""
import sys;sys.path.insert(0,'film');from edit15 import *;import numpy as np;from PIL import Image;from multiprocessing import Pool
def one(q):
    t0,n,a,t1=q;L=[]
    for k in range(max(1,round(a*30)),round((a+t1-t0)*30)):
        try:L.append(np.asarray(Image.open(f'clips15/{n}/{k:04d}.jpg').convert('RGB').resize((32,13)),float))
        except OSError:break
    d=np.array([abs(x-y).mean() for x,y in zip(L,L[1:])]);out=[]
    for i,v in enumerate(d):
        m=np.median(d[max(0,i-8):i+9])
        if v>1.2 and v>3*m:out.append((round(t0+(i+1)/30,2),round(float(v),1),round(float(m),1)))
    return n,out
if __name__=="__main__":
    J=[(t,n,a,end(i)) for i,(t,n,a,d) in enumerate(SHOTS) if n[:5]!="card:"]
    with Pool(3) as p:
        for n,o in p.imap(one,J):
            if o:print(n,o)
