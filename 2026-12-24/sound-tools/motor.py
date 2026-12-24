import os
from lev import *
from scipy.signal import welch
for w in os.environ.get("W","snd,work").split(","):
  for n,a in (("flaps",(4,10)),("flapsOut",(4,10))):
    try:x=load(w+"-"+n)
    except FileNotFoundError:continue
    out=[]
    for t0,t1 in ((0.8,1.9),a):
        f,P=welch(x[int(t0*FS):int(t1*FS)].mean(1),FS,nperseg=24000);out.append([db(P[(f>c*.92)&(f<c*1.03)].sum()) for c in (560,1120,2240)])
    print(w,n,"560/1120/2240 band before",np.round(out[0],1),"during",np.round(out[1],1),"diff",np.round(np.array(out[1])-out[0],1))
