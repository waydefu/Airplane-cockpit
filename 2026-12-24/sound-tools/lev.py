import numpy as np,sys
from scipy import signal
FS=48000;R=__import__("os").environ["A320_WORK"]+"/snd-tools/raw/"
b1,a1=[1.53512485958697,-2.69169618940638,1.19839281085285],[1,-1.69065929318241,.73248077421585]
b2,a2=[1,-2,1],[1,-1.99004745483398,.99007225036621]
kw=lambda x:signal.lfilter(b2,a2,signal.lfilter(b1,a1,x,axis=0),axis=0)
ph=signal.butter(4,300,"hp",fs=FS,output="sos")
load=lambda n:np.fromfile(R+n+".f32",np.float32).reshape(-1,2).astype(float)
db=lambda p:10*np.log10(np.maximum(p,1e-14))
L=lambda k:-.691+db((k**2).mean(0).sum())
def curve(k,win=.1,hop=.05):
    p=np.concatenate([[0],np.cumsum((k**2).sum(1))]);n=int(win*FS);h=int(hop*FS);i=np.arange(0,len(k)-n,h);return i/FS+win/2,-.691+db((p[i+n]-p[i])/n)
def biggest(k,win=.1,after=1.0):
    t,c=curve(k,win);best=(0,0)
    for d in range(1,int(.5/.05)+1):
        g=c[d:]-c[:-d];g[t[:-d]<after]=-99;i=int(np.argmax(g))
        if g[i]>best[0]:best=(g[i],t[i])
    return best
def rep(n):
    x=load(n);k=kw(x);p=signal.sosfilt(ph,k,axis=0);return x,k,p
if __name__=="__main__":
    for n in sys.argv[1:]:
        x,k,p=rep(n);s=slice(int(1.5*FS),None);u,at=biggest(k);print("%-34s LUFS %6.1f phone %6.1f  R-L %+5.1f peak %5.1f  biggest rise in .5 s %.1f at %.2f"%(n,L(k[s]),L(p[s]),db((k[s,1]**2).mean())-db((k[s,0]**2).mean()),20*np.log10(np.abs(x).max()),u,at))
