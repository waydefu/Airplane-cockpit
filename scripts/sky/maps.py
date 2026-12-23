# SPDX-License-Identifier: GPL-2.0-only
"""Sums that the tools of this folder share: the layout of the pictures, reading of slow drawings and tables, the film curve."""
import math, numpy as np
from PIL import Image
R=math.pi/180; RE=6371.
lumv=np.array([.2126,.7152,.0722],'f4')
GAMMA=1.3; KEEP=.6; FILM=0. # set by make.py for each look
def fv(e): return (-.35+np.sqrt(.1225+2.6*np.clip(e/90,0,1)))/1.3
def bil(a,x,y,wrap=False):
    h,w=a.shape[:2]; x=x-.5; y=np.clip(y-.5,0,h-1.001); x0=np.floor(x).astype(int); y0=y.astype(int); fx=(x-x0)[...,None].astype('f4'); fy=(y-y0)[...,None].astype('f4')
    if wrap: i,i1=x0%w,(x0+1)%w
    else: i,i1=np.clip(x0,0,w-1),np.clip(x0+1,0,w-1)
    return (a[y0,i]*(1-fx)+a[y0,i1]*fx)*(1-fy)+(a[y0+1,i]*(1-fx)+a[y0+1,i1]*fx)*fy
def load(p,w,h): return np.fromfile(p,'f4').reshape(h,w,4)
def lut(p):
    o=np.fromfile(p,'f4'); return o[:4*64*64*3].reshape(4,64,64,3),o[-16:]
def rays(W,H,vfov,yaw,pitch):
    f=H/2/math.tan(vfov/2*R); x=(np.arange(W)+.5-W/2)/f; y=-(np.arange(H)+.5-H/2)/f; x,y=np.meshgrid(x,y); cp,sp=math.cos(pitch*R),math.sin(pitch*R)
    fw=cp-y*sp; up=sp+y*cp; n=np.sqrt(1+x*x+y*y); az=np.arctan2(x,fw)+yaw*R; return az,np.arcsin(up/n)      # az clockwise from the sun
def lobe(dm,sunel):
    """how much brighter the cloud gets towards the sun: middle value by angle; the picture keeps only a part of it (as a phone camera does)"""
    h,w=dm.shape[:2]; vv=(np.arange(h)+.5)/h; e=90*(.35*vv+.65*vv*vv)*R; a=((np.arange(w)+.5)/w*2-1)*np.pi
    c=np.cos(e)[:,None]*math.cos(sunel*R)*np.cos(a)[None]+np.sin(e)[:,None]*math.sin(sunel*R); an=np.degrees(np.arccos(np.clip(c,-1,1))); q=dm[...,1]/np.maximum(1-dm[...,0],1e-3); ok=(dm[...,0]<.5)&(dm[...,1]>0)
    b=np.linspace(0,180,25); m=[]
    for i in range(24):
        k=ok&(an>=b[i])&(an<b[i+1]); m.append(np.median(q[k]) if k.sum()>200 else np.nan)
    m=np.array(m); x=(b[1:]+b[:-1])/2; g=~np.isnan(m); return x,np.interp(x,x[g],m[g])
def curve(x):          # soft film curve, a little of the colour goes in the lights
    y=(x@np.array([.2126,.7152,.0722]))[...,None]; k=np.power(np.maximum(y,1e-7)/.18,GAMMA-1); x=x*k*(1-FILM)+FILM*x*np.power(np.maximum(x,1e-7)/.18,GAMMA-1); y=(x@np.array([.2126,.7152,.0722]))[...,None]; q=lambda v:1-np.exp(-v*1.05-.25*v*v); a=q(x); b=x/np.maximum(y,1e-6)*q(y); return np.clip(a*(1-KEEP)+b*KEEP,0,None)
def fill(v,o):        # where little cloud covers the sky the value fades into that of its surroundings: nothing bleeds in at the edges, and the file gets small
    def up(z):
        for ax in (0,1):
            z=np.repeat(z,2,ax); s=np.roll(z,1,ax); t=np.roll(z,-1,ax)
            if ax==0: s[0]=z[0]; t[-1]=z[-1]
            z=(s+z+t+z)*.25
        return z
    w=np.clip((o-.02)/.3,0,1).astype('f4')**2; a=v*w; lv=[(a,w)]
    while min(a.shape)>4 and not (a.shape[0]%2 or a.shape[1]%2): a,w=[(z[0::2,0::2]+z[1::2,0::2]+z[0::2,1::2]+z[1::2,1::2])*.25 for z in (a,w)]; lv.append((a,w))
    n=lv[-1]; q=n[0]/np.maximum(n[1],1e-6)
    for a,w in lv[-2::-1]: q=up(q); k=np.clip(w*4,0,1); q=a/np.maximum(w,1e-6)*k+q*(1-k)
    return q
def dirs(h,w):
    vv=(np.arange(h)+.5)/h; e=90*(.35*vv+.65*vv*vv)*R; a=((np.arange(w)+.5)/w*2-1)*np.pi; return e[:,None],a[None]
def angle(e,a,sunel): return np.degrees(np.arccos(np.clip(np.cos(e)*math.cos(sunel*R)*np.cos(a)+np.sin(e)*math.sin(sunel*R),-1,1)))
EDGE=.985             # the horizon is a circle a little inside the square picture
def disc(n):
    """height and angle from the sun (radians) of every pixel of a round picture: zenith in the middle, the sun to the right; outside the horizon goes on"""
    q=((np.arange(n)+.5)/n*2-1)/EDGE; x,y=np.meshgrid(q,q); v=np.clip(1-np.hypot(x,y),0,1); return 90*(.35*v+.65*v*v)*R,np.arctan2(y,x)
def to_disc(m,n):
    """a drawing (rows: height, columns: all around) as a round picture"""
    h,w=m.shape[:2]; e,a=disc(n); q=m[...,None] if m.ndim==2 else m; o=bil(q,(a/2/np.pi+.5)*w,fv(np.degrees(e))*h,True); return o[...,0] if m.ndim==2 else o
def at_disc(m,e,az):
    """value of a round picture in a direction"""
    n=m.shape[0]; r=(1-fv(np.degrees(np.maximum(e,0))))*EDGE; q=m[...,None] if m.ndim==2 else m; o=bil(q,(r*np.cos(az)*.5+.5)*n,(r*np.sin(az)*.5+.5)*n); return o[...,0] if m.ndim==2 else o
def way(up,d): b=RE*up; return 2*RE*d/(b+np.sqrt(b*b+2*RE*d))
def enc8(v): return Image.fromarray((np.clip(v,0,1)*255+.5).astype('u1'))
def aces(c):
    c=np.asarray(c,'f8')*2@np.array([[.59719,.07600,.02840],[.35458,.90834,.13383],[.04823,.01566,.83777]]); c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081)
    return np.clip(c@np.array([[1.60475,-.10208,-.00327],[-.53108,1.10813,-.07276],[-.07367,-.00605,1.07602]]),0,1)
def for_aces(want):    # the light that the film curve of the rest of the world turns into the same colour
    want=np.clip(want,.0005,.97); v=np.array(want,'f8')*.6
    for i in range(80): v=np.clip(v*(want/np.maximum(aces(v),1e-5))**.6,1e-6,40)
    # Near white that curve cannot be turned round for each colour alone (what is mixed with it would become green): there only the brightness is matched.
    best,err=None,None
    for p in (1.,1.25,1.5,1.75):
        q=want**p; lo,hi=np.full(want.shape[:-1]+(1,),1e-4),np.full(want.shape[:-1]+(1,),8.)
        for i in range(40): m=np.sqrt(lo*hi); up=(aces(q*m)@lumv)[...,None]<(want@lumv)[...,None]; lo=np.where(up,m,lo); hi=np.where(up,hi,m)
        w=q*np.sqrt(lo*hi); w=w*np.minimum(1,2.4/w.max(-1,keepdims=True)); e=np.abs(aces(w)-want).sum(-1,keepdims=True)
        if best is None: best,err=w,e
        else: best,err=np.where(e<err,w,best),np.minimum(e,err)
    k=np.clip((want.max(-1,keepdims=True)-.62)/.25,0,1); return v*(1-k)+best*k
def lobe_thin(dm,sunel):
    h,w=dm.shape[:2]; e,a=dirs(h,w); an=angle(e,a,sunel); o=1-dm[...,0]; ok=o>.01; b=np.linspace(0,180,25); q=dm[...,1]/np.maximum(o,1e-3); m=np.array([np.median(q[ok&(an>=b[i])&(an<b[i+1])]) if (ok&(an>=b[i])&(an<b[i+1])).sum()>200 else np.nan for i in range(24)]); x=(b[1:]+b[:-1])/2; g=~np.isnan(m); return x,np.interp(x,x[g],m[g])
