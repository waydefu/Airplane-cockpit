"""python grade60.py SHOT LIGHT COLOUR: one picture a frame; half the way to the next one is the open shutter. No light is added: only the glow of what is bright, contrast, corners, grain."""
import sys,glob,os,cv2,numpy as np
cv2.setNumThreads(1)
from PIL import Image
from scipy.ndimage import gaussian_filter as blur
from multiprocessing import Pool
shot=sys.argv[1];lift=float(sys.argv[2]);sat=float(sys.argv[3]);cool=float(sys.argv[4]) if len(sys.argv)>4 else 0
src=sorted(glob.glob(f"film8/{shot}/*.jpg"));os.makedirs(f"done8/{shot}",exist_ok=True);H,W=804,1920;N=len(src)-1
load=lambda f:(np.asarray(Image.open(f).convert("RGB"),np.float32)/255)**2.2
yy,xx=np.mgrid[0:H,0:W].astype(np.float32);corner=(1/(1+.42*(((xx/W-.5)*1.9)**2+((yy/H-.5)*1.15)**2)))[...,None];L=np.array([.2126,.7152,.0722],np.float32)
def shutter(fa,fb,open_=.5,steps=9):
    a,b=load(fa),load(fb);g=[cv2.cvtColor((np.clip(v,0,1)**(1/2.2)*255).astype(np.uint8),cv2.COLOR_RGB2GRAY) for v in (a,b)]
    f=cv2.GaussianBlur(cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM).calc(g[0],g[1],None),(0,0),2);o=np.zeros_like(a)
    for t in np.linspace(0,open_,steps,dtype=np.float32):o+=cv2.remap(a,xx-f[...,0]*t,yy-f[...,1]*t,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    return o/steps
def one(i):
    u=np.clip((i/max(1,N-1)-.5)/.35,0,1);iris=1+.28*u*u*(3-2*u) if shot=='man' else 1   # the lens opens for the whole picture once the sun is behind it
    x=shutter(src[i],src[i+1])*lift*iris*np.array([1-.10*cool,1,1+.22*cool],np.float32)
    l=x@L;hot=x*np.clip((l-.42)/.5,0,1)[...,None];small=np.asarray(hot[:H//4*4].reshape(H//4,4,W//4,4,3).mean((1,3)));g=sum(w*np.stack([blur(small[...,c],s) for c in range(3)],2) for w,s in ((.24,3),(.18,11),(.16,34)))
    g=g.repeat(4,0).repeat(4,1);x=(x+np.stack([blur(g[...,c],2) for c in range(3)],2)*.6)*corner
    x=np.where(x>.5,.5+.62*(1-np.exp(-(x-.5)/.62)),x);x=x*(1+x/6.)/(1+x*.62)*1.32
    y=np.clip(x,0,None)**(1/2.2);k=y@L;y=k[...,None]+(y-k[...,None])*sat;y=y+.55*(y*y*(3-2*np.clip(y,0,1))-y)*.55
    t=np.clip(k,0,1)[...,None];y=y+(1-t)**3*np.array([-.012,.002,.016],np.float32)+t*t*np.array([.018,.004,-.02],np.float32)
    n=blur(np.random.default_rng(i).standard_normal((H,W)).astype(np.float32),.7)[...,None];y=y+n*.017*(1-.6*t)
    Image.fromarray((np.clip(y,0,1)*255+.5).astype(np.uint8)).save(f"done8/{shot}/{i:04d}.jpg",quality=96,subsampling=0)
if __name__=="__main__":
    only=[int(v) for v in sys.argv[5].split(",")] if len(sys.argv)>5 else range(N)
    with Pool(1 if len(sys.argv)>5 else 2) as p:p.map(one,only)
    print(shot,len(only))
