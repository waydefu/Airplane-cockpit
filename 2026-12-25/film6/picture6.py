import sys,os,subprocess,numpy as np
from PIL import Image
sys.path.insert(0,"film");from edit6 import *
FPS=24;TOP=32;W,H=640,268
card={n[:-4]:Image.open("cards/"+n).convert("RGBA") for n in os.listdir("cards")}
START={"a":13,"b":45,"c":78.5};cache={}
def load(p):
    if cache.get("p")!=p:cache["p"],cache["i"]=p,Image.open(p).convert("RGB")
    return cache["i"]
page=Image.open("plan/page-a.png").convert("RGB")
ease=lambda u:u*u*(3-2*u)
def browser(t):
    """The picture shrinks until one sees that it stands in a window with an address."""
    u=ease(min(1,max(0,(t-1.6)/1.7)));im=Image.new("RGB",(W,H),(24,25,29))
    bw,bh=1280,720;bar=58;win=Image.new("RGB",(bw,bh+bar),(41,43,49));win.paste(page,(0,bar))
    from PIL import ImageDraw,ImageFont
    d=ImageDraw.Draw(win)
    for i,c in enumerate(((236,106,94),(245,191,79),(98,197,84))):d.ellipse((22+i*30,20,40+i*30,38),fill=c)
    d.rounded_rectangle((150,11,1130,47),18,fill=(28,29,33));d.text((178,15),"https://waydefu.github.io/Airplane-cockpit/",font=ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",21),fill=(210,212,216))
    z0=W/(1280*.56);z1=H*.93/(bh+bar);z=z0*(z1/z0)**u;cx=640+(640-640)*u;cy=(bar+330)*(1-u)+(bh+bar)/2*u
    x0,y0=cx-W/2/z,cy-H/2/z
    out=win.transform((W,H),Image.AFFINE,(1/z,0,x0,0,1/z,y0),Image.BICUBIC,fillcolor=(24,25,29))
    if t>2.9: # the pointer goes to 看機外 and presses it
        v=ease(min(1,(t-2.9)/1.5));px,py=(900*(1-v)+70*v,520*(1-v)+(80)*v);X,Y=(px-x0)*z,(py+bar-y0)*z;d=ImageDraw.Draw(out)
        if 4.7<t<4.95:d.ellipse((X-9,Y-9,X+9,Y+9),outline=(255,255,255))
        d.polygon([(X,Y),(X,Y+14),(X+4,Y+10.5),(X+9.5,Y+10)],fill=(255,255,255),outline=(0,0,0))
    return out
def shot(t):
    i=max(k for k,s in enumerate(SHOTS) if s[0]<=t+1e-6);t0,src,a,v,c0,c1=SHOTS[i];t1=SHOTS[i+1][0] if i+1<len(SHOTS) else END;x=t-t0
    if src is None or src.startswith("card"):return None,src,x,t1-t
    if src=="page":return browser(x),src,x,t1-t
    if src.startswith("five"):
        l=src[-1];k=int(round((a+x*v-START[l])*24))+1;im=load(f"five/{l}{k:04d}.jpg")
    else:
        d="clips/"+src;n=len(os.listdir(d));im=load(f"{d}/{min(n-1,int((a+x*v)*12)):04d}.jpg")
    u=x/(t1-t0);z,cx,cy=[p+(q-p)*u for p,q in zip(c0,c1)]
    if z!=1 or im.size!=(W,H):
        w,h=im.width/z,im.height/z;l=min(max(0,cx*im.width-w/2),im.width-w);o=min(max(0,cy*im.height-h/2),im.height-h);im=im.resize((W,H),Image.LANCZOS if z<1.5 else Image.BICUBIC,box=(l,o,l+w,o+h))
    return im,src,x,t1-t
def paste(f,name,a,dy=0):
    c=card[name]
    if a<1:c=c.copy();c.putalpha(c.getchannel("A").point(lambda q:int(q*a)))
    f.paste(c,(0,dy),c)
def frame(t):
    f=Image.new("RGB",(640,360));im,src,x,left=shot(t)
    if im:
        g=1.
        if src=="dawn" and left<.0:g=0
        if src=="dawn" and left<1.2:g=left/1.2
        if src=="five:c" and left<.6:g=left/.6
        if src=="sleep2" and x<1.2:g=x/1.2
        if g<1:im=im.point(lambda q:int(q*max(0,g)))
        f.paste(im,(0,TOP))
    if src and src.startswith("card:"):paste(f,src[5:],min(1,x/.08+.2,left/.08+.2))
    elif src and src.startswith("card"):paste(f,src,min(1,x/.4,left/.4))
    for n,a,b in CARDS:
        if a<=t<b:paste(f,n,min(1,(t-a)/.15,(b-t)/.25))
    return f
if __name__=="__main__":
    if sys.argv[1]=="sheet":
        ts=[(s[0]+(SHOTS[i+1][0] if i+1<len(SHOTS) else END))/2 for i,s in enumerate(SHOTS)];C=8;im=Image.new("RGB",(320*C,182*((len(ts)+C-1)//C)))
        for i,t in enumerate(ts):im.paste(frame(t).resize((320,180)),((i%C)*320,(i//C)*182))
        im.save("edit.jpg",quality=85);sys.exit()
    a,b,o=float(sys.argv[1]),float(sys.argv[2]),sys.argv[3]
    p=subprocess.Popen(["ffmpeg","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s","640x360","-r","24","-i","-","-c:v","libx264","-crf","12","-preset","veryfast","-pix_fmt","yuv420p",o],stdin=subprocess.PIPE)
    for k in range(int(round(a*24)),int(round(b*24))):p.stdin.write(frame(k/24).tobytes())
    p.stdin.close();p.wait()
