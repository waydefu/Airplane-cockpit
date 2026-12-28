import numpy as np
from PIL import Image
from scipy.optimize import least_squares
V={"03overhead":[0,.70,.09,-.155,.89,.085,38],"04parkbrk":[.31,.03,.09,.2,-.14,-.01,50],"01cockpit":[.75,.62,0,-.55,.2,0,62]}
def proj(q,P):
    e,t=q[:3],q[3:6];f=t-e;f=f/np.linalg.norm(f);r=np.array([-f[2],0,f[0]]);r/=np.linalg.norm(r);u=np.cross(r,f);d=P-e;z=d@f;k=409/np.tan(np.radians(q[6]/2));return np.stack([960+d@r/z*k,409-d@u/z*k],-1)
for n,v in V.items():
    c=np.asarray(Image.open(f"gi/pos/{n}.png").convert("RGB"),float)/255;c=np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4);P=(c-.5)*4
    y,x=np.mgrid[20:800:9,20:1900:9];p=P[y,x];ok=(np.abs(p)<1.7).all(-1)&(np.abs(P[y,x+2]-P[y,x-2]).max(-1)<.03);X=np.stack([x[ok]+.5,y[ok]+.5],-1);p=p[ok]
    q=np.array(v,float);print(n,"原本誤差",np.median(np.abs(proj(q,p)-X),0).round(1),end=" ")
    s=least_squares(lambda q:np.clip((proj(q,p)-X).ravel(),-400,400),q,loss="soft_l1",f_scale=5,x_scale=[.01]*6+[1]);print("修正後",np.median(np.abs(proj(s.x,p)-X),0).round(2),s.x.round(4).tolist())
