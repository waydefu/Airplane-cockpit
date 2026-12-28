"""titan-long.wav longer twice: strokes 11 to 14 of the piece come twice (24 s for the engines, flaps and glass) and 19 to 22 (24 s for the flight). Writes music/titan-full.wav."""
import subprocess,numpy as np,wave
from scipy.signal import butter,sosfiltfilt
SR=48000;a=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i","music/titan-long.wav","-ac","2","-ar",str(SR),"-f","f32le","-"],capture_output=True).stdout,np.float32).reshape(-1,2).astype(float)
S=lambda k:13.69+6*(k+4)+.012
def env(t,l,lo,hi):
    x=sosfiltfilt(butter(2,[lo,hi],"band",fs=SR,output="sos"),a[int((t-.5)*SR):int((t+l+.5)*SR)].mean(1));k=int(.004*SR);return np.convolve(np.abs(x),np.ones(k)/k,"same")[int(.5*SR)::12][:int(l*SR/12)]
r=lambda x,t,l:20*np.log10(np.sqrt((x[int(t*SR):int((t+l)*SR)]**2).mean()))
def twice(x,A_,B_,off):
    """x with [A_,B_) played again after B_, joined over the last .75 s before the stroke"""
    j=int((B_-.03)*SR);i=int((A_-.03+off)*SR);n=int(.75*SR);g=r(x,B_-2,5)-r(x,A_-2,5);u=np.linspace(0,1,n)[:,None];w0,w1=np.cos(u*np.pi/2),np.sin(u*np.pi/2)
    m=int((B_-A_)*SR);tail=x[i:].copy();tail[:m]*=10**(np.interp(np.arange(m)/SR,[0,(B_-A_)*.75,B_-A_-.1],[g,g*.6,0])/20)[:,None]
    o=np.concatenate([x[:j-n],x[j-n:j]*w0+x[i-n:i]*w1*10**(g/20),tail]);print("levels differ",round(g,2),"joint",[round(float(r(o,B_+q,.25)),1) for q in np.arange(-1.5,1.5,.25)],"natural",[round(float(r(x,B_+q,.25)),1) for q in np.arange(-1.5,1.5,.25)]);return o
def offset(A_,B_):
    out=[]
    for lo,hi in((40,140),(200,900),(2000,7000)):
        E=env(B_-1.5,6,lo,hi);out.append(max((np.corrcoef(np.log(E+1e-5),np.log(env(A_-1.5+d,6,lo,hi)+1e-5))[0,1],round(d*1000,1)) for d in np.arange(-.04,.0401,.001)))
    print("offsets",[(round(float(c),2),float(d)) for c,d in out]);return float(max(out)[1])/1000
o2=offset(S(19),S(23));o1=offset(S(11),S(15));out=twice(a,S(19),S(23),o2);out=twice(out,S(11),S(15),o1)
print("length",len(out)/SR,"peak",np.abs(out).max())
f=wave.open("music/titan-full.wav","wb");f.setnchannels(2);f.setsampwidth(2);f.setframerate(SR);f.writeframes((np.clip(out/1.2,-1,1)*32767).astype("<i2").tobytes());f.close()
