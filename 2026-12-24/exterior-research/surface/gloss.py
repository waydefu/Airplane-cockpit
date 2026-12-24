# ASTM D523-style 60 deg gloss of a GGX dielectric n=1.5 (black base: specular only), roughness r -> alpha=r^2 as in the game shader
import numpy as np
rng=np.random.default_rng(1);N=2_000_000
def F(c,n):
    s=np.sqrt(1-(1-c*c)/n**2);a=(c-n*s)/(c+n*s);b=(s-n*c)/(s+n*c);return (a*a+b*b)/2
def gloss(r,n=1.5,ti=60,ap=(4.4,11.7)):
    a=r*r;th=np.radians(ti);l=np.array([np.sin(th),0,np.cos(th)])
    # visible-normal sampling (Heitz)
    if a==0: fr=1.0;val=F(np.cos(th),n)
    else:
        v=np.array([a*l[0],0,l[2]]);v/=np.linalg.norm(v)
        t1=np.array([0,1.,0]) ;t2=np.cross(v,t1)
        u,w=rng.random(N),rng.random(N);R=np.sqrt(u);p=2*np.pi*w
        x=R*np.cos(p);y=R*np.sin(p);s=.5*(1+v[2]);y=(1-s)*np.sqrt(1-x*x)+s*y
        nh=x[:,None]*t1+y[:,None]*t2+np.sqrt(np.maximum(0,1-x*x-y*y))[:,None]*v
        h=np.stack([a*nh[:,0],a*nh[:,1],np.maximum(0,nh[:,2])],1);h/=np.linalg.norm(h,axis=1)[:,None]
        c=h@l;o=2*c[:,None]*h-l;ok=o[:,2]>0
        lam=lambda z:(-1+np.sqrt(1+a*a*(1/np.maximum(z,1e-6)**2-1)))/2
        G=(1+lam(l[2]))/(1+lam(l[2])+lam(o[:,2]))
        inpl=np.degrees(np.arctan2(-o[:,0],o[:,2]))-ti;perp=np.degrees(np.arcsin(np.clip(o[:,1],-1,1)))
        hit=ok&(abs(inpl)<ap[0]/2)&(abs(perp)<ap[1]/2)
        val=np.sum(F(c,n)*G*hit)/N
    return 100*val/F(np.cos(th),1.567)
for r in (0,.05,.1,.12,.15,.2,.25,.3,.33,.4,.5):
    print(r,'60deg',round(gloss(r),1),'20deg',round(100*gloss(r,ti=20,ap=(1.8,3.6))/100,1))
print('F0',F(1.,1.5),'F60',F(.5,1.5),'F80',F(np.cos(np.radians(80)),1.5))
