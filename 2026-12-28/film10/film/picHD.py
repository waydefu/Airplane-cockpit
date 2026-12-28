"""python3 film/pic11.py OUT [WIDTH]: the pictures of edit11.py with plan/mix18.wav."""
import sys,os,subprocess
import numpy as np
from PIL import Image,ImageFilter
sys.path.insert(0,"film");from edit15 import *;from plate import hide
W=int(sys.argv[2]) if len(sys.argv)>2 else 1920;TH=W*9//16;HD=os.environ.get("HD","clipsHD/");H=round(W*.41875/2)*2;TOP=(TH-H)//2
png=lambda n:Image.open(f"cardsHD/{n}.png").convert("RGBA").resize((W,TH),Image.LANCZOS)
dur=lambda f:float(subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",f],capture_output=True,text=True,check=True).stdout)
SUB=[(t,t+dur(f)+.35,png(f"sub{i}")) for i,(t,f,d,z) in enumerate(VOICE) if z];SUB=[(a,min(b,SUB[k+1][0]) if k+1<len(SUB) else b,c) for k,(a,b,c) in enumerate(SUB)]
line,stamp=png("line"),png("stamp")
LIFT={"x_spool":1.3,"x_fan":1.3,"x_low":1.2,"x_nose":1.05,"x_rot":1.2,"x_up":1.15,"x_belly":1.4,"x_climb":1.2,"x_dawn":1.1,"x_start":1.3,"bar":1.15,"exhV":1.12,"exhB":1.05,"unplug":1.12,"pin":1.15,"clear":1.15,"chocks":1.15,"master1":1.45,"master2":1.45,"brk":1.35,"extpress":1.2,"irs":1.15,"wake":1.1,"navR":1.1,"navG":1.1,"flapL":.8,"hotB":1.12,"flapB":1.2,"glass":1.15,"n_side":1.2,"n_flyby":1.0,"n_gear":1.35,"n_wheel":1.1,"n_tele":1.1,"n_fan":1.15,"n_thumb":1.08,"n_push":1.1,"n_walk":1.08,"n_apu":1.1,"n_orbit":1.08,"n_away":1.05,"n_dawn":1.35,"n_go":1.35,"x_airA":1.1,"x_airB":1.15,"x_airC":1.1,"x_airD":1.1}
lut={n:[round(255*(q/255)**(1/g)) for q in range(256)]*3 for n,g in LIFT.items()};count={}
def put(f,c,a):
    if a<=0:return
    if a<1:c=c.copy();c.putalpha(c.getchannel("A").point(lambda q:int(q*a)))
    f.paste(c,(0,0),c)
yy,xx=np.mgrid[-1:1:H*1j,-1:1:W*1j];VIG=(1-.13*np.clip((xx**2*.75+yy**2*.45),0,1.2)**1.4)[:,:,None].astype(np.float32)
CURVE=np.array([255*np.clip((v:=q/255)+.085*np.sin(2*np.pi*(v-.5))*.62*(1 if v>.5 else .22),0,1) for q in range(256)],np.float32)
DITHER=np.random.default_rng(1).random((H,W,1)).astype(np.float32)   # so that the dark skies do not fall into steps
def grade(im):
    """one look for the whole film: a soft curve, a breath of light round the lamps, the corners a little darker"""
    w,h=im.size;s=im.resize((w//4,h//4),Image.BILINEAR);s=s.point(lambda q:max(0,q-168)*2.9);s=s.filter(ImageFilter.GaussianBlur(w/4/60)).resize((w,h),Image.BICUBIC)
    a=CURVE[np.asarray(im)];b=np.asarray(s,np.float32)*.30;a=255-(255-a)*(255-b)/255;return Image.fromarray(np.clip(a*VIG+DITHER,0,255).astype(np.uint8))
def shot(i,t):
    t0,n,a,_=SHOTS[i];f=Image.new("RGB",(W,TH))
    if n=="card:line":put(f,line,min(1,max(0,(t-P0-1.2)/1.2),max(0,(P0+5.6-t)/1.2)));return f
    if n=="card:title":p=f"cardsHD/title/{max(0,min(round((END-TITLE+.1)*30)-1,round((t-t0)*FPS))):04d}.png";put(f,Image.open(p).convert("RGBA").resize((W,TH)),1);return f
    c=count.setdefault(n,1+max(int(q[:4]) for q in os.listdir(HD+n)));k=max(1,min(c-1,round((a+t-t0)*FPS)));im=Image.open(f"{HD}{n}/{k:04d}.jpg").convert("RGB")
    im=hide(im,n,k)
    if im.size!=(W,H):im=im.resize((W,H),Image.LANCZOS)
    if n in lut:im=im.point(lut[n])
    if n=="man":g=min(1,max(0,(TITLE-.4-t)/.9));g=g*g*(3-2*g);im=im.point(lambda q:int(q*g)) if g<1 else im
    if n=="orbit" and t<2.2:g=t/2.2;g=g*g*(3-2*g);im=im.point(lambda q:int(q*g))
    f.paste(grade(im),(0,TOP));return f
def frame(t):
    i=max(k for k,s in enumerate(SHOTS) if s[0]<=t+1e-6);t0,n,a,d=SHOTS[i];f=shot(i,t)
    if d and t-t0<d:u=(t-t0)/d;f=Image.blend(shot(i-1,t),f,u*u*(3-2*u))
    x=t-HIT
    if 0<=x<.45:f=f.point(lambda q:min(255,int(q*(1+(1-x/.45)**2))))
    y=t-T(0)
    if 0<=y<.35:f=f.point(lambda q:min(255,int(q*(1+.7*(1-y/.35)**2))))
    if STAMP[0]<=t<STAMP[1]:put(f,stamp,min(1,(t-STAMP[0])/.6,(STAMP[1]-t)/.6))
    for a,b,c in SUB:
        if a<=t<b:put(f,c,min(1,(t-a)/.15,(b-t)/.3))
    g=min(1,(END-t)/1.0);return f if g>=1 else f.point(lambda q:int(q*max(0,g)))
PART=300   # ten seconds to a part: a part that is whole stays
def part(j):
    N=round(END*FPS);a,b=j*PART,min(N,(j+1)*PART);out=f"plan/hd/part{j:03d}.mp4"
    if os.path.exists(out):return j
    p=subprocess.Popen(["ffmpeg","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s",f"{W}x{TH}","-r",str(FPS),"-i","-","-c:v","libx264","-threads","2","-crf","12","-preset","veryfast","-pix_fmt","yuv420p","-colorspace","bt709","-color_primaries","bt709","-color_trc","bt709","-vf","scale=out_color_matrix=bt709:out_range=tv",out+".tmp.mp4"],stdin=subprocess.PIPE)
    for k in range(a,b):p.stdin.write(frame(k/FPS).tobytes())
    p.stdin.close()
    if p.wait()==0:os.replace(out+".tmp.mp4",out)
    print(j,flush=True);return j
if __name__=="__main__":
    from multiprocessing import Pool
    J=[int(x) for x in sys.argv[3:]] or range(-(-round(END*FPS)//PART))
    with Pool(4) as q:
        for _ in q.imap_unordered(part,J,chunksize=1):pass
    print("PARTS DONE")
