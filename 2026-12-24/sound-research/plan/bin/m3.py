import numpy as np
db=lambda p:10*np.log10(np.maximum(p,1e-14));A=__import__("os").environ["A320_WORK"]+"/sfx/audit/raw/";R=24000
x=np.fromfile(A+"line2.f32",np.float32).reshape(-1,2).astype(float);print("line2 seconds",len(x)/R)
def psd(y):
    n=R//2;w=np.hanning(n);P=0;c=0
    for i in range(0,len(y)-n+1,n//2):P=P+np.abs(np.fft.rfft(y[i:i+n]*w))**2;c+=1
    return np.fft.rfftfreq(n,1/R),P/c/(w**2).sum()/n*2
def m(y):
    f,P=psd(y);return db(P.sum()),db(P[f>400].sum())
n2t=lambda t:np.interp(t,[4,15,20,25,30,35,40,45,50,55],[0,19,28,34,39,45,51,56,62,68])
t=np.arange(len(x))/R;n2=n2t(t)
f0=np.interp(n2,[31,33,36,39,42,44,47,50,52,55],[136,140,142,147,151,155,162,173,193,197])
lev=np.interp(n2,[31,34,38,50,53,55],[0,.6,1,1,.6,0]);lev[(t>60)]=0;ph=2*np.pi*np.cumsum(f0)/R
def growl(db0,parts):return lev*sum(10**((db0+l)/20)*2**.5*np.sin(k*ph) for k,l in parts)
real=[(1,0),(2,0),(3,-8)];phone=[(1,0),(2,0),(3,-3),(4,-7)]
print("t   N2 | now total >400 | growl -30, partials as measured | growl -30, more 3rd and 4th | same with starter air 4 dB lower: see text")
g1=growl(-33,real);g2=growl(-33,phone)
for a in (16,22,26,30,34,38,42,46,52,62):
    s=slice(a*R,(a+3)*R);y=x[s].mean(1);p=m(y);q=m(y+g1[s]);r=m(y+g2[s]);print(a,"%.0f | %.1f %.1f | %.1f %.1f | %.1f %.1f"%(n2[s].mean(),*p,*q,*r))
