"""The take-off of version 10: the piece at one level all the way, the website's own engines as heard where the camera is, the strokes made here."""
import sys,json,subprocess,wave,re,numpy as np
sys.path.insert(0,"film");from edit10 import *
from scipy.ndimage import uniform_filter1d as avg,minimum_filter1d
from scipy.signal import butter,sosfilt,sosfiltfilt,fftconvolve,resample_poly
SR=48000;NN=int(round((B-A)*SR));TA=np.arange(NN)/SR+A;at=lambda t:int(round((t-A)*SR))
src9=open("film/mix9.py").read()
for name in ("bass","breaker"):
    k=src9.index(f"def {name}(");e=re.search(r"\n(?=[^\s])",src9[k:]).start();exec(src9[k:k+e])
dec=lambda *a:np.frombuffer(subprocess.run(["ffmpeg","-loglevel","error",*a,"-ar",str(SR),"-f","f32le","-"],capture_output=True,check=True).stdout,np.float32).astype(float)
MUSIC,ENGINE=float(sys.argv[1]) if len(sys.argv)>1 else -1,float(sys.argv[2]) if len(sys.argv)>2 else 3.5
mu=dec("-i","music/titan.mp3","-ac","2").reshape(-1,2)[int((HIT+A)*SR):][:NN]*10**(MUSIC/20)
# before the lamps the music sinks, slowly and all the way: seven seconds down to nothing; then the stroke has it all at once
sink=np.interp(TA,[-7.6,-6,-4.5,-3,-2,-1.2,-.7,-.004,0],[0,-4,-9,-16,-24,-36,-60,-60,0]);mu*=10**(sink/20)[:,None]
# the engines: over into the next place in .3 s around the cut, half of it before the picture
en=np.zeros((NN,2));F=.15;PUSH=dict(x_rot=2.5,x_up=1.5,x_spool=1,x_low=-1,x_nose=-1,x_wheel=-1,x_belly=.5,x_climb=-1) # the lift-off is the loudest place of all
for i,o in enumerate(json.load(open("plan/ears.json"))):
    x=np.fromfile(f"plan/ears/{i}.f32",np.float32).reshape(-1,2).astype(float);t0,t1=o["t0"],o["t1"];p,q=max(A,t0-F),min(B,t1+F);n=at(q)-at(p);k=int(round((p-t0+2)*SR));y=x[k:k+n].copy();n=len(y);t=np.arange(n)/SR+p
    w=np.sin(np.clip((t-(t0-F))/(2*F),0,1)*np.pi/2)*np.cos(np.clip((t-(t1-F))/(2*F),0,1)*np.pi/2);inside=o["ear"] is None
    en[at(p):at(p)+n]+=y*w[:,None]*10**((ENGINE+(6 if inside else 0)+PUSH.get(o["shot"],0))/20)
gate=np.interp(TA,[-7,-5,-3,-1.6,-.8,-.02,0,.5],[0,-3,-10,-24,-60,-60,-14,0])   # the idling engines go down with it
gate+=np.interp(TA,[19.6,21,22.6,23.3,24.15],[0,-3,-9,-8,0])                    # up to the lift-off they step back by degrees and come up into it
en*=10**(gate/20)[:,None]
low=np.zeros((NN,2));B_=bass();iron=np.zeros((NN,2));K_,pre=breaker()
def lay(z,x,t,g):i=at(t);n=min(len(x),NN-i);z[i:i+n]+=x[:n]*g
for t,g in ((0,1.25),(6,.3),(12,.3),(24,1.2),(36,.35)):lay(low,B_,t,g)
lay(iron,K_,-pre,1.25)
vo=np.zeros((NN,2));duck=np.zeros(NN)
for t,f,d,_ in VOICE:
    v=dec("-i",f,"-ac","1");d+=3 if t>0 else 0;r=np.sqrt((v[np.abs(v)>np.abs(v).max()*.05]**2).mean());v=np.tanh(v*.19*10**(d/20)/r*1.4)/1.4;i=at(t);vo[i:i+len(v)]+=v[:,None];duck[max(0,i-int(.08*SR)):i+len(v)]=1
en*=10**(-5*avg(duck,int(.2*SR))/20)[:,None]
x=mu+en+low*.6+iron*.8+vo;x*=np.interp(TA,[A,A+.8,B-2.4,B],[0,1,1,0])[:,None]
def save(f,y):w=wave.open(f,"wb");w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((np.clip(y,-1,1)*32767).astype("<i2").tobytes());w.close()
def lufs(f):
    r=subprocess.run(["ffmpeg","-hide_banner","-i",f,"-af","ebur128=peak=true","-f","null","-"],capture_output=True,text=True).stderr;s=r[r.rindex("Summary"):]
    return float(re.search(r"I:\s+(-?[\d.]+)",s)[1]),float(re.search(r"Peak:\s+(-?[\d.]+)",s)[1]),float(re.search(r"LRA:\s+(-?[\d.]+)",s)[1])
def limit(z,top=.80):
    p=np.abs(resample_poly(z,4,1,axis=0)).reshape(len(z),4,2).max((1,2));w=int(.006*SR);need=minimum_filter1d(np.minimum(1,top/np.maximum(p,1e-9)),2*w+1);out=np.empty_like(need);k=np.exp(-1/(.12*SR));g_=1.
    for i,n in enumerate(need.tolist()):g_=n if n<g_ else min(n,1-(1-g_)*k);out[i]=g_
    return z*np.minimum(avg(out,w),1)[:,None]
g=.6
for _ in range(3):y=limit(x*g);save("plan/mix.wav",y);l=lufs("plan/mix.wav");g*=10**((-14-l[0])/20)
R=lambda z,t,d:20*np.log10(np.sqrt((z[at(t):at(t+d)]**2).mean())+1e-9)
print("LUFS, peak, range",l)
print("t: all / music / engines");print("  ".join(f"{t:g}: {R(y,t,.5):.0f}/{R(mu*g,t,.5):.0f}/{R(en*g,t,.5):.0f}" for t in np.arange(A,B-.5,.5)))
print("voice over the rest",[(t,round(R(vo*g,t+.05,.45)-R((x-vo)*g,t+.05,.45),1)) for t,*_ in VOICE])
