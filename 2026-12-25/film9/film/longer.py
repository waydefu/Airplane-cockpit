"""The piece with its strokes 4 to 7 played twice: harmony and beat come back every 24 s, and the loudness fits there best."""
import subprocess,numpy as np,wave
SR=48000;a=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i","../v7/music/titan.mp3","-ac","2","-ar",str(SR),"-f","f32le","-"],capture_output=True).stdout,np.float32).reshape(-1,2).astype(float)
S=lambda k:13.69+6*k
from scipy.signal import butter,sosfiltfilt
def env(t,l,lo,hi):
    x=sosfiltfilt(butter(2,[lo,hi],"band",fs=SR,output="sos"),a[int((t-.5)*SR):int((t+l+.5)*SR)].mean(1));e=np.abs(x);k=int(.004*SR);return np.convolve(e,np.ones(k)/k,"same")[int(.5*SR)::12][:int(l*SR/12)]
for lo,hi in((40,140),(200,900),(2000,7000)):
    A=env(S(8)-1.5,9,lo,hi);best=[]
    for d in np.arange(-.06,.0601,.0005):
        B=env(S(4)-1.5+d,9,lo,hi);best.append((np.corrcoef(np.log(A+1e-5),np.log(B+1e-5))[0,1],round(d*1000,1)))
    print(lo,hi,max(best))
import sys
D=float(sys.argv[1])/1000 if len(sys.argv)>1 else 0
j=int((S(8)-.03)*SR);i=int((S(4)-.03+D)*SR);n=int(.75*SR)   # over the last three quarters of a second before the stroke
u=np.linspace(0,1,n)[:,None];w0,w1=np.cos(u*np.pi/2),np.sin(u*np.pi/2)
tail=a[i:].copy();m=int(24*SR);tail[:m]*=10**(np.interp(np.arange(m)/SR,[0,18,23.9],[1.6,1.6,0])/20)[:,None]   # the second time is on the way up as well
out=np.concatenate([a[:j-n],a[j-n:j]*w0+a[i-n:i]*w1*10**(1.6/20),tail])
p=np.abs(out).max();print("length",len(out)/SR,"peak",p)
f=wave.open("music/titan-long.wav","wb");f.setnchannels(2);f.setsampwidth(2);f.setframerate(SR);f.writeframes((np.clip(out,-1,1)*32767).astype("<i2").tobytes());f.close()
r=lambda t,l=.25:round(20*np.log10(np.sqrt((out[int(t*SR):int((t+l)*SR)]**2).mean())),1)
print("around the joint",[r(S(8)+x) for x in np.arange(-3,3,.25)]);print("natural 7-8  ",[round(20*np.log10(np.sqrt((a[int((S(8)+x)*SR):int((S(8)+x+.25)*SR)]**2).mean())),1) for x in np.arange(-3,3,.25)])
