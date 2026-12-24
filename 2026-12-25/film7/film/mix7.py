import sys,subprocess,wave,re,numpy as np
sys.path.insert(0,"film");from edit7 import *
from scipy.ndimage import uniform_filter1d as avg
from scipy.signal import butter,sosfilt,fftconvolve
CHORD=162.53;OFF=HIT+24.0;SR=48000;NN=int(END*SR);TA=np.arange(NN)/SR
def dec(args):return np.frombuffer(subprocess.run(["ffmpeg","-loglevel","error",*args,"-ar",str(SR),"-f","f32le","-"],capture_output=True,check=True).stdout,np.float32)
def music(f,at,d):return dec(["-ss",str(at),"-t",str(d),"-i",f"music/{f}.mp3","-ac","2"]).reshape(-1,2).astype(float).copy()
raw=lambda f:(np.frombuffer(open(f,"rb").read(),"<i2").reshape(-1,2)[:NN]/32768/.15)
pts=lambda *p:np.interp(TA,*zip(*p));dB=lambda *p:10**(pts(*p)/20)
# music: "Titan" from its slow beginning; quiet when the clearance is read back; its loud end from the stroke on (137.8 of the piece); its last chord for the name
mu=np.zeros((NN,2))
def lay(x,at,a=.02,b=.02):
    i=int(at*SR);x=x[:NN-i];p=int(a*SR);q=int(b*SR);x[:p]*=np.linspace(0,1,p)[:,None];x[-q:]*=np.linspace(1,0,q)[:,None];mu[i:i+len(x)]+=x
CUT=T(42.0)
x0=music("titan",-O,11.8);lay(x0,0,2.,.03)
lay(music("titan",S0-O-.02,CUT-S0),S0-.02,.01,.06)
lay(music("titan",137.8-.03,OFF-HIT+.1),HIT-.03,.01,1.6)
lay(music("titan",CHORD-.02,11.8),LOGO+.40,.01,6.)
lay(music("titan",31.66,END-N(13.8)),N(13.8),.02,2.5)
mu*=dB((0,18),(11.75,17),(11.85,-60),(S0-.05,-60),(S0-.02,9),(T(5.8),8),(T(6.1),3),(T(9.3),5),(T(11.4),6),(T(12.1),-4),(T(16.3),-3),(T(16.8),4),(T(23.8),5),(T(26.6),4),(T(26.9),-6),(T(32.5),-6),(T(32.9),4),(CUT,7),(HIT-.05,3),(HIT,1),(HIT+16,1),(HIT+18,2),(OFF-1.0,-3),(OFF,-14),(OFF+.1,-60),(LOGO+.3,-60),(LOGO+.38,1),(N(5),-2),(N(6.5),-9),(N(13.2),-14),(N(13.7),-20),(N(13.8),1),(END,0))[:,None]
# the stroke with all lamps (as in version 5)
def bass():
    n=int(3.6*SR);t=np.arange(n)/SR;f=31+38*np.exp(-t/.085)+9*np.exp(-t/.5);p=2*np.pi*np.cumsum(f)/SR
    sub=np.sin(p)*np.exp(-t/.95)*(1-np.exp(-t/.004));body=np.tanh(3.2*np.sin(p*2)*np.exp(-t/.55)+.8*np.sin(p*3)*np.exp(-t/.35))*np.exp(-t/.7)*.85
    grit=.5*np.sin(p*4)+np.sin(p*6+1)+np.sin(p*8+2)+.7*np.sin(p*11+.4);grit=np.tanh(grit)*np.exp(-t/.5)*(1-np.exp(-t/.006))
    r=np.random.default_rng(3);knock=sosfilt(butter(2,[60,420],"band",fs=SR,output="sos"),r.standard_normal(n))*np.exp(-t/.05)*1.1
    x=sub+sosfilt(butter(2,900,fs=SR,output="sos"),body)+knock*.8+grit*.75
    m=int(2.6*SR);tail=r.standard_normal((m,2))*np.exp(-np.arange(m)/SR/.75)[:,None];tail=sosfilt(butter(2,240,fs=SR,output="sos"),tail,axis=0);tail/=np.sqrt((tail**2).sum(0))
    y=np.stack([x+.5*fftconvolve(x,tail[:,c])[:n] for c in range(2)],1);y*=np.linspace(1,0,n)[:,None]**.6;return y/np.abs(y).max()
low=np.zeros((NN,2));B=bass()
for at,g in ((S0,.50),(T(12),.45),(T(30),.5),(HIT,1.0),(HIT+6,.45),(HIT+12,.6),(LOGO+.42,.85),(N(13.95),.34),(N(14.5),.34),(N(15.05),.40)):i=int(at*SR);low[i:i+len(B)]+=B[:NN-i]*g
# the machines in front: every section is brought to its own level, with more of the bottom and some of it folded up for small speakers
machine=raw("plan/loops.raw")[:NN].copy();bottom=sosfilt(butter(2,130,fs=SR,output="sos"),machine,axis=0);rise=np.tanh(3*bottom/np.abs(bottom).max()*2)*np.abs(bottom).max()*.35
machine+=.7*bottom+sosfilt(butter(2,[110,500],"band",fs=SR,output="sos"),rise,axis=0)
machine+=.9*sosfilt(butter(2,[250,5500],"band",fs=SR,output="sos"),machine,axis=0)
LV=[(0,S0,.10,None),(S0,T(7.8),.10,None),(T(7.8),T(9.1),.12,None),(T(9.1),T(12),.10,None),(T(12),T(16.5),None,-12),(T(16.5),T(18),None,-30),(T(18),T(19.5),None,-25),(T(19.5),T(20.3),None,-30),(T(20.3),T(24),None,-23),(T(24),T(26.8),None,-30),(T(26.8),T(30),None,-12),(T(30),T(32.6),None,-10.5),(T(32.6),T(33.6),None,-27),(T(33.6),T(37.5),None,-22),(T(37.5),T(39.4),None,-30),(T(39.4),T(42),None,-24),(T(42),HIT,None,-31),(HIT,G(16),None,-19),(G(16),G(24),None,-15),(G(24),G(88),None,-12.5),(G(88),G(96),None,-15),(G(96),OFF,None,-22),(OFF,N(5.2),.0001,None),(N(5.2),END,.75,None)]
gain=np.ones(NN)
for a,b,g,level in LV:
    i,j=int(a*SR),int(b*SR);now=np.sqrt((machine[i:j]**2).mean())+1e-9;gain[i:j]=g if level is None else 10**(level/20)/now
gain=np.exp(avg(np.log(gain),int(.05*SR)));machine*=gain[:,None]
# the radio and the pilots; everything else steps back while somebody speaks
vo=np.zeros((NN,2));duck=np.zeros(NN)
for at,id_,d in VOICE:
    v=dec(["-i",f"plan/voice/{id_}.wav","-ac","1"]).astype(float);r=np.sqrt((v[np.abs(v)>np.abs(v).max()*.05]**2).mean());v*=.135*10**(d/20)/r;v=np.tanh(v*1.4)/1.4;i=int(at*SR);vo[i:i+len(v)]+=v[:NN-i,None];duck[max(0,i-int(.08*SR)):i+len(v)]=1
m=int(1.6*SR);r=np.random.default_rng(5);air=r.standard_normal((m,2))*np.exp(-np.arange(m)/SR/.35)[:,None];air=sosfilt(butter(2,[300,2600],"band",fs=SR,output="sos"),air,axis=0);air/=np.sqrt((air**2).sum(0));vo+=.22*np.stack([fftconvolve(vo[:,c],air[:,c])[:NN] for c in range(2)],1)
step=10**(-8*avg(duck,int(.14*SR))/20)[:,None];mu*=step;machine*=step
x=mu*.62+machine+vo+raw("plan/clicks.raw")[:NN]*1.5+low*.95
x=np.tanh(x*1.15)/1.15
def save(f,y):w=wave.open(f,"wb");w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((np.clip(y,-1,1)*32767).astype("<i2").tobytes());w.close()
def lufs(f):
    r=subprocess.run(["ffmpeg","-hide_banner","-i",f,"-af","ebur128=peak=true","-f","null","-"],capture_output=True,text=True).stderr;s=r[r.rindex("Summary"):]
    return float(re.search(r"I:\s+(-?[\d.]+)",s)[1]),float(re.search(r"Peak:\s+(-?[\d.]+)",s)[1]),re.search(r"LRA:\s+(-?[\d.]+)",s)[1]
save("plan/mix.wav",x*.6);l=lufs("plan/mix.wav")[0];g=10**((-14-l)/20)*.6
y=x*g;y=np.where(np.abs(y)>.7,np.sign(y)*(.7+.18*np.tanh((np.abs(y)-.7)/.18)),y);save("plan/mix.wav",y);print("loudness, peak, range",lufs("plan/mix.wav"))
R=lambda z,a,b:20*np.log10(np.sqrt((z[int(a*SR):int(b*SR)]**2).mean())+1e-9)
R2=lambda a,b:R(y,a,b);print("apu %.1f engine %.1f exhaust %.1f quiet %.1f stroke %.1f roll %.1f name %.1f"%tuple(R(y,a,b) for a,b in ((T(12.6),T(14.6)),(T(28),T(30)),(T(30),T(32.6)),(HIT-1.2,HIT-.7),(HIT,HIT+1),(G(28),G(60)),(LOGO+.4,LOGO+1.4))))
print("voice against the rest",[(i,round(R(vo*g,a,a+.6)-R((x-vo)*g,a,a+.6),1)) for a,i,_ in VOICE])
print("each 2 s all/music/machine");print(" ".join(f"{t}:{R(y,t,t+2):.0f}/{R(mu*.62*g,t,t+2):.0f}/{R(machine*g,t,t+2):.0f}" for t in range(0,int(END)-2,2)))
