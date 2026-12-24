# independent: deterministic quadrature in outgoing direction, D-G-F, ASTM D523 60deg aperture with .75x2.5 source
import numpy as np
def F(c,n=1.5):
    s=np.sqrt(1-(1-c*c)/n**2);a=(c-n*s)/(c+n*s);b=(s-n*c)/(s+n*c);return (a*a+b*b)/2
def g(r,schlick=False,shaderV=False):
    a=r*r;ti=np.radians(60);l=np.array([-np.sin(ti),0,np.cos(ti)]);tot=0
    src=[(x,y) for x in np.linspace(-.375,.375,5) for y in np.linspace(-1.25,1.25,7)]
    for sx,sy in src:
        x=np.radians(60+np.linspace(-2.2,2.2,401)+sx);y=np.radians(np.linspace(-5.85,5.85,601)+sy)
        X,Y=np.meshgrid(x,y,indexing='ij');o=np.stack([np.sin(X)*np.cos(Y),np.sin(Y),np.cos(X)*np.cos(Y)],-1)
        h=o+l;h/=np.linalg.norm(h,axis=-1,keepdims=True);nh=h[...,2];nl=l[2];nv=o[...,2];lh=h@l
        a2=a*a;D=a2/np.pi/(nh*nh*(a2-1)+1)**2
        V=1/(2*(nl*np.sqrt(nv*nv*(1-a2)+a2)+nv*np.sqrt(nl*nl*(1-a2)+a2)))
        if shaderV: V=.25/(lh*lh*(r+.5))
        f=D*V*(F(lh) if not schlick else .04+.96*(1-lh)**5)
        tot+=np.sum(f*nv*np.cos(Y))*(x[1]-x[0])*(y[1]-y[0])
    return 100*tot/len(src)/F(.5,1.567)
for r in (.05,.08,.1,.12,.15,.2,.33):print(r,round(g(r),1),"shader form",round(g(r,True,True),1))
for d in (0,60,80):print(d,F(np.cos(np.radians(d))))
# Fresnel with water
print(((1.5-1.333)/(2.833))**2+((.333)/2.333)**2)
