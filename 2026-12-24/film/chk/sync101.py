import subprocess,numpy as np
from concurrent.futures import ThreadPoolExecutor
def look(a):
    n,t,w=a;t0=t-w;W,H=960,540
    r=subprocess.run(["ffmpeg","-loglevel","error","-ss",str(t0),"-t",str(2*w),"-i","film101.mp4","-vf",f"scale={W}:{H}","-f","rawvideo","-pix_fmt","gray","-"],capture_output=True).stdout
    v=np.frombuffer(r,np.uint8).reshape(-1,H,W).astype(float)[:,72:468]
    d=[]
    for x,y in zip(v,v[1:]):
        q=np.abs(y-x).reshape(33,12,80,12).mean((1,3));d.append(np.sort(q.ravel())[-12:].mean())
    d=np.array(d);k=int((d-np.median(d)).argmax());return f"{n:10s} sound {t:6.2f} picture {round(t0*24)/24+(k+1)/24:6.2f}  strength {d[k]:.1f} / usual {np.median(d):.1f}"
E=[("turnoff",61.95,.18),("nose",62.35,.18),("strobe",62.75,.17),("land",63.13,.15),("T.O",63.50,.16),("ALL ON",65.29,.4),("BAT1",14.0,.45),("APU MASTER",34.25,.3),("APU START",35.15,.3),("PFD",27.95,.35)]
with ThreadPoolExecutor(3) as p:print("\n".join(p.map(look,E)))

