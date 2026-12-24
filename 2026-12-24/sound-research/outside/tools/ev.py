import sys;sys.path.insert(0,sys.argv[1]);from an import *
p,t0,t1=sys.argv[2],float(sys.argv[3]),float(sys.argv[4]);dt=float(sys.argv[5]) if len(sys.argv)>5 else .5
x=load(p)[int(t0*SR):int(t1*SR)]
n=4096;P=sum(spec(x[:,c]*.7071,n)[0] for c in(0,1));f=np.fft.rfftfreq(n,1/SR);a=10**(A(f)/10)
s=max(1,round(dt*SR/n));print(p,'t LA 63 125 250 500 1k 2k 4k 8k centroid tones')
for i in range(0,len(P)-s+1,s):
    q=P[i:i+s].mean(0);b=bands(q,f);sm=np.convolve(q,np.ones(31)/31,'same');r=db(q/sm);idx=[j for j in np.argsort(-r) if 150<f[j]<8000 and r[j]>7][:3]
    print('%6.1f %6.1f '%(t0+i*n/SR,db((q*a).sum())),*['%4.0f'%v for v in b[1:9]],' %5.0f '%((f*q*a).sum()/(q*a).sum()),*['%.0f(+%.0f)'%(f[j],r[j]) for j in idx])
