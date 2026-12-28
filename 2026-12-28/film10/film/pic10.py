import sys,os,subprocess
from PIL import Image
sys.path.insert(0,"film");from edit10 import *
W=int(sys.argv[2]) if len(sys.argv)>2 else 640;TH=W*9//16;HD=os.environ.get("HD","clips/");H=round(W*.41875/2)*2;TOP=(TH-H)//2
import numpy as np
sub=Image.open("plan/sub0.png").convert("RGBA").resize((W,TH),Image.LANCZOS);s0,s1=VOICE[0][0],VOICE[0][0]+4.6
LIFT={"x_spool":1.3,"x_fan":1.3,"x_low":1.2,"x_nose":1.05,"x_rot":1.2,"x_up":1.15,"x_belly":1.2,"x_climb":1.2}   # a little more light in the shadows
lut={n:[round(255*(q/255)**(1/g)) for q in range(256)]*3 for n,g in LIFT.items()}
def shot(i,t):
    t0,n,a,_=SHOTS[i];d=HD+n;c=len(os.listdir(d));k=max(0,min(c-1,round((a+t-t0)*FPS)));im=Image.open(f"{d}/{k:04d}.jpg").convert("RGB")
    if im.size!=(W,H):im=im.resize((W,H),Image.LANCZOS)
    if n in lut:im=im.point(lut[n])
    return im
def frame(t):
    i=max(k for k,s in enumerate(SHOTS) if s[0]<=t+1e-6);t0,n,a,d=SHOTS[i];im=shot(i,t)
    if d and t-t0<d:u=(t-t0)/d;im=Image.blend(shot(i-1,t),im,u*u*(3-2*u))
    if t<0:                       # it gets darker with the music, until only its outline is left
        u=min(1,max(0,(t+6)/5.2));g=1-.62*u*u*(3-2*u);im=im.point(lambda q:int(q*g))
    if 0<=t<.45:im=im.point(lambda q:min(255,int(q*(1+1.0*(1-t/.45)**2))))
    f=Image.new("RGB",(W,TH));f.paste(im,(0,TOP));g=min(1,(t-A)/.8,(B-t)/2.0)
    if s0<=t<s1:
        e=min(1,(t-s0)/.15,(s1-t)/.4);c=sub.copy();c.putalpha(c.getchannel("A").point(lambda q:int(q*e)));f.paste(c,(0,0),c)
    return f if g>=1 else f.point(lambda q:int(q*max(0,g)))
if __name__=="__main__":
    N=round((B-A)*FPS);p=subprocess.Popen(["ffmpeg","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s",f"{W}x{TH}","-r",str(FPS),"-i","-","-i","plan/mix.wav","-c:v","libx264","-crf","21","-preset","slow","-pix_fmt","yuv420p","-c:a","aac","-aac_pns","0","-b:a","160k","-af","alimiter=limit=0.8:level=false,aresample=48000","-movflags","+faststart","-shortest",sys.argv[1]],stdin=subprocess.PIPE)
    for k in range(N):p.stdin.write(frame(A+k/FPS).tobytes())
    p.stdin.close();p.wait()
