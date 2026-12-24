import numpy as np,json,sys
A=__import__("os").environ["A320_WORK"]+"/sfx/audit/raw/"
db=lambda p:10*np.log10(np.maximum(p,1e-14))
def psd(x,R,n=None):
    n=n or R//2*2;w=np.hanning(n);P=0;c=0
    for i in range(0,len(x)-n+1,n//2):P=P+np.abs(np.fft.rfft(x[i:i+n]*w))**2;c+=1
    return np.fft.rfftfreq(n,1/R),P/c/(w**2).sum()/n*2
def scene(n):
    x=np.fromfile(A+"scene-"+n+".f32",np.float32).reshape(-1,2)[4*48000:]
    f,a=psd(x[:,0],48000);_,b=psd(x[:,1],48000);return f,(a+b)/2
print("level in the critical band 920-1080 Hz | 460-530 | 555-625 | total | >400")
for n in ["cold-clear","external-power","external-power-rain","apu-running","packs","start2-n2-15","start2-n2-28","start2-n2-35","start2-n2-50","both-idle","both-idle-rain","yellow-pump","out-weather","out-gpu","out-rain","out-apu"]:
    f,P=scene(n);b=lambda lo,hi:db(P[(f>=lo)&(f<hi)].sum());print("%-20s %6.1f %6.1f %6.1f %6.1f %6.1f"%(n,b(920,1080),b(460,530),b(555,625),db(P.sum()),b(400,24000)))
def bed(n,R=24000,ch=1):
    x=np.fromfile(A+n+".f32",np.float32).reshape(-1,ch)[:,0];return psd(x,R)
# apron bed today, and with the octaves measured beside the motorway
f,P=bed("bed-apron");tot=P.sum();print("apron bed today total %.1f >400 %.1f"%(db(tot),db(P[f>400].sum())))
def hull(f,g=-14,fc=900,Q=.7,R=48000):
    w=2*np.pi*fc/R;al=np.sin(w)/(2*10**(Q/20));z=np.exp(-2j*np.pi*f/R);c=np.cos(w)
    return np.abs(((1-c)/2+(1-c)*z+(1-c)/2*z*z)/((1+al)-2*c*z+(1-al)*z*z))**2*10**(g/10)
oct={63:-32,125:-36,250:-37,500:-39,1000:-40,2000:-44,4000:-53,8000:-65}
Q=np.zeros_like(f)
for c,l in oct.items():
    m=(f>=c/2**.5)&(f<c*2**.5);Q[m]=10**(l/10)/m.sum()
Q*=tot/Q.sum()
for name,X in (("today",P),("road shape",Q)):print("  %-10s outside >400 %.1f; inside through closed hull total %.1f >400 %.1f"%(name,db(X[f>400].sum())-db(tot),db((X*hull(f)).sum()),db((X*hull(f))[f>400].sum())))
