import sys;sys.path.insert(0,__import__("os").environ["A320_WORK"]+'/sfx/check/tools')
from an import *
for F in sys.argv[1:]:
    x,sr=load(F,sr=24000);print(F.split('/')[-1],round(len(x)/sr,3),'s peak',round(20*np.log10(abs(x).max()+1e-9),1))
    n=min(8192,len(x)//2*2)
    if len(x)<n: continue
    f,S=spec(x,sr,n);i=S.argsort()[::-1];S2=S.copy();out=[]
    for _ in range(7):
        k=S2.argmax();out.append((round(float(f[k])),round(float(S2[k]))));S2[max(0,k-20):k+20]=-300
    print('  ',out)
    e=np.array([np.sqrt(np.mean(x[i:i+240]**2)) for i in range(0,len(x)-240,240)]);d=20*np.log10(e+1e-6)
    on=[round(i*.01,2) for i in range(1,len(d)) if d[i]-d[i-1]>8 and d[i]>-40][:14];print('   onsets',on)
