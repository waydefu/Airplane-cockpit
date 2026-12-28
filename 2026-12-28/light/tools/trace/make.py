# 產生：參考（螢幕座標的追蹤結果）與樣品（兩塊面板的小圖），都存成 PNG：R=sqrt(到達的窗光/0.4)、G=其中天空比例
import numpy as np,json,os,sys
from PIL import Image
from scipy.ndimage import gaussian_filter as G,median_filter,distance_transform_edt as D
TOP=.4
def enc(R,S,Z=None):return Image.fromarray(np.stack([np.clip(np.sqrt(R/TOP),0,1)*255,S*255,np.zeros_like(R) if Z is None else np.clip(Z/.064,0,1)*255],-1).round().astype("u1"))
def rd(f,h,w,s=12,edge=False):
    a=np.fromfile(f,"f4").reshape(h,w,8);d=a[...,0]+a[...,1];b=np.clip(a[...,2]+a[...,3]-d,0,.1);ok=(a[...,5]>.12)*1.
    # 反彈光很柔和：只在同一個方向、相近深度的點之間抹平
    if edge:
        out=np.zeros_like(b);w_=np.zeros_like(b)
        for q in np.unique(np.round(a[...,7]*6)):
            m=(np.round(a[...,7]*6)==q)*ok;g=G(m,s);out+=np.where(np.round(a[...,7]*6)==q,G(b*m,s)/np.maximum(g,1e-4),0)
        b=out
    else:b=G(b*ok,s)/np.maximum(G(ok,s),1e-3)
    R=np.minimum(d+b,3);return a,R,np.clip((a[...,0]+b*.6*(a[...,0]>a[...,1])+b*.2*(a[...,0]<=a[...,1]))/np.maximum(R,1e-6),0,1)
for n,f,h in(("ref-ov","ov2","ovh"),("ref-pe","pe","peh"),("ref-co","co","co")):
    f=h if os.path.exists(f"gi/{h}.f32") else f;a,R,S=rd(f"gi/{f}.f32",409,960,6,True);enc(R,S).save(f"gi/{n}.png");print(n,"用",f)
W=600;at=Image.new("RGB",(W,600));ox=[(0,0),(0,325)]
for (n,w,h),(x,y) in zip((("oh",590,320),("pd",420,270)),ox):
    a,R,S=rd(f"gi/{n}2.f32" if os.path.exists(f"gi/{n}2.f32") else f"gi/{n}.f32",h,w,25);bad=(a[...,5]<=0)
    # 藏在旋鈕或按鈕底下的點全黑，會滲到旁邊：改用最近的看得到的點
    bad|=(a[...,5]<.12);P=np.fromfile(f'gi/{n}.pts','f4').reshape(h,w,6);HT=np.where(P[...,0]<.04,P[...,0]*.16+P[...,1]*.987,P[...,1]) if n=='pd' else P[...,0]*.363-P[...,1]*.932;HT-=-.16 if n=='pd' else -.935;i=D(bad,return_distances=False,return_indices=True);R=R[tuple(i)];S=S[tuple(i)];hi=D(~P[...,3:].any(-1),return_distances=False,return_indices=True);HT=HT[tuple(hi)];md=median_filter(R,3);R=np.where(R>1.35*md,md,R);R=G(R,.55);Q=G(R,30,mode='nearest');R=np.minimum(R*np.clip(R/Q,.15,1.6),TOP)
    at.paste(enc(R,S,HT),(x,y))
at.save("gi/atlas.png",optimize=True);at.save("gi/atlas.webp",quality=88,method=6);at.save("gi/atlas-l.webp",lossless=True,method=6)
for f in("atlas.png","atlas.webp","atlas-l.webp"):print(f,os.path.getsize("gi/"+f))
