"""The last cut's sound with one deep stroke at 65.29, when all lamps come on. It breathes in before, so that it does not startle."""
import numpy as np,wave
from scipy.signal import butter,sosfilt,fftconvolve
from clicks101 import track,SR
HIT=65.29
def bass():
    n=int(3.6*SR);t=np.arange(n)/SR;f=31+38*np.exp(-t/.085)+9*np.exp(-t/.5);p=2*np.pi*np.cumsum(f)/SR # falls from 78 to 31 Hz
    sub=np.sin(p)*np.exp(-t/.95)*(1-np.exp(-t/.004))
    body=np.tanh(3.2*np.sin(p*2)*np.exp(-t/.55)+.8*np.sin(p*3)*np.exp(-t/.35))*np.exp(-t/.7)*.85 # 62 to 200 Hz: what a phone can still play
    grit=.5*np.sin(p*4)+np.sin(p*6+1)+np.sin(p*8+2)+.7*np.sin(p*11+.4);grit=np.tanh(grit)*np.exp(-t/.5)*(1-np.exp(-t/.006)) # the same stroke, 250 to 125 Hz and up, for small speakers
    r=np.random.default_rng(3);knock=sosfilt(butter(2,[60,420],"band",fs=SR,output="sos"),r.standard_normal(n))*np.exp(-t/.05)*1.1
    x=sub+sosfilt(butter(2,900,fs=SR,output="sos"),body)+knock*.8+grit*.75
    tail=r.standard_normal((int(2.6*SR),2))*np.exp(-np.arange(int(2.6*SR))/SR/.75)[:,None];tail=sosfilt(butter(2,240,fs=SR,output="sos"),tail,axis=0);tail/=np.sqrt((tail**2).sum(0))
    y=np.stack([x+.5*fftconvolve(x,tail[:,c])[:n] for c in range(2)],1);y*=np.linspace(1,0,n)[:,None]**.6;return y/np.abs(y).max()
def breath(n=int(1.1*SR)):
    t=np.arange(n)/n;r=np.random.default_rng(9);w=np.stack([sosfilt(butter(2,[50,260],"band",fs=SR,output="sos"),r.standard_normal(n)) for _ in range(2)],1);w/=np.abs(w).max()
    return (w*.55+np.sin(2*np.pi*np.cumsum(34+20*t)/SR)[:,None]*.5)*(t**2.6)[:,None]
m=np.load("music96.npy").astype(float);n=len(m);b=np.frombuffer(open("sfx101.raw","rb").read(),"<i2").reshape(-1,2)[:n]/32768/.7;c=track(98)[:n]
R=lambda x,a,z:20*np.log10(np.sqrt((x[int(a*SR):int(z*SR)]**2).mean())+1e-9)
env=np.abs(c).max(1);k=int(.05*SR);e=np.convolve(env,np.ones(k)/k,"same");duck=1-.28*np.clip(e/.05,0,1);duck=np.convolve(duck,np.ones(k*3)/(k*3),"same")
T=np.arange(n)/SR;hush=np.interp(T,[63.95,64.5,65.25,65.33,66.2,67.1,67.2],[1,.55,.35,.9,1,.9,1])
low=np.zeros((n,2));i=int(HIT*SR);y=bass()*.62;y[int((67.1-HIT)*SR):]*=np.linspace(.5,0,len(y)-int((67.1-HIT)*SR))[:,None];low[i:i+len(y)]+=y;q=breath()*.17;low[i-len(q):i]+=q
# titles: the music breathes out, one deep stroke each; behind the APU and the engine it steps back for the machine
TITLES=[(72.54,.34),(32.45,.30),(44.15,.36),(75.72,.40),(77.31,.52)]
for at,g in TITLES:
    i=int(at*SR);y=bass()*g;low[i:i+len(y)]+=y[:n-i];q=breath(int((1.55 if at==72.54 else .7)*SR))*(.12 if at==72.54 else .07);low[i-len(q):i]+=q
for k in range(4):
    y=bass()[:int(.36*SR)]*(.10+.03*k);y*=np.linspace(1,0,len(y))[:,None]**.5;i=int((70.95+.3975*k)*SR);low[i:i+len(y)]+=y
stage=np.interp(T,[32.3,32.5,33.6,33.85,35.45,35.75,38.1,38.4,44.0,44.2,45.3,45.55,54.3,54.7,57.9,58.2,75.6,75.75,78.6,78.95],[1,.55,.55,.95,.95,.55,.60,1,1,.55,.55,1,1,.52,.58,1,1,.5,.5,1])
x=m*(duck*stage)[:,None]*.9+b*.8*hush[:,None]+c*.62+low
y=np.tanh(x*1.35)/np.tanh(1.35);y*=.89/np.abs(y).max();fade=int(SR);y[-fade:]*=np.linspace(1,0,fade)[:,None]
w=wave.open("score101.wav","wb");w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((y*32767).astype("<i2").tobytes());w.close()
sos=butter(4,180,"high",fs=SR,output="sos");ph=sosfilt(sos,y,axis=0)
print("time all / above 180 Hz");print(" ".join(f"{t:.2f}:{R(y,t,t+.2):.0f}/{R(ph,t,t+.2):.0f}" for t in np.arange(30,80,.5)))
