import sys,subprocess,wave,re,numpy as np
sys.path.insert(0,"film");from edit6 import *
from scipy.ndimage import uniform_filter1d as avg
from scipy.signal import butter,sosfilt,fftconvolve
SR=48000;N=int(END*SR);T=np.arange(N)/SR
def dec(args):return np.frombuffer(subprocess.run(["ffmpeg","-loglevel","error",*args,"-ar",str(SR),"-f","f32le","-"],capture_output=True,check=True).stdout,np.float32)
def music(f,at,d):return dec(["-ss",str(at),"-t",str(d),"-i",f"music/{f}.mp3","-ac","2"]).reshape(-1,2).astype(float).copy()
raw=lambda f:(np.frombuffer(open(f,"rb").read(),"<i2").reshape(-1,2)[:N]/32768/.15)
pts=lambda *p:np.interp(T,*zip(*p));dB=lambda *p:10**(pts(*p)/20)
# music: Vanguard until the last lamp switch, nothing, Titan's end from the stroke on, Vanguard's quiet beginning for the web page and the face
mu=np.zeros((N,2))
def lay(x,at,a=.02,b=.02):
    i=int(at*SR);x=x[:N-i];p=int(a*SR);q=int(b*SR);x[:p]*=np.linspace(0,1,p)[:,None];x[-q:]*=np.linspace(1,0,q)[:,None];mu[i:i+len(x)]+=x
cut=HIT-1.3
lay(music("vanguard",66.28-cut,cut),0,1.2,.05)
lay(music("titan",142.66-.03,31.5),HIT-.03,.01,6.)
lay(music("vanguard",6.37,END-93.8),93.8,.8,3.)
mu*=dB((0,1),(9,2),(15.7,2),(25.8,1),(26.6,-9),(32.8,-9),(33.1,1),(36,1),(37.6,-9),(44,-9),(45.2,1),(52,2.5),(cut,3.5),(HIT-.05,3),(HIT,0),(82,0),(86,-2),(91.4,-12),(93.8,4),(100.8,4),(106.6,4),(107.3,-40),(110.6,-40),(111.4,4),(END,2))[:,None]
# the stroke with all lamps (as in version 5)
def bass():
    n=int(3.6*SR);t=np.arange(n)/SR;f=31+38*np.exp(-t/.085)+9*np.exp(-t/.5);p=2*np.pi*np.cumsum(f)/SR
    sub=np.sin(p)*np.exp(-t/.95)*(1-np.exp(-t/.004));body=np.tanh(3.2*np.sin(p*2)*np.exp(-t/.55)+.8*np.sin(p*3)*np.exp(-t/.35))*np.exp(-t/.7)*.85
    grit=.5*np.sin(p*4)+np.sin(p*6+1)+np.sin(p*8+2)+.7*np.sin(p*11+.4);grit=np.tanh(grit)*np.exp(-t/.5)*(1-np.exp(-t/.006))
    r=np.random.default_rng(3);knock=sosfilt(butter(2,[60,420],"band",fs=SR,output="sos"),r.standard_normal(n))*np.exp(-t/.05)*1.1
    x=sub+sosfilt(butter(2,900,fs=SR,output="sos"),body)+knock*.8+grit*.75
    m=int(2.6*SR);tail=r.standard_normal((m,2))*np.exp(-np.arange(m)/SR/.75)[:,None];tail=sosfilt(butter(2,240,fs=SR,output="sos"),tail,axis=0);tail/=np.sqrt((tail**2).sum(0))
    y=np.stack([x+.5*fftconvolve(x,tail[:,c])[:n] for c in range(2)],1);y*=np.linspace(1,0,n)[:,None]**.6;return y/np.abs(y).max()
low=np.zeros((N,2));B=bass()
for at,g in ((9.02,.34),(14.22,.38),(33.02,.55),(HIT,.95),(91.95,.36)):i=int(at*SR);low[i:i+len(B)]+=B[:N-i]*g
# the machines in front: every section is brought to its own level, with more of the bottom and some of it folded up for small speakers
machine=raw("plan/loops.raw")[:N].copy();bottom=sosfilt(butter(2,130,fs=SR,output="sos"),machine,axis=0);rise=np.tanh(3*bottom/np.abs(bottom).max()*2)*np.abs(bottom).max()*.35
machine+=.7*bottom+sosfilt(butter(2,[110,500],"band",fs=SR,output="sos"),rise,axis=0)
machine+=.9*sosfilt(butter(2,[250,5500],"band",fs=SR,output="sos"),machine,axis=0)
LV=[(0,24.5,.10,None),(24.5,26.2,.10,None),(26.2,33,None,-14),(33,37.3,.10,None),(37.3,40.8,None,-13),(40.8,44.3,None,-11.5),(44.3,51.8,None,-22),(51.8,57.8,None,-24),(57.8,60.2,.10,None),(60.2,61.5,None,-27),(61.5,64.9,None,-19),(64.9,67.0,None,-15),(67.0,70.4,None,-11.5),(70.4,76.4,None,-13.5),(76.4,82,None,-16),(82,91.4,None,-24),(91.4,END,.45,None)]
gain=np.ones(N)
for a,b,g,level in LV:
    i,j=int(a*SR),int(b*SR);now=np.sqrt((machine[i:j]**2).mean())+1e-9;gain[i:j]=g if level is None else 10**(level/20)/now
gain=np.exp(avg(np.log(gain),int(.05*SR)));machine*=gain[:,None]
x=mu*.62+machine+raw("plan/clicks.raw")[:N]*1.5+low*.95
x=np.tanh(x*1.15)/1.15
def save(f,y):w=wave.open(f,"wb");w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((np.clip(y,-1,1)*32767).astype("<i2").tobytes());w.close()
def lufs(f):
    r=subprocess.run(["ffmpeg","-hide_banner","-i",f,"-af","ebur128=peak=true","-f","null","-"],capture_output=True,text=True).stderr;s=r[r.rindex("Summary"):]
    return float(re.search(r"I:\s+(-?[\d.]+)",s)[1]),float(re.search(r"Peak:\s+(-?[\d.]+)",s)[1]),re.search(r"LRA:\s+(-?[\d.]+)",s)[1]
save("plan/mix.wav",x*.6);l=lufs("plan/mix.wav")[0];g=10**((-14-l)/20)*.6
y=x*g;y=np.where(np.abs(y)>.7,np.sign(y)*(.7+.18*np.tanh((np.abs(y)-.7)/.18)),y);save("plan/mix.wav",y);print("loudness, peak, range",lufs("plan/mix.wav"))
R=lambda z,a,b:20*np.log10(np.sqrt((z[int(a*SR):int(b*SR)]**2).mean())+1e-9)
ph=sosfilt(butter(4,180,"high",fs=SR,output="sos"),y,axis=0);print("above 180 Hz: apu %.1f engine %.1f exhaust %.1f stroke %.1f take-off %.1f"%tuple(R(ph,a,b) for a,b in ((28,33),(38,40.8),(40.8,44.3),(HIT,HIT+1),(67,70))))
print("each 2 s all/music/machine");print(" ".join(f"{t}:{R(y,t,t+2):.0f}/{R(mu*.62*g,t,t+2):.0f}/{R(machine*g,t,t+2):.0f}" for t in range(0,int(END)-2,2)))
