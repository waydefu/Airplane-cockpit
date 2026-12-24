import sys
from lev import *
from scipy.signal import welch
OC=[63,125,250,500,1000,2000,4000,8000]
def spec(x):
    f,P=welch(x,FS,nperseg=48000,axis=0);P=P.mean(1);return f,P   # mean of both channels
def line(n,a,b):
    x=load(n)[int(a*FS):int(b*FS)];f,P=spec(x);T=db(P[f>20].sum());o=[db(P[(f>=c/2**.5)&(f<c*2**.5)].sum())-T for c in OC]
    return T,db(P[f>400].sum()),o
if __name__=="__main__":
    for a in sys.argv[1:]:
        n,*r=a.split(":");t0,t1=(float(r[0]),float(r[1])) if r else (1.5,3.9)
        T,H,o=line(n,t0,t1);print("%-34s %4.1f-%4.1f total %.1f >400 %.1f |"%(n,t0,t1,T,H)," ".join("%4.0f"%v for v in o))
