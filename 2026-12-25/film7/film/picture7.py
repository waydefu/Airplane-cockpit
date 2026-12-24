import sys,os,subprocess,json
from PIL import Image
sys.path.insert(0,"film");from edit7 import *
W,H,TOP=640,268,46;B="../brand/out/";START={"a":13,"b":45,"c":78.5,"n":28.9,"p":38.3,"m":58.0};cache={}
card={n[:-4]:Image.open("cards/"+n).convert("RGBA").resize((640,360),Image.LANCZOS) for n in os.listdir("cards")}
SUB=[(t,t+float(subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",f"plan/voice/{i}.wav"],capture_output=True,text=True).stdout)+.25,i) for t,i,_ in VOICE if i in card]
SUB=[(a,min(b,SUB[i+1][0]) if i+1<len(SUB) else b,n) for i,(a,b,n) in enumerate(SUB)]
N={s[1]:(len(os.listdir("clips/"+s[1])),24 if any(q in os.path.realpath("clips/"+s[1]) for q in ("clips7","/new/")) else 12) for s in SHOTS if s[1] and ":" not in s[1]}
FADE={2.3:1.2} # comes slowly out of the dark
def load(p):
    if cache.get("p")!=p:cache["p"],cache["i"]=p,Image.open(p).convert("RGB")
    return cache["i"]
def frame(t):
    i=max(k for k,s in enumerate(SHOTS) if s[0]<=t+1e-6);t0,src,a,v,c0,c1=SHOTS[i];t1=SHOTS[i+1][0] if i+1<len(SHOTS) else END;x=t-t0;f=Image.new("RGB",(640,360))
    if src and src.startswith("logo:"):
        n=src[5:];d=B+n;k=int((a+x)*24+.01);im=load(f"{d}/{min(len(os.listdir(d))-1,k):04d}.png").resize((640,360),Image.LANCZOS)
        g=min(1,x/.35,(t1-t)/.35) if n in("credits",) else min(1,(t1-t)/.3) if n!="dead" else 1
        return im if g>=1 else im.point(lambda q:int(q*max(0,g)))
    if src:
        if src.startswith("five"):l=src[-1];im=load(f"{"five2" if l in "npm" else "five"}/{l}{int(round((a+x*v-START[l])*24))+1:04d}.jpg")
        else:n,fps=N[src];im=load(f"clips/{src}/{min(n-1,int((a+x*v)*fps+.01)):04d}.jpg")
        u=x/(t1-t0);z,cx,cy=[p+(q-p)*u for p,q in zip(c0,c1)]
        if z!=1 or im.size!=(W,H):w,h=im.width/z,im.height/z;l=min(max(0,cx*im.width-w/2),im.width-w);o=min(max(0,cy*im.height-h/2),im.height-h);im=im.resize((W,H),Image.LANCZOS,box=(l,o,l+w,o+h))
        g=1.
        if t0 in FADE:g=min(g,x/FADE[t0])
        if src=="dawn":g=min(g,(t1-t)/1.3)
        if src=="five:c":g=min(g,x/.5,(t1-t)/.5)
        if t0==HIT and x<.17:im=im.point(lambda q,e=1+.9*(1-x/.17):min(255,int(q*e)))
        if g<1:im=im.point(lambda q:int(q*max(0,g)))
        f.paste(im,(0,TOP))
    for k,(p,q,*_) in enumerate(STAMP):
        if p<=t<q:put(f,"stamp%d"%k,min(1,(t-p)/.25,(q-t)/.4))
    for p,q,n in SUB:
        if p<=t<q:put(f,n,min(1,(t-p)/.08,(q-t)/.12))
    return f
def put(f,n,a):
    c=card[n]
    if a<1:c=c.copy();c.putalpha(c.getchannel("A").point(lambda q:int(q*a)))
    f.paste(c,(0,0),c)
if __name__=="__main__":
    if sys.argv[1]=="sheet":
        ts=[min((SHOTS[i+1][0] if i+1<len(SHOTS) else END)-.05,(s[0]+(SHOTS[i+1][0] if i+1<len(SHOTS) else END))/2+(1.3 if s[1] in("logo:alive","logo:last") else 0)) for i,s in enumerate(SHOTS)];C=8;im=Image.new("RGB",(320*C,182*((len(ts)+C-1)//C)))
        for i,t in enumerate(ts):im.paste(frame(t).resize((320,180)),((i%C)*320,(i//C)*182))
        im.save("edit.jpg",quality=85);sys.exit()
    a,b,o=float(sys.argv[1]),float(sys.argv[2]),sys.argv[3]
    p=subprocess.Popen(["ffmpeg","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s","640x360","-r","24","-i","-","-c:v","libx264","-crf","12","-preset","veryfast","-pix_fmt","yuv420p",o],stdin=subprocess.PIPE)
    for k in range(int(round(a*24)),int(round(b*24))):p.stdin.write(frame(k/24).tobytes())
    p.stdin.close();p.wait()
