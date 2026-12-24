import math
L=math.log10
def s(l): return 10*L(sum(10**(x/10) for x in l))
def aw(f):
    x=f*f; return 20*L(12194**2*x*x/((x+20.6**2)*math.sqrt((x+107.7**2)*(x+737.9**2))*(x+12194**2)))+2
F=[31.5,63,125,250,500,1000,2000,4000,8000]
for n,v in dict(ceo=[124,124,128,125,123,123,122,121,117],neo=[118,118,121,123,123,121,118,120,117],b747=[125,125,130,135,133,135,133,136,128],b787=[126,126,132,132,127,120,120,120,119]).items():
    print(n,'sum',round(s(v),1),'if linear: dBA',round(s([x+aw(f) for f,x in zip(F,v)]),1),'if A: linear total',round(s([x-aw(f) for f,x in zip(F,v)]),1),'(63-8k)',round(s([x-aw(f) for f,x in zip(F,v)][1:]),1))
    print('   A-bands if linear',[round(x+aw(f)) for f,x in zip(F,v)])
# K weighting
def bq(b,a,f,fs=48000):
    import cmath
    z=cmath.exp(-2j*math.pi*f/fs); return abs((b[0]+b[1]*z+b[2]*z*z)/(1+a[0]*z+a[1]*z*z))
def K(f):
    return 20*L(bq([1.53512485958697,-2.69169618940638,1.19839281085285],[-1.69065929318241,.73248077421585],f)*bq([1,-2,1],[-1.99004745483398,.99007225036621],f))
f3=[40,50,63,80,100,125,160,200,250,315,400,500,630,800,1000,1250,1600,2000,2500,3150,4000,5000,6300,8000]
cab=[78,83,88,84,80,81,81,80,79,77,75,73,71,67,65,61,57,53,50,46,47,45,42,40]
for lo in (40,315,400,500,800):
    k=[i for i,f in enumerate(f3) if f>=lo]
    print(lo,'Z',round(s([cab[i] for i in k]),1),'A',round(s([cab[i]+aw(f3[i]) for i in k]),1),'K',round(s([cab[i]+K(f3[i]) for i in k]),1))
def sor(p):
    r=math.pi*p/180
    return 2329.44-8.0573*p+11.51*math.exp(r)-3.4601*p/math.log(r)-17403338.3*math.log(r)/p**2
print([(p,round(sor(p),1)) for p in (90,100,110,120,130,140,150,160,170,179.9)])
# composite TL through real cabin wall from HAW fig 8, open area
print('phone 2nd-order high-pass')
for fc in (300,500,800,1000):
    h=[20*L((f/fc)**2/math.sqrt(1+(f/fc)**4)) for f in f3]
    print(fc,'Z',round(s([c+q for c,q in zip(cab,h)]),1),'A',round(s([c+q+aw(f) for c,q,f in zip(cab,h,f3)]),1),'K',round(s([c+q+K(f) for c,q,f in zip(cab,h,f3)]),1))
