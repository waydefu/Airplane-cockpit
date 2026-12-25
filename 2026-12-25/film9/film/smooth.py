"""Is every picture new, and does nothing jump inside a shot?  python3 smooth.py FILM"""
import sys,subprocess,numpy as np;sys.path.insert(0,"film");from edit8 import *
W,H=480,270;p=subprocess.Popen(["ffmpeg","-loglevel","error","-i",sys.argv[1],"-vf",f"scale={W}:{H}","-pix_fmt","gray","-f","rawvideo","-"],stdout=subprocess.PIPE);d=[];q=None
while True:
    b=p.stdout.read(W*H)
    if len(b)<W*H:break
    f=np.frombuffer(b,np.uint8).astype(np.int16);d.append(0 if q is None else float(np.abs(f-q).mean()));q=f
d=np.array(d);cuts=[round(s[0]*30) for s in SHOTS]
for i,s in enumerate(SHOTS):
    a=cuts[i]+1;b=cuts[i+1] if i+1<len(cuts) else len(d);x=d[a:b];
    if len(x)<4:continue
    m=np.median(x);same=int((x<.004).sum());j=[(a+k,round(float(v),2)) for k,v in enumerate(x) if v>max(4*m,1.2) and not(s[4] and k<s[4]*30+2)]
    if (same>2 and ":" not in s[1]) or j:print(f"{s[0]:7.2f} {s[1]:9s} median {m:.3f} same {same}/{len(x)} jumps {j[:6]}")
print(len(d),"pictures")
