"""The three passes of the opening circle melt into one -> clips15/orbit (as light, not as numbers)"""
import os,numpy as np
from PIL import Image
from multiprocessing import Pool
D="clipsHD/orbit"
def s(t,a,b):u=min(1,max(0,(t-a)/(b-a)));return u*u*(3-2*u)
def rd(p,i):return (np.asarray(Image.open(f"{D}{p}/{i:04d}.jpg"),np.float32)/255)**2.2
def one(i):
    t=i/30;b=s(t,10,12.6);c=s(t,14,17.2);w=[("A",1-b),("B",b*(1-c)),("C",c)]
    a=sum(rd(p,i)*k for p,k in w if k>1e-4);Image.fromarray((np.clip(a,0,1)**(1/2.2)*255+.5).astype(np.uint8)).save(f"{D}/{i:04d}.jpg.tmp","JPEG",quality=95);os.replace(f"{D}/{i:04d}.jpg.tmp",f"{D}/{i:04d}.jpg")
if __name__=="__main__":
    with Pool(3) as p:p.map(one,range(721))
