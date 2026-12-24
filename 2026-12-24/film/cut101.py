"""python cut96.py [draft]: the ritual film. Every cut is on a bar of the music."""
import sys,subprocess,os,numpy as np
from PIL import Image
W,H,TOP,F=1920,1080,138,24;OUT=os.environ.get("OUTFILE","film101.mp4");END=98.0
B=lambda k:1.8*k-4.9
# name, begins at, first picture used
C=[("sleep",0,0),("wheel",B(6),0),("dark",9.5,0),("bat",13.1,0),("ext",16.25,0),("screens",B(14),0),("irs",B(16),0),("pfd",27.5,65),("navsw",29.3,0),("nav",31.1,0),("breath",32.45,0),("apusw",33.8,0),("apuout",35.6,0),
   ("pumps",38.3,0),("man",40.1,0),("beaconsw",41.9,0),("beacon",42.8,int(os.environ.get("BEACON",12))),("heart",44.15,0),("eng",45.5,0),("ewd",49.1,0),("fan",50.9,40),("hot",54.5,0),("master1",58.1,0),("alive",59.9,0),
   ("lightsw",61.7,0),("fire",64.0,0),("dawn",67.1,0),("hot",70.95,48),("ewd",71.3475,74),("fan",71.745,95),("alive",72.1425,18),("day",72.54,0),("saw",75.72,0),("web",77.31,0),("face",78.90,0),("card",91.61,0),(None,END,0)]
TITLES={"breath","heart","saw","web"}
OLD={"dark","screens","eng","day"} # shots of the version before that stay
NEW={"sleep","man","beacon","fire","dawn","day","face"} # with the real windows
LAST={"dawn","apuout","hot","day"} # this version
D=lambda n:("done9/" if n in LAST else "done8/" if n in NEW else "done/" if n in OLD else "done7/")+n
FX={"sleep":dict(rise=40),"dawn":dict(flash=.12),"day":dict(flash=.3),"taxi":dict(flash=.35),"blaze":dict(flash=.6)}
card=Image.open("card-end101.png").convert("RGBA");tag=Image.open("card-tag101.png").convert("RGBA")
cmd=["ffmpeg","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s",f"{W}x{H}","-r",str(F),"-i","-","-i","score101.wav","-map","0:v","-map","1:a","-t",str(END),"-c:v","libx264","-crf","19","-maxrate","7M","-bufsize","18M","-preset","medium","-pix_fmt","yuv420p","-color_primaries","bt709","-color_trc","bt709","-colorspace","bt709","-vf","scale=out_color_matrix=bt709:out_range=tv","-c:a","aac","-b:a","256k","-movflags","+faststart",
 "-metadata","title=A320 網頁駕駛艙 甦醒","-metadata","comment=Music: Vanguard, Titan by Scott Buckley, CC BY 4.0, www.scottbuckley.com.au (excerpts, Titan a semitone lower)",OUT]
def frames():
    for (n,a,s),(_,b,_) in zip(C,C[1:]):
        i0,i1=round(a*F),round(b*F)
        if n and n!="card" and n not in TITLES:
            gone=[i for i in range(s,s+i1-i0) if not os.path.exists(f"{D(n)}/{i:04d}.jpg")]
            if gone and gone!=[s+i1-i0-1]:raise SystemExit(f"{n}: missing {gone[:5]}") # one rounded frame at a cut is held
        for i in range(i1-i0):yield n,s,i,i1-i0
T_={n:Image.open(f"card-{n}.png").convert("RGBA") for n in ("breath","heart","saw","web","place","asleep")}
def lay(im,n,alpha,zoom=1.):
    """A title, with a slow push towards it, as in a trailer."""
    c=T_[n]
    if zoom!=1:
        w,h=W/zoom,H/zoom;c=c.transform((W,H),Image.AFFINE,(1/zoom,0,(W-w)/2,0,1/zoom,(H-h)/2),Image.BICUBIC)
    a=np.asarray(c.getchannel("A"),np.float32)*alpha;c=c.copy();c.putalpha(Image.fromarray(a.astype(np.uint8)));im.paste(c,(0,0),c);return im
ramp=lambda t,a,b,c,d:float(np.clip(min((t-a)/(b-a),(d-t)/(d-c)),0,1))
def picture(n,s,i,m):
    im=Image.new("RGB",(W,H))
    if n is None:return im
    if n in TITLES:return lay(im,n,ramp(i+1,0,3,m-3,m+1),1+.045*i/m)
    if n=="card":
        q=min(1,(i+1)/4);c=card.copy();c.putalpha(c.getchannel("A").point(lambda v:int(v*q)));im.paste(c,(0,0),c)
        return im if i<m-20 else Image.fromarray((np.asarray(im)*((m-i)/20)).astype(np.uint8))
    f=f"{D(n)}/{s+i:04d}.jpg";a=np.asarray(Image.open(f if os.path.exists(f) else f"{D(n)}/{s+i-1:04d}.jpg"),np.float32);k=FX.get(n,{})
    if "rise" in k:a=a*min(1,(i+1)/k["rise"])**1.5
    if "flash" in k:a=a*(1+k["flash"]*1.1*np.exp(-i/3.))
    im.paste(Image.fromarray(np.clip(a,0,255).astype(np.uint8)),(0,TOP));
    if n=="sleep":
        t=i/F;lay(im,"place",ramp(t,1.6,2.3,5.0,5.6))
    if n in("sleep","wheel"):g=tag.copy();g.putalpha(g.getchannel("A").point(lambda v:int(v*(ramp(i/F,.8,1.4,99,100) if n=="sleep" else ramp(i/F,-1,0,2.6,3.3)))));im.paste(g,(0,0),g)
    if n=="dark":lay(im,"asleep",ramp(i/F,.7,1.3,2.9,3.4),1+.05*i/m)
    return im
if __name__=="__main__":
    list(frames()) # nothing is missing before the first picture goes out
    p=subprocess.Popen(cmd,stdin=subprocess.PIPE);c=0
    for f in frames():p.stdin.write(picture(*f).tobytes());c+=1
    p.stdin.close();p.wait();print(c,c/F,"s",os.path.getsize(OUT)/1e6,"MB",p.returncode);sys.exit(p.returncode or c!=round(END*F))
