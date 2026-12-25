import sys,subprocess,wave,re,numpy as np
sys.path.insert(0,"film");from edit9 import *
from scipy.ndimage import uniform_filter1d as avg,minimum_filter1d
from scipy.signal import butter,sosfilt,sosfiltfilt,fftconvolve,resample_poly
SR=48000;NN=int(END*SR);TA=np.arange(NN)/SR
def dec(args):return np.frombuffer(subprocess.run(["ffmpeg","-loglevel","error",*args,"-ar",str(SR),"-f","f32le","-"],capture_output=True,check=True).stdout,np.float32)
raw=lambda f:(np.frombuffer(open(f,"rb").read(),"<i2").reshape(-1,2)[:NN]/32768/.15)
pts=lambda *p:np.interp(TA,*zip(*p));dB=lambda *p:10**(pts(*p)/20)
# the piece, whole and in time with the film from its first second to its last
t=dec(["-i","music/titan-long.wav","-ac","2"]).reshape(-1,2).astype(float);mu=np.zeros((NN,2));mu[:min(NN,len(t))]=t[:NN]
# the user, 25 December: the music does not step back; engines and APU play beside it at their full level
mu*=dB((0,9),(12,9),(13.2,6),(S(1),6),(S(6,1),5),(S(18),4),(S(19,4.4),3),(HIT-.03,3),(HIT,3),(S(26),3),(LOGO,3),(END,3))[:,None]
# before all the lamps it goes under water; everything comes back with the stroke
a,b=int(S(19,3.9)*SR),int((HIT-.012)*SR);dark=sosfiltfilt(butter(2,170,fs=SR,output="sos"),mu[a-SR:b+SR],axis=0)[SR:-SR];u=np.clip(np.arange(b-a)/SR/1.0,0,1)[:,None];mu[a:b]=mu[a:b]*np.cos(u*np.pi/2)**2+dark*np.sin(u*np.pi/2)**2*.85
def bass():
    n=int(3.6*SR);t=np.arange(n)/SR;f=31+38*np.exp(-t/.085)+9*np.exp(-t/.5);p=2*np.pi*np.cumsum(f)/SR
    sub=np.sin(p)*np.exp(-t/.95)*(1-np.exp(-t/.004));body=np.tanh(3.2*np.sin(p*2)*np.exp(-t/.55)+.8*np.sin(p*3)*np.exp(-t/.35))*np.exp(-t/.7)*.85
    grit=.5*np.sin(p*4)+np.sin(p*6+1)+np.sin(p*8+2)+.7*np.sin(p*11+.4);grit=np.tanh(grit)*np.exp(-t/.5)*(1-np.exp(-t/.006))
    r=np.random.default_rng(3);knock=sosfilt(butter(2,[60,420],"band",fs=SR,output="sos"),r.standard_normal(n))*np.exp(-t/.05)*1.1
    x=sub+sosfilt(butter(2,900,fs=SR,output="sos"),body)+knock*.8+grit*.75
    m=int(2.6*SR);tail=r.standard_normal((m,2))*np.exp(-np.arange(m)/SR/.75)[:,None];tail=sosfilt(butter(2,240,fs=SR,output="sos"),tail,axis=0);tail/=np.sqrt((tail**2).sum(0))
    y=np.stack([x+.5*fftconvolve(x,tail[:,c])[:n] for c in range(2)],1);y*=np.linspace(1,0,n)[:,None]**.6;return y/np.abs(y).max()
def breaker(hum=1.8):
    """A big breaker falls and a hall full of lamps comes on: the lever, a thick stroke of iron, the room, and the current that stays a while. The stroke is .08 s after the start. Made of sines and noise only."""
    pre=.08;n=int(4.6*SR);t=np.arange(n)/SR-pre;r=np.random.default_rng(21);on=lambda a:np.clip((t-a)*4000,0,1)
    band=lambda a,b,o=2:sosfilt(butter(o,[a,b],"band",fs=SR,output="sos"),r.standard_normal(n))
    ring=lambda a,modes:sum(g*np.sin(2*np.pi*f*(t-a)+k)*np.exp(-np.clip(t-a,0,None)/d) for k,(f,g,d) in enumerate(modes))*on(a)
    lever=sum(g*(band(1100,5200)*np.exp(-np.clip(t-a,0,None)/.005)*on(a)*1.2+.30*ring(a,((1180,1,.030),(1730,.8,.026),(2410,.6,.020),(3350,.4,.014)))) for a,g in ((-.066,.55),(-.022,.35),(.0,.5)))
    drop=2*np.pi*np.cumsum(np.where(t>0,46+52*np.exp(-np.clip(t,0,None)/.045),0))/SR
    iron=lambda a,g:g*(ring(a,((94,1.,.34),(149,1.,.28),(213,1.05,.24),(317,.95,.19),(446,.8,.15),(604,.6,.11),(838,.42,.08)))+1.5*band(170,1300)*np.exp(-np.clip(t-a,0,None)/.022)*on(a))
    dry=np.tanh(.62*(iron(0,1)+iron(.047,.38)))*1.0+.85*np.sin(drop)*np.exp(-np.clip(t,0,None)/.42)*on(0)+.55*lever
    m=int(3.2*SR);s=np.arange(m)/SR;hall=np.zeros((m,2))
    for lo,hi,d,g in ((80,300,.85,1.),(300,1000,.70,1.),(1000,3500,.38,.6)):
        z=sosfilt(butter(2,[lo,hi],"band",fs=SR,output="sos"),r.standard_normal((m,2)),axis=0);hall+=g*z/z.std()*np.exp(-s/d)[:,None]
    hall*=np.clip((s-.024)/.012,0,1)[:,None];hall/=np.sqrt((hall**2).sum(0));taps=np.zeros((m,2))
    for k,(a,g) in enumerate(((.029,.42),(.043,.36),(.067,.30),(.098,.24),(.141,.18))):taps[int(a*SR),k%2]+=g;taps[int(a*1.13*SR),1-k%2]+=g*.8
    y=np.stack([dry+fftconvolve(dry,.75*hall[:,c]+taps[:,c])[:n] for c in range(2)],1)
    buzz=sum(g*np.sin(2*np.pi*f*t+k) for k,(f,g) in enumerate(((120,1),(240,.8),(360,.45),(480,.5),(600,.25),(840,.18))))*np.clip(t/.05,0,1)*np.exp(-np.clip(t,0,None)/hum)
    y/=np.abs(y).max();y+=.022*buzz[:,None];return y*np.clip((n-np.arange(n))/(.5*SR),0,1)[:,None],pre
GO=S(21);low=np.zeros((NN,2));B_=bass()
# the last half second before the lamps is dark for the ear as well
mu*=np.interp(TA,[HIT-.62,HIT-.45,HIT-.02,HIT],[1,.12,.12,1])[:,None]
for at,g in ((S0,.42),(S(1),1.15),(S(7),.34),(S(8),.32),(S(12),.40),(S(14),.42),(HIT,1.9),(GO,.42),(S(22),.45),(S(23),.45),(S(24),.62),(LOGO,.85),(LOGO+2.25,.45)):i=int(at*SR);low[i:i+len(B_)]+=B_[:NN-i]*g
# the breaker: for the title and for all the lamps on the runway; a small one when the title goes dark
iron=np.zeros((NN,2));K_,pre=breaker()
for at,g in ((TITLE,.80),(POWER,1.25),(HIT,1.9)):i=int((at-pre)*SR);iron[i:i+len(K_)]+=K_[:NN-i]*g
q=K_[:int(1.3*SR)]*np.linspace(1,0,int(1.3*SR))[:,None];i=int((DARK-pre)*SR);iron[i:i+len(q)]+=q*.17
# the machines in front: each place at its own level, going over into the next around the cut
machine=raw("plan/loops.raw")[:NN].copy();bottom=sosfilt(butter(2,130,fs=SR,output="sos"),machine,axis=0);rise=np.tanh(3*bottom/np.abs(bottom).max()*2)*np.abs(bottom).max()*.35
machine+=.7*bottom+sosfilt(butter(2,[110,500],"band",fs=SR,output="sos"),rise,axis=0)
machine+=.9*sosfilt(butter(2,[250,5500],"band",fs=SR,output="sos"),machine,axis=0)
LV=[(0,S0,-33),(S0,S(0,3),-35),(S(0,3),S(1),-38),(S(1),S(1,3),-26),(S(1,3),S(1,4.5),-27),(S(1,4.5),S(3,1.5),-33),(S(3,1.5),S(6,.75),-24),(S(6,.75),S(6,3.75),-31),
 (S(6,3.75),S(7),-12),(S(7),S(7,3),-9),(S(7,3),S(8,1.5),-29),(S(8,1.5),S(8,3),-24),(S(8,3),S(8,4.5),-30),(S(8,4.5),S(10,3),-24),(S(10,3),S(10,4.5),-30),(S(10,4.5),S(11,3),-24),(S(11,3),S(11,4.875),-30),(S(11,4.875),S(12,3),-23),(S(12,3),S(13),-30),(S(13),S(13,2.25),-27),
 (S(13,2.25),S(14),-9),(S(14),S(14,2.25),-7.5),(S(14,2.25),S(14,4.5),-6),(S(14,4.5),S(15,1.5),-26),(S(15,1.5),S(16),-15),(S(16),S(16,3),-15.5),(S(16,3),S(16,4.5),-27),(S(16,4.5),S(17),-14),(S(17),S(17,2.25),-16.5),(S(17,2.25),S(17,3.75),-28),(S(17,3.75),S(18,4.5),-15.5),(S(18,4.5),S(19,3),-30),(S(19,3),S(19,4.5),-27),(S(19,4.5),HIT,-33),
 # the take-off: from idle up to the loudest there is, beside the engine and behind it more than in front of the windows
 (HIT,S(20,2.6),-19),(S(20,2.6),S(20,3.75),-14),(S(20,3.75),S(20,5),-10.5),(S(20,5),GO,-8.5),(GO,S(21,.75),-6.5),(S(21,.75),S(21,1.5),-5),(S(21,1.5),S(21,3),-4),(S(21,3),S(21,4.5),-7.5),(S(21,4.5),S(22,4.5),-5),(S(22,4.5),S(23),-8),(S(23),S(23,3),-5),(S(23,3),S(23,4.5),-8),(S(23,4.5),S(24),-5),
 (S(24),S(24,3),-4.5),(S(24,3),S(25),-7.5),(S(25),S(25,3),-3.5),(S(25,3),S(26),-8),(S(26),S(26,3),-17),(S(26,3),S(27,3),-25),(S(27,3),LOGO-.45,-29),(LOGO-.45,LOGO,-23),(LOGO,LOGO+1.5,-17),(LOGO+1.5,LOGO+2.6,-20),(LOGO+2.6,CARD,-60),(CARD,END,-34)]
key=[]
for a,b,level in LV:
    i,j=int((a+.2)*SR),int((b-.15)*SR);now=20*np.log10(np.sqrt((machine[i:j]**2).mean())+1e-6);g=np.clip(level-now,-60,30);key+=[(a+.2,g),(b-.13,g)]
gain=10**(avg(np.interp(TA,*zip(*key)),int(.12*SR))/20);machine*=gain[:,None]
# the radio and the pilots; everything else steps back while somebody speaks
vo=np.zeros((NN,2));duck=np.zeros(NN)
def speak(at,id_,d,lp=None):
    v=dec(["-i",f"plan/voice/{id_}.wav","-ac","1"]).astype(float)
    if lp:v=sosfilt(butter(2,lp,"band",fs=SR,output="sos"),v)
    r=np.sqrt((v[np.abs(v)>np.abs(v).max()*.05]**2).mean());v*=.19*10**(d/20)/r;v=np.tanh(v*1.4)/1.4;i=int(at*SR);vo[i:i+len(v)]+=v[:NN-i,None];duck[max(0,i-int(.08*SR)):i+len(v)]=1
for at,id_,d in VOICE:speak(at,id_,d)
# the open receiver: the first call is heard over the sleeping aircraft; in the flight deck the radio lives only from battery 1 on
r=np.random.default_rng(9);hiss=sosfilt(butter(2,[500,2900],"band",fs=SR,output="sos"),r.standard_normal(NN));hiss/=hiss.std();c0,c1=VOICE[0][0],VOICE[2][0]
open_=np.interp(TA,[c0-.25,c0-.05,c0+4.0,c0+4.4,S0-.02,S0,S0+.05,S0+.5,c1-.5,c1,c1+5.2,c1+5.6],[0,.012,.012,0,0,.030,.030,.009,.009,.012,.010,0]);vo+=(hiss*open_)[:,None]
m=int(1.6*SR);r=np.random.default_rng(5);air=r.standard_normal((m,2))*np.exp(-np.arange(m)/SR/.35)[:,None];air=sosfilt(butter(2,[300,2600],"band",fs=SR,output="sos"),air,axis=0);air/=np.sqrt((air**2).sum(0));vo+=.22*np.stack([fftconvolve(vo[:,c],air[:,c])[:NN] for c in range(2)],1)
press=np.zeros(NN)
for k,at,_ in CLICKS:i=int(at*SR);press[max(0,i-int(.03*SR)):i+int(.11*SR)]=1 # a hand's breadth of room for every key that is pressed
step=lambda d,k:10**((-d*avg(duck,int(.22*SR))-k*avg(press,int(.05*SR)))/20)[:,None];mu*=step(3,0);machine*=step(6,2) # only words still move the music, and only a little
room_=1-.55*np.interp(TA,[HIT-.02,HIT,HIT+.22,HIT+.9],[0,1,1,0])-.7*np.interp(TA,[HIT-.6,HIT-.45,HIT-.03,HIT-.02],[0,1,1,0]);machine*=room_[:,None] # the engines leave the stroke its place, the music does not move
clicks=raw("plan/clicks.raw")[:NN]*3.6
# every key that is pressed is heard over what else there is: at least -3 dB in its tenth of a second
rest=mu*.62+machine+vo+low*.9+iron;level=lambda z,a:20*np.log10(np.sqrt((z[int(a*SR):int((a+.12)*SR)]**2).mean())+1e-9)
gk=[(a,max(0,-3-(level(clicks,a)-level(rest,a)))) for k,a,_ in sorted(CLICKS,key=lambda c:c[1])];kp=[]
for i,(a,g_) in enumerate(gk):kp+=[(a-.03,g_),(min(a+.25,gk[i+1][0]-.04) if i+1<len(gk) else a+.25,g_)]
clicks*=10**(np.interp(TA,*zip(*kp))/20)[:,None]
x=rest+clicks
x=np.tanh(x*1.1)/1.1
x[-int(1.2*SR):]*=np.linspace(1,0,int(1.2*SR))[:,None]
def save(f,y):w=wave.open(f,"wb");w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((np.clip(y,-1,1)*32767).astype("<i2").tobytes());w.close()
def lufs(f):
    r=subprocess.run(["ffmpeg","-hide_banner","-i",f,"-af","ebur128=peak=true","-f","null","-"],capture_output=True,text=True).stderr;s=r[r.rindex("Summary"):]
    return float(re.search(r"I:\s+(-?[\d.]+)",s)[1]),float(re.search(r"Peak:\s+(-?[\d.]+)",s)[1]),re.search(r"LRA:\s+(-?[\d.]+)",s)[1]
def limit(z,top=.80): # looks 6 ms ahead at the peaks between the samples as well, and gives way smoothly
    p=np.abs(resample_poly(z,4,1,axis=0)).reshape(len(z),4,2).max((1,2));w=int(.006*SR);need=np.minimum(1,top/np.maximum(p,1e-9))
    need=minimum_filter1d(need,2*w+1);out=np.empty_like(need);k=np.exp(-1/(.12*SR));g_=1.
    for i,n in enumerate(need.tolist()):g_=n if n<g_ else 1-(1-g_)*k if 1-(1-g_)*k<n else n;out[i]=g_
    return z*np.minimum(avg(out,w),1)[:,None]
g=.6
for _ in range(3):
    y=limit(x*g);save("plan/mix.wav",y);l=lufs("plan/mix.wav");g*=10**((-14-l[0])/20)
print("loudness, peak, range",l)
R=lambda z,a,b:20*np.log10(np.sqrt((z[int(a*SR):int(b*SR)]**2).mean())+1e-9)
for n_,a in (("title",TITLE),("power",POWER),("runway",HIT)):
    f=butter(2,[200,900],"band",fs=SR,output="sos");q=lambda z:sosfilt(f,z[int((a-.1)*SR):int((a+.4)*SR)],axis=0)[int(.1*SR):];l_=lambda z:round(20*np.log10(np.sqrt((q(z)**2).mean())+1e-9),1)
    print("breaker,",n_,"200-900 Hz in .4 s: breaker, rest, all in the film",l_(iron*g),l_((x-iron)*g),l_(y))
print("voice against the rest",[(i,round(R(vo*g,a,a+.6)-R((x-vo)*g,a,a+.6),1)) for a,i,_ in VOICE])
print("clicks against the rest",[(round(a,1),round(R(clicks*g,a,a+.12)-R((x-clicks)*g,a,a+.12),1)) for k,a,_ in CLICKS])
print("each 1.5 s from the first stroke: all/music/machine");print(" ".join(f"{t:.0f}:{R(y,t,t+1.5):.0f}/{R(mu*.62*g,t,t+1.5):.0f}/{R(machine*g,t,t+1.5):.0f}" for t in np.arange(S0-13.5,END-1.5,1.5)))
print("steps at the cuts, dB:",[(round(s[0],1),round(R(y,s[0]+.05,s[0]+.55)-R(y,s[0]-.55,s[0]-.05),1)) for s in SHOTS if s[0]>1 and abs(R(y,s[0]+.05,s[0]+.55)-R(y,s[0]-.55,s[0]-.05))>4.5])
