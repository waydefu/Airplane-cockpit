"""python3 picture8.py sheet | picture8.py FROM TO OUT [WIDTH]: the pictures of edit9.py, 30 a second."""
import sys,os,subprocess
from PIL import Image
sys.path.insert(0,"film");from edit9 import *
HD=os.environ.get('HD','hd/');SCALE=int(sys.argv[4]) if len(sys.argv)>4 else (640 if sys.argv[1]=="sheet" else 1920)
W=SCALE;TH=W*9//16;H=round(W*.41875/2)*2;TOP=(TH-H)//2;LOGOS=os.environ.get("LOGOS","brand9/");cache={}
CARDS=os.environ.get("CARDS","cards/");card={n[:-4]:Image.open(CARDS+n).convert("RGBA").resize((W,TH),Image.LANCZOS) for n in (os.listdir(CARDS) if os.path.isdir(CARDS) else [])}
def length(i):return float(subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",f"plan/voice/{i}.wav"],capture_output=True,text=True).stdout or 2)
SUB=[(t,t+length(i)+.3,i) for t,i,_ in VOICE if i in card];SUB=[(a,min(b,SUB[k+1][0]) if k+1<len(SUB) else b,n) for k,(a,b,n) in enumerate(SUB)]
COUNT={src(s[1]):len(os.listdir(HD+src(s[1]))) for s in SHOTS if ":" not in s[1] and os.path.isdir(HD+src(s[1]))}
NAMES={}
def load(p):
    if p not in cache:
        if len(cache)>5:cache.pop(next(iter(cache)))
        cache[p]=Image.open(p).convert("RGB")
    return cache[p]
def red(im):
    """The left navigation lamp of clip nav is red, but the camera sees only its white heart: give it its glow, where the picture has that heart."""
    import numpy as np
    z=np.asarray(im).astype(float);x0,x1,y0,y1=int(W*.43),int(W*.49),int(H*.42),int(H*.52);g=z[y0:y1,x0:x1].min(2)
    if g.max()<235:return im
    ys,xs=np.where(g>=g.max()-12);cx,cy=x0+xs.mean(),y0+ys.mean();yy,xx=np.mgrid[0:H,0:W];r=np.hypot(xx-cx,yy-cy)/W
    glow=.95*np.exp(-(r/.0055)**2)+.34*np.exp(-r/.014);core=np.exp(-(r/.0016)**2)
    z=255-(255-z)*(1-glow[...,None]*np.array([1,.10,.07]));keep=1-np.array([0,.80,.84])*(np.exp(-(r/.0045)**2)*(1-core))[...,None]
    return Image.fromarray(np.clip(z*keep,0,255).astype("uint8"))
LAMP={"navR":((270,168),(266,172),(1,.05,.03)),"navG":((294,170),(293,173),(.04,1,.34))} # where the lens is, first and last picture, of 640; its colour
def tip(im,n,k,last=78,on=18):
    """The lamp of a wing tip: the camera sees only its white heart, the eye sees red and green. Dark before picture `on`."""
    if k<on:return im
    import numpy as np
    (a,b),(c,d),col=LAMP[n];u=min(1,k/last);q=im.width/640;x0,y0=(a+(c-a)*u)*q,(b+(d-b)*u)*q;z=np.asarray(im).astype(float)
    y,x=np.mgrid[0:im.height,0:im.width];r=np.hypot(x-x0,y-y0)/q;s=(k-on)/FPS;up=1+.9*np.exp(-s/.10);col=np.array(col)
    g=np.clip(up*(.80*np.exp(-(r/7)**2)+.42*np.exp(-r/17)+.13*np.exp(-r/70)),0,1)[...,None]
    near=np.exp(-(r/9)**2)[...,None];core=np.exp(-(r/2.6)**2)[...,None]
    z=z*(1-near*(1-col)*.95);z=255-(255-z)*(1-g*col);z=z+(255-z)*core*.8
    return Image.fromarray(np.clip(z,0,255).astype("uint8"))
def picture(i,t):
    """Shot i at second t of the film, as the wide picture; None for black."""
    t0,s,a,v,d=SHOTS[i];x=t-t0;f=Image.new("RGB",(W,TH))
    if s.startswith("logo:"):
        p=LOGOS+s[5:];k=max(0,min(NAMES.setdefault(p,len(os.listdir(p)))-1,int((a+x)*FPS+.01)));return load(f"{p}/{k:04d}.png").resize((W,TH),Image.LANCZOS)
    n=src(s);c=COUNT.get(n,0)
    if not c:return f
    k=max(1,min(c-1,int(round((start(a)+x*v)*FPS))));im=load(f"{HD}{n}/{k:04d}.jpg")
    if im.size!=(W,H):im=im.resize((W,H),Image.LANCZOS)
    if n=="nav":im=red(im)
    if n in LAMP:im=tip(im,n,k)
    for hit,k in ((HIT,.9),(POWER,.8)): # the eye is not ready for so much light
        if 0<=t-hit<.2 and n in ("line","power"):im=im.point(lambda q,e=1+k*(1-(t-hit)/.2):min(255,int(q*e)))
    f.paste(im,(0,TOP));return f
def frame(t):
    i=max(k for k,s in enumerate(SHOTS) if s[0]<=t+1e-6);t0,s,a,v,d=SHOTS[i];f=picture(i,t)
    if d and t-t0<d:u=(t-t0)/d;f=Image.blend(picture(i-1,t),f,u*u*(3-2*u))
    if s=="logo:credits":g=min(1,(END-t)/.6);f=f.point(lambda q:int(q*max(0,g)))
    for k,(p,q,*_) in enumerate(STAMP):
        if p<=t<q:put(f,"stamp%d"%k,min(1,(t-p)/.25,(q-t)/.4))
    for p,q,n in SUB:
        if p<=t<q:put(f,n,min(1,(t-p)/.08,(q-t)/.12))
    return f
def put(f,n,a):
    c=card.get(n)
    if not c:return
    if a<1:c=c.copy();c.putalpha(c.getchannel("A").point(lambda q:int(q*max(0,a))))
    f.paste(c,(0,0),c)
if __name__=="__main__":
    if sys.argv[1]=="sheet":
        ts=[min((SHOTS[i+1][0] if i+1<len(SHOTS) else END)-.04,s[0]+(((SHOTS[i+1][0] if i+1<len(SHOTS) else END)-s[0])*.62)) for i,s in enumerate(SHOTS)];C=8;im=Image.new("RGB",(320*C,182*((len(ts)+C-1)//C)))
        for i,t in enumerate(ts):im.paste(frame(t).resize((320,180)),((i%C)*320,(i//C)*182))
        im.save("edit.jpg",quality=88);sys.exit()
    a,b,o=float(sys.argv[1]),float(sys.argv[2]),sys.argv[3]
    p=subprocess.Popen(["ffmpeg","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s",f"{W}x{TH}","-r",str(FPS),"-i","-","-c:v","libx264","-crf","13","-preset","veryfast","-pix_fmt","yuv420p",o],stdin=subprocess.PIPE)
    for k in range(int(round(a*FPS)),int(round(b*FPS))):p.stdin.write(frame(k/FPS).tobytes())
    p.stdin.close();p.wait()
