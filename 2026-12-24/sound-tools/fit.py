import numpy as np,subprocess
from scipy.optimize import nnls,minimize
R=24000
f=np.geomspace(20,11900,1500);df=np.gradient(f)
def biq(t,fc,Q=.7):
    w=2*np.pi*fc/R;c=np.cos(w);z=np.exp(-2j*np.pi*f/R)
    if t=="bp":
        al=np.sin(w)/(2*Q);return (al-al*z*z)/((1+al)-2*c*z+(1-al)*z*z)
    al=np.sin(w)/(2*10**(Q/20))
    b=((1-c)/2,1-c) if t=="lp" else ((1+c)/2,-(1+c))
    return (b[0]+b[1]*z+b[0]*z*z)/((1+al)-2*c*z+(1-al)*z*z)
OCT=np.array([63,125,250,500,1000,2000,4000,8000])
octs=lambda P:np.array([10*np.log10((P*df)[(f>=c/2**.5)&(f<c*2**.5)].sum()+1e-20) for c in OCT])
def fit(name,target,lps,final,hp=35):
    H=np.array([biq("lp",c) for c in lps])*biq("hp",hp)
    if final:H=H*biq("lp",final)
    t=np.array(target,float);t-=10*np.log10((10**(t/10)).sum())
    P=lambda l:np.abs((10**(l/20))@H)**2
    def e(l):
        o=octs(P(l));return ((o-10*np.log10((10**(o/10)).sum())-t)**2*np.array([1,1,1,1,1,1,.5,.2])).sum()+1e-4*(l.mean()**2)
    r=min((minimize(e,x0,method="Nelder-Mead",options=dict(maxiter=3000,fatol=1e-4)) for x0 in (np.zeros(len(lps)),-6.*np.arange(len(lps)))),key=lambda r:r.fun);l=r.x;p=P(l)
    lev=10**(l/20)/((p*df).sum()/3/12000)**.5*.2
    print(name,"final",final,[[c,float("%.3g"%v)] for c,v in zip(lps,lev)],np.round(octs(p)-10*np.log10((p*df).sum()),1),">400 %.1f"%(10*np.log10((p*df)[f>400].sum()/(p*df).sum())))
T=[-13,-11,-9,-6,-10,-23,-29,-38]
for final in (900,1200,1500):fit("rumble",T,[110,500],final,45)
fit("rumble",T,[130,700,4000],None,45);fit("rumble",T,[130,500,1500],None,45)
fit("road",[-4,-9,-11,-12,-13,-17,-27,-39],[70,250,900,2500],None)
