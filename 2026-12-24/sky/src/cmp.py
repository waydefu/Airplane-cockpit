import subprocess,sys,time,numpy as np,os
from recipes import SKY
from maps import *
from PIL import Image,ImageDraw
W,H=2048,512
KEYS=('L','end','aper','z0','H','gamma','base','sigma','erode','soft','lift','fray','foot')
def bake(n,tag,**more):
    p=dict(SKY[n],**more);o=f'../out/c3-{n}-{tag}.f32';src='../out/'+n
    if not os.path.exists(o):
        t=time.time();subprocess.check_call(['../bake',f'field={src}',f'out={o}']+[f'{k}={p[k]}' for k in p if k in KEYS]+['sun=38',f'w={W}',f'h={H}'],stderr=subprocess.DEVNULL);pass
    return load(o,W,H)
def view(d,yaw,fov=62,pitch=14,w=900,h=470):
    f=.5*w/np.tan(np.radians(fov/2));x,y=np.meshgrid(np.arange(w)-w/2+.5,h/2-.5-np.arange(h));p=np.radians(pitch);Z=f*np.cos(p)-y*np.sin(p);Y=f*np.sin(p)+y*np.cos(p);r=np.sqrt(x*x+Y*Y+Z*Z)
    el=np.arcsin(Y/r);az=np.arctan2(x,Z)+np.radians(yaw)
    e,a=dirs(H,W);ys=np.interp(el.ravel(),e[::-1,0] if e[0,0]>e[-1,0] else e[:,0],np.arange(H)[::-1] if e[0,0]>e[-1,0] else np.arange(H));a0=a[0,0];da=a[0,1]-a[0,0];xs=((az.ravel()-a0)/da)%W
    x0=np.floor(xs).astype(int);y0=np.clip(np.floor(ys).astype(int),0,H-2);fx=(xs-x0)[:,None];fy=(ys-y0)[:,None];g=lambda j,i:d[j%H,i%W]
    c=(g(y0,x0)*(1-fx)+g(y0,x0+1)*fx)*(1-fy)+(g(y0+1,x0)*(1-fx)+g(y0+1,x0+1)*fx)*fy
    c=c.reshape(h,w,-1);T,s,A,dist=[c[...,i:i+1] for i in range(4)];s0=np.maximum(np.sin(el),0)[...,None]**.5
    sky=np.array([.42,.6,.86])*(1-s0)+np.array([.09,.21,.52])*s0;fog=1-np.exp(-np.maximum(dist,0)/45.);cl=s*np.array([1,.97,.9])*2.3+A*np.array([.32,.42,.58]);C=T*sky+(cl*(1-fog)+(1-T)*sky*fog)
    C=1-np.exp(-1.7*C);C=C**(1/2.0);C[el<0]=.35;return (np.clip(C,0,1)*255).astype('u1')
if __name__=='__main__':
    n=sys.argv[1];rows=[]
    vs={'old':{},**eval(sys.argv[3])}
    for tag,m in vs.items():
        d=bake(n,tag,**m);ims=[Image.fromarray(view(d,y)) for y in (80,200)]
        for im in ims: ImageDraw.Draw(im).text((8,8),n+' '+tag+str(m),fill='black')
        rows.append(np.concatenate([np.asarray(i) for i in ims],1))
    Image.fromarray(np.concatenate(rows,0)).save(sys.argv[2])
