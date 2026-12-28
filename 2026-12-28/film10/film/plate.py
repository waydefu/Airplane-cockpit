"""Where a point of the flight deck is in the picture (same cameras as go.mjs b and dawn.mjs over)"""
import numpy as np
soft=lambda u:(u*u*(3-2*u))*.6+u*.4
C=dict(n_go=([[.36,.70,.50],[.28,.67,.50],[-2,.33,.36],[-2,.39,.40],56,53],117),n_dawn=([[.82,.87,.20],[.50,.755,.34],[-2,.02,.30],[-2,.20,.36],50,50],162),old=([[.36,.70,.50],[.28,.67,.50],[-2,.10,.36],[-2,.16,.40],56,53],117))
C["power"]=([[.44,.63,0],[.17,.50,0],[-.38,.150,0],[-.42,.165,0],57,52],264)
ease5=lambda u:u*u*u*(u*(u*6-15)+10)
def cam(n,k):
    c,N=C[n];u=min(1,k/N);e=soft(u);h=u if n=="power" else e;e=ease5(u)*.4+u*.6 if n=="power" else e;m=lambda a,b:np.array(a)+(np.array(b)-np.array(a))*e;p=m(c[0],c[1]);t=np.array(c[2])+(np.array(c[3])-np.array(c[2]))*h;z=p-t;z/=np.linalg.norm(z);x=np.cross([0,1,0],z);x/=np.linalg.norm(x);y=np.cross(z,x);return p,x,y,z,1/np.tan(np.radians(c[4]+(c[5]-c[4])*h)/2)
def project(n,k,q,W=1920,H=804):
    p,x,y,z,f=cam(n,k);d=np.array(q)-p;w=-d@z;return W/2+(d@x)/w*f*H/2,H/2-(d@y)/w*f*H/2
def on_panel(n,k,px,py,X=-.555,W=1920,H=804):
    p,x,y,z,f=cam(n,k);r=-z+x*(px-W/2)/(H/2)/f+y*(H/2-py)/(H/2)/f;s=(X-p[0])/r[0];return p+s*r

from PIL import Image,ImageFilter
def hide(im,n,k):
    """the maker's name on the small plate of the panel becomes plain plate"""
    if n not in C:return im
    W,H=im.size;z0,z1,ya,yb={"power":(.2125,.156,.3350,.3085),"n_dawn":(.227,.166,.3385,.3085),"n_go":(.240,.166,.3400,.3060)}[n];a=project(n,k,(-.555,ya,z0),W,H);b=project(n,k,(-.555,yb,z1),W,H);x0,y0,x1,y1=int(a[0]),int(a[1]),int(b[0])+1,int(b[1])+1
    if x1-x0<8 or x0<0 or y0<0 or x1>=W or y1>=H:return im
    q=im.crop((x0,y0,x1,y1));r=max(3,int((y1-y0)*.4)//2*2+1);p=q.filter(ImageFilter.MinFilter(3))
    s=np.sort(np.asarray(q,np.float32),axis=1);c=s[:,int(s.shape[1]*.25)][:,None];p=Image.fromarray(np.broadcast_to(c,(q.size[1],q.size[0],3)).clip(0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.5))
    m=Image.new("L",q.size,0);m.paste(255,(2,2,q.size[0]-2,q.size[1]-2));im.paste(p,(x0,y0),m.filter(ImageFilter.GaussianBlur(1)));return im
