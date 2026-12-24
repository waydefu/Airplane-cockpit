import math
def alpha(f,T=25,h=75,p=101.325):
    TK=T+273.15;T0=293.15;psat=10**(-6.8346*(273.16/TK)**1.261+4.6151);H=h*psat*101.325/p
    pr=p/101.325;fO=pr*(24+4.04e4*H*(0.02+H)/(0.391+H));fN=pr*(TK/T0)**-.5*(9+280*H*math.exp(-4.170*((TK/T0)**(-1/3)-1)))
    return 8.686*f*f*(1.84e-11/pr*(TK/T0)**.5+(TK/T0)**-2.5*(0.01275*math.exp(-2239.1/TK)/(fO+f*f/fO)+0.1068*math.exp(-3352/TK)/(fN+f*f/fN)))*1000
F=[63,125,250,500,1000,2000,4000,8000]
for T,h in((10,70),(20,70),(25,75),(33,60)): print(T,h,[round(alpha(f,T,h),1) for f in F],'dB/km')
LAM=lambda l:1.089*(1-math.exp(-.00274*l)) if l<914 else 1
neo=[118,121,123,123,121,118,120,117];ceo=[124,128,125,123,123,122,121,117]
esum=lambda v:10*math.log10(sum(10**(x/10) for x in v))
print('check LwA',esum(neo),esum(ceo))
print('A-weighted oct levels, neo, soft-ground overall term separately')
for d in(50,100,200,300,500,800,1000,1500):
    geo=20*math.log10(d)+8;b=[w-geo-alpha(f)*d/1000 for w,f in zip(neo,F)];c=[w-geo-alpha(f)*d/1000 for w,f in zip(ceo,F)]
    print(d,'neo %.0f ceo %.0f'%(esum(b),esum(c)),[round(x) for x in b],'lateral att max %.1f'%(10.857*LAM(d)),'delay %.2f s'%(d/346))
for v in(8,60,70,75): print(v,'m/s doppler',346/(346-v),346/(346+v),'semitones',12*math.log2((346+v)/(346-v)))
a=[1184,829];r=a[0]/a[1];print('v from tones',346*(r-1)/(r+1),'f0',2*a[0]*a[1]/sum(a))
# recorder distances from rwy10 threshold
la,lo=25+4/60+12.18/3600,121+32/60+22.64/3600;la2,lo2=25+4/60+8.89/3600,121+33/60+55.53/3600
mx=111320*math.cos(math.radians(25.07));my=110770
ux,uy=(lo2-lo)*mx,(la2-la)*my;L=math.hypot(ux,uy);ux/=L;uy/=L
for n,a,o in(('21618',25.070235604635,121.53665855527),('21629',25.070212524236,121.53716683388),('21654',25.070191873348,121.53759598732),('21667 night',25.070098336931,121.53840065002),('21754',25.070268403091,121.53425931931),('21909 hwy',25.074615942812,121.52701199055),('21894 hwy',25.075913250833,121.52305170894),('15771 deck',25.064356035929,121.55185192823),('21710',0,0)):
    x,y=(o-lo)*mx,(a-la)*my;print(n,'along %.0f across %.0f'%(x*ux+y*uy,-x*uy+y*ux),'height 3deg+15m %.0f'%(15+max(0,-(x*ux+y*uy))*math.tan(math.radians(3))))
