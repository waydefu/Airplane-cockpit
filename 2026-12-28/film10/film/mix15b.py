"""The whole of version 10, the take-off in it as the user approved it: the piece at one level all the way, the website's own engines as heard where the camera is, the strokes made here."""
import sys,json,subprocess,wave,re,numpy as np
sys.path.insert(0,"film");from edit15 import *;A,B=0,END
from scipy.ndimage import uniform_filter1d as avg,minimum_filter1d
from scipy.signal import butter,sosfilt,sosfiltfilt,fftconvolve,resample_poly
SR=48000;NN=int(round((B-A)*SR));TA=np.arange(NN)/SR+A;at=lambda t:int(round((t-A)*SR))
src9=open("film/mix9.py").read()
for name in ("bass","breaker"):
    k=src9.index(f"def {name}(");e=re.search(r"\n(?=[^\s])",src9[k:]).start();exec(src9[k:k+e])
dec=lambda *a:np.frombuffer(subprocess.run(["ffmpeg","-loglevel","error",*a,"-ar",str(SR),"-f","f32le","-"],capture_output=True,check=True).stdout,np.float32).astype(float)
MUSIC,ENGINE=float(sys.argv[1]) if len(sys.argv)>1 else -1,float(sys.argv[2]) if len(sys.argv)>2 else 3.5
P_=lambda *p:np.interp(TA,*zip(*p))
m_=dec("-i","music/titan-15.wav","-ac","2").reshape(-1,2)[:NN-int(LEAD*SR)]*1.2;mu=np.zeros((NN,2));mu[int(LEAD*SR):int(LEAD*SR)+len(m_)]=m_;mu*=10**(P_((0,5),(LEAD+12,5),(T(0,-.3),2.5),(T(5),2),(T(11),1),(T(16),0),(HIT-11,MUSIC),(END,MUSIC))/20)[:,None]
# before the lamps the music sinks, slowly and all the way: seven seconds down to nothing; then the stroke has it all at once
X=TA-HIT;sink=np.interp(X,[-7.6,-6,-4.5,-3,-2,-1.2,-.7,-.004,0],[0,-4,-9,-16,-24,-36,-60,-60,0]);mu*=10**(sink/20)[:,None]
# the engines: over into the next place in .3 s around the cut, half of it before the picture
en=np.zeros((NN,2));F=.15;PUSH=dict(x_rot=2.5,x_up=1.5,x_spool=1,x_low=-1,x_nose=-1,x_wheel=-1,x_belly=.5,x_climb=-1,n_side=-1,n_flyby=3.5,n_gear=.5,n_orbit=-1,n_away=-1) # the lift-off is the loudest place of all
for i,o in enumerate(json.load(open("plan/ears.json"))):
    x=np.fromfile(f"plan/ears/{i}.f32",np.float32).reshape(-1,2).astype(float);t0,t1=o["t0"]+HIT,min(o["t1"]+HIT,AIR+.6) if o["shot"]=="x_climb" else o["t1"]+HIT;p,q=max(A,t0-F),min(B,t1+F);n=at(q)-at(p);k=int(round((p-t0+2)*SR));y=x[k:k+n].copy();n=len(y);t=np.arange(n)/SR+p
    if o["shot"]=="n_flyby":   # it comes, passes 3 s after the start and goes: distance gives the loudness and, through the way of the sound, the pitch
        u=t-t0;d=np.sqrt(30.**2+(79*(u-3.0))**2+(3*np.maximum(0,u-1.2)**1.5)**2);src=np.clip((u-(d-30)/343+t0-p),0,(n-1)/SR)*SR;i0=np.minimum(src.astype(int),n-2);fr=(src-i0)[:,None]
        y=(y[i0]*(1-fr)+y[i0+1]*fr)*((30/d)**.85)[:,None];y=np.where((u<3)[:,None],y+.25*np.diff(y,axis=0,prepend=0)*4,y)
    w=np.sin(np.clip((t-(t0-F))/(2*F),0,1)*np.pi/2)*np.cos(np.clip((t-(t1-F))/(2*F),0,1)*np.pi/2);inside=o["ear"] is None
    en[at(p):at(p)+n]+=y*w[:,None]*10**((ENGINE+(6 if inside else 0)+PUSH.get(o["shot"],0))/20)
gate=np.interp(X,[-7,-5,-3,-1.6,-.8,-.02,0,.5],[0,-3,-10,-24,-60,-60,-14,0])   # the idling engines go down with it
gate+=np.interp(X,[19.6,21,22.6,23.3,24.15],[0,-3,-9,-8,0])                    # up to the lift-off they step back by degrees and come up into it
gate+=P_((AIR-.5,0),(AIR+4,-3),(DAWN-1,-3),(DAWN+3,-6),(DAWN+6.5,-14),(DAWN+10,-30),(MAN,-60),(TITLE,-70))   # it flies away into the dawn
en*=10**(gate/20)[:,None]
# before the take-off: the machines of each place at their own level, over into the next around the cut
raw=lambda f:(lambda z:np.pad(z,((0,max(0,NN-len(z))),(0,0)))[:NN])(np.frombuffer(open(f,"rb").read(),"<i2").reshape(-1,2)/32768/.15)
mc=raw("plan/loops.raw");bt=sosfilt(butter(2,130,fs=SR,output="sos"),mc,axis=0);rise=np.tanh(6*bt/np.abs(bt).max())*np.abs(bt).max()*.35
mc=mc+.7*bt+sosfilt(butter(2,[110,500],"band",fs=SR,output="sos"),rise,axis=0);mc+=.9*sosfilt(butter(2,[250,5500],"band",fs=SR,output="sos"),mc,axis=0);kp=[]
for a,b,l in json.load(open("plan/levels.json")):
    i,j=at(a+.3),at(b-.2);z=20*np.log10(np.sqrt((mc[i:j]**2).mean())+1e-6);g_=float(np.clip(l-z,-60,30));kp+=[(a+.22,g_),(b-.18,g_)]
mc*=10**(avg(np.interp(TA,*zip(*kp)),int(.25*SR))/20)[:,None]*P_((SHOTS[FLY0][0]-.1,1),(SHOTS[FLY0][0]+.7,0),(MAN-1,0),(MAN+3,1),(TITLE-1.4,1),(TITLE-.2,0))[:,None]
low=np.zeros((NN,2));B_=bass();iron=np.zeros((NN,2));K_,pre=breaker()
# under the circle of the night a quiet open fifth in the key of the piece (F minor), made here; it swells with the sunset and is gone before the piece begins
r0=np.random.default_rng(3);drone=np.zeros((NN,2));q_=TA<P0+3;tt=TA[q_]
for f0,g in ((87.31,.5),(130.81,.42),(174.61,.55),(261.63,.24),(349.23,.16)):
    for c in (0,1):
        for k in range(3):drone[q_,c]+=g/3*np.sin(2*np.pi*f0*(1+(k-1)*.0016+c*.0005)*tt+r0.uniform(0,6.28))*(1+.25*np.sin(2*np.pi*tt/r0.uniform(7,13)+r0.uniform(0,6.28)))
drone/=np.sqrt((drone[q_]**2).mean());drone*=10**(np.interp(TA,[0,4,9,12,16,19,21,P0-1],[-46,-32,-25,-28,-32,-32,-28,-31])/20)[:,None]*np.interp(TA,[0,4,P0-.5,P0+2.5],[0,1,1,0])[:,None]
def lay(z,x,t,g):i=at(t);n=min(len(x),NN-i);z[i:i+n]+=x[:n]*g
for t,g in ((8.6,.18),(16.4,.2),(24.2,.2),(T(0),.95),(T(4),.25),(START["navR"][0]-START["navR"][1]+1.3,.3),(T(4),.3),(T(9),.2),(T(11),.3),(T(15),.35),(T(18),.25),(T(6),.25),(T(12),.35),(T(14),.35),(AIR+.75,.4),(AIR+24.75,.4),(HIT,1.25),(HIT+6,.3),(HIT+12,.3),(HIT+24,1.2),(HIT+36,.35),(TITLE,.6)):lay(low,B_,t,g)
for t,g in ((T(0),.8),(HIT,1.25),(TITLE,.4)):lay(iron,K_,t-pre,g)
vo=np.zeros((NN,2));duck=np.zeros(NN)
for t,f,d,_ in VOICE:
    v=dec("-i",f,"-ac","1");r=np.sqrt((v[np.abs(v)>np.abs(v).max()*.05]**2).mean());v=np.tanh(v*.19*10**(d/20)/r*1.4)/1.4;i=at(t);vo[i:i+len(v)]+=v[:,None];duck[max(0,i-int(.08*SR)):i+len(v)]=1
en*=10**(-5*avg(duck,int(.2*SR))/20)[:,None];mc*=10**(-6*avg(duck,int(.25*SR))/20)[:,None];mu*=10**(-2.5*avg(duck,int(.4*SR))*(TA<HIT-8.0)/20)[:,None]
r=np.random.default_rng(5);n_=int(1.6*SR);room=r.standard_normal((n_,2))*np.exp(-np.arange(n_)/SR/.35)[:,None];room=sosfilt(butter(2,[300,2600],"band",fs=SR,output="sos"),room,axis=0);room/=np.sqrt((room**2).sum(0));dry=vo*(TA<HIT-8.0)[:,None];vo+=.15*np.stack([fftconvolve(dry[:,c],room[:,c])[:NN] for c in range(2)],1)
en+=mc;rest=mu+drone+en+low*.6+iron*.8+vo;ck=raw("plan/clicks.raw")*3.6;lv=lambda z,a:20*np.log10(np.sqrt((z[at(a):at(a+.12)]**2).mean())+1e-9);kp=[]
gk=[(a,max(0,-4-(lv(ck,a)-lv(rest,a)))) for k,a,_ in sorted(CLICKS,key=lambda c:c[1])]
for i,(a,g_) in enumerate(gk):kp+=[(a-.03,g_),(min(a+.25,gk[i+1][0]-.04) if i+1<len(gk) else a+.25,g_)]
ck*=10**(np.interp(TA,*zip(*kp))/20)[:,None];x=rest+ck;x*=P_((0,0),(2,1),(END-1.6,1),(END,0))[:,None]
def save(f,y):w=wave.open(f,"wb");w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((np.clip(y,-1,1)*32767).astype("<i2").tobytes());w.close()
def lufs(f):
    r=subprocess.run(["ffmpeg","-hide_banner","-i",f,"-af","ebur128=peak=true","-f","null","-"],capture_output=True,text=True).stderr;s=r[r.rindex("Summary"):]
    return float(re.search(r"I:\s+(-?[\d.]+)",s)[1]),float(re.search(r"Peak:\s+(-?[\d.]+)",s)[1]),float(re.search(r"LRA:\s+(-?[\d.]+)",s)[1])
def limit(z,top=.80):
    p=np.abs(resample_poly(z,4,1,axis=0)).reshape(len(z),4,2).max((1,2));w=int(.006*SR);need=minimum_filter1d(np.minimum(1,top/np.maximum(p,1e-9)),2*w+1);out=np.empty_like(need);k=np.exp(-1/(.12*SR));g_=1.
    for i,n in enumerate(need.tolist()):g_=n if n<g_ else min(n,1-(1-g_)*k);out[i]=g_
    return z*np.minimum(avg(out,w),1)[:,None]
g=.6
for _ in range(3):y=limit(x*g);save("plan/mix15b.wav",y);l=lufs("plan/mix15b.wav");g*=10**((-14-l[0])/20)
R=lambda z,t,d:20*np.log10(np.sqrt((z[at(t):at(t+d)]**2).mean())+1e-9)
print("LUFS, peak, range",l)
print("t: all / music / engines");print("  ".join(f"{t:g}: {R(y,t,1.5):.0f}/{R(mu*g,t,1.5):.0f}/{R(en*g,t,1.5):.0f}" for t in np.arange(0,END-1.5,1.5)))
print("voice over the rest",[(t,round(R(vo*g,t+.05,.45)-R((x-vo)*g,t+.05,.45),1)) for t,*_ in VOICE])
print("steps over 5 dB in half a second",[(round(t,1),round(R(y,t+.02,.5)-R(y,t-.52,.5),1)) for t in np.arange(1,END-1,.25) if abs(R(y,t+.02,.5)-R(y,t-.52,.5))>5])
