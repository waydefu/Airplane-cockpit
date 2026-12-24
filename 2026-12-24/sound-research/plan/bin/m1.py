import numpy as np
R=24000;D=__import__("os").environ["A320_WORK"]+"/sfx/plan/raw/"
db=lambda p:10*np.log10(np.maximum(p,1e-14))
def psd(x,n=48000):
    w=np.hanning(n);P=0;c=0
    for i in range(0,len(x)-n+1,n//2):P=P+np.abs(np.fft.rfft(x[i:i+n]*w))**2;c+=1
    return np.fft.rfftfreq(n,1/R),P/c/(w**2).sum()/n*2
def line(f,P,at,tol=.012):
    m=np.where(np.abs(f-at)<max(1.5,at*tol))[0];k=m[np.argmax(P[m])];near=(np.abs(f-f[k])<max(8,.12*f[k]))&(np.abs(f-f[k])>max(3,.02*f[k]))
    return f[k],db(P[max(0,k-3):k+4].sum()),db(P[k])-db(np.median(P[near]))
def show(name,a,b,mult,base):
    x=np.fromfile(D+name+".f32",np.float32)[int(a*R):int(b*R)];f,P=psd(x);n2,_,_=line(f,P,base,.02)
    print(name,a,b,"N2",n2,"rms",round(db((x**2).mean()),1),">400",round(db(P[f>400].sum()),1))
    for m in mult:
        q,l,p=line(f,P,n2*m);print("   x%.2f %.1f Hz level %.1f prominence %.1f"%(m,q,l,p))
M=[1,1.18,1.9,2,2.3,3,3.8,4,5.7,6,7.6]
M=[1,1.18,1.9,2,2.3,3,3.8,4,5.7,6]
show("r7",200,240,M,190.5);show("r7",310,370,M,190.5)
x=np.fromfile(D+"853381.f32",np.float32);e=db((x[:len(x)//R*R].reshape(-1,R)**2).mean(1));print("853381 rms per 5 s",np.round(e[::5],0).astype(int))
show("853381",0,6,M,189.2)
for a in (120,200,260):show("853381",a,a+20,M,289)
print("growl, second start, r7")
x=np.fromfile(D+"r7.f32",np.float32)
def top(a,b,lo=100,hi=1200,k=9):
    y=x[int(a*R):int(b*R)];f,P=psd(y,24000);L=db(P);out=[]
    for i in range(3,len(f)-3):
        if not lo<f[i]<hi or P[i]<P[i-2:i+3].max():continue
        near=(np.abs(f-f[i])<max(20,.15*f[i]))&(np.abs(f-f[i])>max(4,.03*f[i]));p=L[i]-np.median(L[near])
        if p>7:out.append((db(P[i-3:i+4].sum()),f[i],p))
    out.sort(reverse=True);print(a,"rms %.1f >400 %.1f |"%(db((y**2).mean()),db(P[f>400].sum()))," ".join("%.0f:%.0f(+%.0f)"%(q,l,p) for l,q,p in out[:k]))
for a in (52,58,64,72,90,100,106,110,113,116,119,122,125,128,131,134,137,140,143,150):top(a,a+2,45)
