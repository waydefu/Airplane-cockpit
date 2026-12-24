import numpy as np, json
BANDS=[(20,150),(150,400),(400,2000),(2000,6000),(6000,24000)]
db=lambda p:10*np.log10(np.maximum(p,1e-14))
def spec(x,rate,n=None):
    n=n or min(len(x),int(rate*1.0)); w=np.hanning(n); h=max(1,n//2); P=0;c=0
    for i in range(0,len(x)-n+1,h): P=P+np.abs(np.fft.rfft(x[i:i+n]*w))**2;c+=1
    P=P/c/(w**2).sum()/n*2; return np.fft.rfftfreq(n,1/rate),P  # sum(P)=mean square
def whole(x,rate):
    n=1<<int(np.ceil(np.log2(len(x))));X=np.abs(np.fft.rfft(x,n))**2/len(x)/n*2; return np.fft.rfftfreq(n,1/rate),X
def aw(f):
    f=np.maximum(f,1e-3)**2; r=12194**2*f**2/((f+20.6**2)*np.sqrt((f+107.7**2)*(f+737.9**2))*(f+12194**2)); return r**2*10**.2
def kw(f): # BS.1770 at 48 kHz coefficients
    z=np.exp(-2j*np.pi*f/48000)
    a=(1.53512485958697-2.69169618940638*z+1.19839281085285*z*z)/(1-1.69065929318241*z+.73248077421585*z*z)
    b=(1-2*z+z*z)/(1-1.99004745483398*z+.99007225036621*z*z); return np.abs(a*b)**2
def measure(chs,rate):
    """chs: list of channels; power is the mean of channels, LUFS the sum as BS.1770."""
    P=0
    for x in chs: f,p=whole(x,rate);P=P+p
    M=P/len(chs)
    b=[db(M[(f>=a)&(f<c)].sum()) for a,c in BANDS]
    return dict(rms=db(M[f>=20].sum()),peak=20*np.log10(max(np.abs(x).max() for x in chs)+1e-9),lufs=-.691+db((P*kw(f)).sum()*(2 if len(chs)==1 else 1)),dba=db((M*aw(f)).sum()),bands=b,a300=db(M[f>=300].sum()),a400=db(M[f>=400].sum()))
def tones(x,rate,least=9,n=None):
    f,P=spec(x,rate,n or min(len(x),int(rate*2)));L=db(P);out=[]
    for i in range(2,len(f)-2):
        if f[i]<25 or f[i]>rate*.46: continue
        if P[i]<P[i-2:i+3].max(): continue
        near=(f>f[i]/1.19)&(f<f[i]*1.19)&(np.abs(f-f[i])>max(4,.02*f[i]))
        if near.sum()<6: continue
        pr=L[i]-np.median(L[near])
        if pr>=least: out.append((float(f[i]),float(pr),float(db(P[max(0,i-2):i+3].sum()))))
    return sorted(out,key=lambda t:-t[2])
def env(x,rate,ms=100):
    n=int(rate*ms/1000);m=len(x)//n; return db((x[:m*n].reshape(m,n)**2).mean(1))
def seam(x,rate):
    """x one loop. jump at the seam against ordinary sample steps; flux at seam against others"""
    d=np.abs(np.diff(x));j=abs(x[0]-x[-1]);y=np.concatenate([x,x]);n=int(rate*.046)//2*2;w=np.hanning(n)
    def mag(c): return db(np.abs(np.fft.rfft(y[c-n:c]*w))**2+1e-12),db(np.abs(np.fft.rfft(y[c:c+n]*w))**2+1e-12)
    def flux(c): a,b=mag(c);return np.abs(a-b)[2:n//4].mean()
    rng=np.random.default_rng(1);o=np.array([flux(int(c)) for c in rng.integers(n,len(x)-n,300)]);s=flux(len(x))
    return dict(jump_pct=float((d<j).mean()*100),flux_pct=float((o<s).mean()*100))
def load(name,ch): return np.fromfile("raw/"+name+".f32",np.float32).astype(float).reshape(-1,ch).T
