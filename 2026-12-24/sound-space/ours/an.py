import json,numpy as np,subprocess,glob,os,math
from scipy import signal
D=os.path.dirname(os.path.abspath(__file__))+"/"
G=json.load(open(D+"gains.json"));B=json.load(open(D+"buf.json"))
FS=48000;F=np.arange(0,12000,2.0)+1.0;dF=2.0
def coeff(kind,f0,Q=None,G_=0):
    w=2*np.pi*f0/FS;c=np.cos(w)
    al=np.sin(w)/(2*10**(Q/20));return [(1-c)/2,1-c,(1-c)/2],[1+al,-2*c,1-al]
def lp(f0):
    f0=min(f0,FS/2-1);b,a=coeff("lp",f0,-3);_,h=signal.freqz(b,a,F,fs=FS);return np.abs(h)**2
# BS.1770 K weighting, 48 kHz
kb1,ka1=[1.53512485958697,-2.69169618940638,1.19839281085285],[1,-1.69065929318241,.73248077421585]
kb2,ka2=[1,-2,1],[1,-1.99004745483398,.99007225036621]
K=np.abs(signal.freqz(kb1,ka1,F,fs=FS)[1]*signal.freqz(kb2,ka2,F,fs=FS)[1])**2
PH=(F/300)**2/(1+(F/300)**2);PH=PH**4  # phone speaker, as in tests/browser-sound.mjs (four 1-pole high-passes at 300 Hz)
psd={}
def spec(n,rate):
    key=(n,round(rate,4))
    if key in psd:return psd[key]
    m=B[n];r=m["rate"];out=[]
    for c in range(m["channels"]):
        x=np.fromfile(D+f"buf-{n}-{c}.f32",dtype="<f4").astype(float)[round(m["loopStart"]*r):round(m["loopEnd"]*r)]
        f,p=signal.welch(np.concatenate([x,x[:8192]]),fs=r,nperseg=8192,noverlap=6144,detrend=False)
        q=np.interp(F,f*rate,p/rate,right=0);
        out.append(q)
    psd[key]=out;return out
db=lambda p:10*math.log10(max(p,1e-20))
def comp(c):
    p=spec(c["sample"],c["rate"]);a=c["amp"]**2;w=c["way"]
    if not w:
        L=p[0]*a;R=p[-1]*a
    else:
        a*=w["gain"]**2;H=lp(w["cutoff"])
        if len(p)==1:
            x=(w["pan"]+1)/2;L=p[0]*a*H*math.cos(x*math.pi/2)**2;R=p[0]*a*H*math.sin(x*math.pi/2)**2
        else:L=p[0]*a*H;R=p[1]*a*H
    return L,R
BAND=[(0,250),(250,1000),(1000,4000),(4000,12000)]
def lufs(L,R,W=K):return -.691+db(((L+R)*W).sum()*dF)
def measure(cs):
    parts=[(c["name"],*comp(c)) for c in cs];L=sum(p[1] for p in parts);R=sum(p[2] for p in parts)
    srcs={}
    for n,l,r in parts:
        g=n
        for i in "12":
            if n.startswith("engine"+i):g="engine"+i
        q=srcs.setdefault(g,[0,0]);q[0]=q[0]+l;q[1]=q[1]+r
    top=sorted(((lufs(l,r),n) for n,(l,r) in srcs.items()),reverse=True)
    M=(L+R)
    return dict(lufs=lufs(L,R),phone=-.691+db((M*K*PH).sum()*dF),bal=db((R*K).sum())-db((L*K).sum()),rms=db(M.sum()*dF/2),
      bands=[db(M[(F>=a)&(F<b)].sum()*dF/2) for a,b in BAND],cent=(M*F*K).sum()/(M*K).sum(),top=top,L=L,R=R)
