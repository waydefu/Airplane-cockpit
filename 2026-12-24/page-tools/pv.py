"""python3 pv.py OUT.png FIELD[:front] EL [EL...]  quick look from low resolution drawings lo-XX (1024x256): towards the sun, beside it, away"""
import sys,os,numpy as np
import skies,make,maps
from maps import *
from skies import FIELDS
from PIL import Image
make.O='../out/'
def low(f):
    F=FIELDS[f]
    if 'light' not in F or F.get('_lo'): return
    F['_lo']=1;F['light']={r:('lo-'+q[0],q[1],1024,256) for r,q in F['light'].items() if os.path.exists(f'../out/lo-{q[0]}.f32')};F['dome']='lo-'+F['dome']
def render(f,el,hi=None,front=None,veil=None,W=560,H=330,fov=62,pitch=17,yaws=(0,90,180)):
    F=FIELDS[f];low(f);z=None
    if 'light' in F:
        p=f'../out/{f}-small.npz'
        if f not in done: make.pictures(f);done.add(f)
        z=dict(np.load(p))
    tabs,air,js=make.table(f,el,z);k=skies.look(f,el);maps.GAMMA,maps.KEEP,maps.FILM=float(k['gamma']),float(k['keep']),float(k['film'])
    r=skies.regime(f,el);V=lambda n:np.asarray(Image.open(n)).astype('f4')/255
    if z is not None: T=np.load(f'../out/{f}-t.npy').astype('f4');L=V(f'../out/{f}-light-{r}.png')**2*4;A=V(f'../out/{f}-fill.png')
    hi=hi if hi is not None else F['high'];hq=np.load(f'../out/{hi}.npy').astype('f4') if hi else None;veil=F['veil'] if veil is None else veil;out=[]
    for yaw in yaws:
        az,e=rays(W,H,fov,yaw,pitch);ee=np.maximum(e,0);u=np.abs((az+np.pi)%(2*np.pi)-np.pi)/np.pi;u=np.sqrt(u)*64;v=fv(np.degrees(ee))*64;q=[bil(t,u,v) for t in tabs]
        c=q[0]
        if hq is not None: h=at_disc(hq,ee,az)[...,None]*veil;c=c*(1-h)+q[4]*h
        if z is not None: t,s,a=[at_disc(m,ee,az)[...,None] for m in (T,L,A)];c=t*c+(1-t)*(q[1]+q[2]*s+q[3]*a)
        if front:
            FT,FL=[np.asarray(Image.open(f'../out/scud-{x}.png')).astype('f4')/255 for x in ('t','light-high')];t,s=at_disc(FT,ee,az)[...,None],at_disc(FL,ee,az)[...,None];y,g=js['front'];c=c*t+(1-t)*(q[1]*(1-.28*np.minimum(np.sin(ee)[...,None]*3,1))+q[2]*s*s*4*y+q[3]*.95*g)
        c=curve(c.reshape(-1,3)).reshape(H,W,3);c=np.clip(c,0,1);c=np.where(c<.0031308,c*12.92,1.055*c**(1/2.4)-.055);c[e<0]=.35;out.append((c*255+.5).astype('u1'))
    return np.concatenate(out,1)
done=set()
if __name__=='__main__':
    rows=[render(sys.argv[2],float(e)) for e in sys.argv[3:]];Image.fromarray(np.concatenate(rows,0)).save(sys.argv[1])
