import numpy as np;import importlib.util,sys,io,contextlib
src=open("voice.py").read().split("for f in (\"vanguard\"")[0];exec(src)
qual={"":[0,4,7],"m":[0,3,7]}
def chord(x,a,b):
    s=0
    for i in range(int(a*SR),max(int(a*SR)+1,int(b*SR)-N),1500):
        q=np.abs(np.fft.rfft(x[i:i+N]*np.hanning(N)));s=s+np.bincount(pc[ok],q[ok],12)
    s=s/np.linalg.norm(s);r=[]
    for k in range(12):
        for m,v in qual.items():
            t=np.zeros(12);t[[(k+j)%12 for j in v]]=1;r.append((float(s@t)/3**.5,names[k]+m))
    r.sort(reverse=True);return r[0][1]+"%.2f"%r[0][0]
x=load("titan")
# where the bars begin: the phase of three seconds with the strongest beats
h=128;S_=np.array([np.abs(np.fft.rfft(x[i:i+1024]*np.hanning(1024))) for i in range(60*SR,160*SR,h)]);o=np.maximum(0,np.diff(np.log(1e-2+S_),axis=0));o=o[:,:12].mean(1)+o.mean(1);dt=h/SR
best=max((np.mean([o[int(t/dt):int(t/dt)+3].max() for t in np.arange(p,98,per)]),p,per) for per in (2.995,3.,3.005) for p in np.arange(0,3,.02));print("bar phase",best)
p=60+best[1];per=best[2]
print("titan"," ".join("%d:%05.2f=%s/%.0f"%(t//60,t%60,chord(x,t,t+per),20*np.log10(np.sqrt((x[int(t*SR):int((t+per)*SR)]**2).mean()))) for t in np.arange(p,168,per)))
v=load("vanguard");print("vanguard"," ".join("%d:%05.2f=%s"%(t//60,t%60,chord(v,t,t+1.8)) for t in np.arange(214.12-1.8*22,233,1.8)))
