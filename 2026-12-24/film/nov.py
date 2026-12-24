import numpy as np
src=open("voice.py").read().split("for f in (\"vanguard\"")[0];exec(src)
x=load("titan");n=4096;ok2=(np.fft.rfftfreq(n,1/SR)>60)&(np.fft.rfftfreq(n,1/SR)<1500);f2=np.fft.rfftfreq(n,1/SR);p2=np.round(69+12*np.log2(np.maximum(f2,1)/440)).astype(int)%12
def c(t):
    i=int(t*SR);q=np.abs(np.fft.rfft(x[i:i+n]*np.hanning(n)));v=np.bincount(p2[ok2],q[ok2],12);return v/np.linalg.norm(v)
def novelty(a,b):
    T=np.arange(a,b,.03);C=np.array([c(t) for t in T]);k=16;d=np.array([1-(C[i-k:i].mean(0)@C[i:i+k].mean(0))/np.linalg.norm(C[i-k:i].mean(0))/np.linalg.norm(C[i:i+k].mean(0)) for i in range(k,len(C)-k)]);T=T[k:-k]+n/2/SR
    return [(round(float(T[i]),2),round(float(d[i]),2)) for i in range(8,len(d)-8) if d[i]==d[i-8:i+9].max() and d[i]>.12]
z=novelty(100,164);print(z)
for per in (3.,): print("phase of chord changes",sorted(((sum(d for t,d in z if abs((t-ph+1.5)%per-1.5)<.12)),round(ph,2)) for ph in np.arange(0,3,.05))[-4:])
