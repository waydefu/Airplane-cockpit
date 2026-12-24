# strongest line spectra in short windows, and best harmonic spacing: ton.py file t0 dur [step]
import sys,numpy as np,importlib.util
s=importlib.util.spec_from_file_location("me",sys.argv[1]);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
f=sys.argv[2];t0,d=float(sys.argv[3]),float(sys.argv[4]);st=float(sys.argv[5]) if len(sys.argv)>5 else d
x=m.load(f,t0,d)
for a in np.arange(0,d-st+.01,st):
    y=x[int(a*m.SR):int((a+st)*m.SR)];n=min(32768,2**int(np.log2(len(y))));fr,P=m.spec(y,n);L=10*np.log10(P+1e-15);w=int(60/(fr[1]))
    med=np.array([np.median(L[max(0,i-w):i+w+1]) for i in range(len(L))]);E=L-med;pk=[]
    for i in range(int(60/fr[1]),int(5000/fr[1])):
        if E[i]>8 and E[i]==E[max(0,i-4):i+5].max():pk.append((E[i],fr[i],L[i]))
    pk=sorted(pk,reverse=True)[:14]
    best=max(((sum(max(0,E[max(0,int(round(k*b/fr[1]))-1):int(round(k*b/fr[1]))+2].max()) for k in range(1,13))/12,b) for b in np.arange(40,700,.5)))
    bA=10*np.log10((P*10**(m.aw(fr)/10)).sum())
    print("t%.1f A%.0f comb %.1fHz(%.1f) | "%(t0+a,bA,best[1],best[0])+" ".join("%.0f+%.0f"%(q,e) for e,q,_ in sorted(pk,key=lambda z:z[1])))
