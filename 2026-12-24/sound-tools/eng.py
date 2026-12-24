from spec import *
def P(n):return spec(load(n)[int(1.5*FS):int(3.9*FS)])
f,a=P("work-still-idle-captain");_,b=P("work-still-noeng-captain");d=np.maximum(a-b,0);T=d[f>20].sum()
print("engines alone, octaves rel to total:"," ".join("%.0f"%db(d[(f>=c/2**.5)&(f<c*2**.5)].sum()/T) for c in OC),"total %.1f others %.1f"%(db(T),db(b[f>20].sum())))
print("853381 -18 -12 -5 -3 -11 -24 -28 -37")
