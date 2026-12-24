"""The switches: the recordings and recipes of the web site itself (public/audio/a320, FlightGear A320-family), from the uncompressed originals."""
import numpy as np,wave,subprocess
from scipy.signal import fftconvolve,butter,sosfilt
SR=48000;rng=np.random.default_rng(5);D="own/vendor/flightgear-a320/Sounds/Cockpit/"
def cut(name,start,length,fade,db):
    r=subprocess.run(["ffmpeg","-loglevel","error","-i",D+name,"-af",f"aresample={SR}:resampler=soxr" if False else f"aresample={SR}","-ac","1","-f","f32le","-"],capture_output=True).stdout
    x=np.frombuffer(r,np.float32).astype(float)[int(start*SR):int((start+length)*SR)].copy();a=int(.001*SR);x[:a]*=np.linspace(0,1,a);k=int(fade*SR);x[-k:]*=np.linspace(1,0,k);return x*10**(db/20)
S=dict(button=cut("pushbutton.wav",.034,.05,.02,2),button2=cut("button2.wav",.338,.055,.02,-2),switch=cut("switch.wav",.013,.07,.03,-5),knob=cut("knob.wav",0,.0206,.006,-6),
       lever=cut("detenta.wav",.02,.06,.02,-5),relay=cut("relay-external.wav",.046,.355,.04,-4),relayBattery=cut("relay-battery.wav",0,.12,.03,2))
def play(parts):
    y=np.zeros(int(.9*SR))
    for n,g,rate,d in parts:
        x=S[n];z=np.interp(np.arange(0,len(x)-1,rate),np.arange(len(x)),x);i=int(d*SR);y[i:i+len(z)]+=g*z
    return y
def vary(rate,db):return 10**((2*rng.random()-1)*db/20),1+(2*rng.random()-1)*rate
count=[0]
def button():
    count[0]+=1;n="button2" if count[0]%2 else "button";g,r=vary(.05,1.5);l=.55 if n=="button2" else .5;return play([(n,l*g,r,0),(n,l*g*.5,r*1.12,.095+.03*rng.random())])
def switch():g,r=vary(.05,2);return play([("switch",.4*g,r,0)])
def rotary():g,r=vary(.05,1.5);return play([("knob",.4*g,.62*r,0),("switch",.1*g,.7*r,.012)])
def master():g,r=vary(.04,1.5);return play([("switch",.36*g,1.15*r,0),("switch",.8*g,.82*r,.12)])
def relay():return play([("relay",.6,1,0)])
def relay_bat():return play([("relayBattery",.35,1,0)])
def room(s,k,low,seed):
    r=np.random.default_rng(seed).standard_normal((int(s*SR),2));t=np.arange(len(r))/SR;r=sosfilt(butter(1,low,fs=SR,output="sos"),r,axis=0)*np.exp(-k*t)[:,None];return r/np.sqrt((r**2).sum(0))
small=room(1.0,9,4500,1)
E=[(14.0,button),(14.03,relay_bat),(14.9,button),(14.93,relay_bat),(16.7,button),(16.74,relay),(24.8,rotary),(25.7,rotary),(26.6,rotary),
   (30.2,switch),(34.25,button),(35.15,button)]+[(38.3+.25*(k+1),button) for k in range(6)]+[(42.35,switch),(46.4,rotary),(48.2-.12,master),(59.0-.12,master),
   (61.95,switch),(62.35,switch),(62.75,switch),(63.10,switch),(63.16,switch),(63.50,switch),(65.29,relay)]
LEVEL={button:.60,switch:.62,rotary:.62,master:.70,relay:.42,relay_bat:.30}
def track(seconds):
    out=np.zeros((int((seconds+5)*SR),2))
    for at,make in E:
        x=make();x=x/np.abs(x).max()*LEVEL[make]*(.75 if 38.3<at<40.1 else 1);y=np.zeros((len(x)+len(small)-1,2))
        for c in range(2):y[:,c]=.16*fftconvolve(x,small[:,c]);y[:len(x),c]+=x
        i=int(at*SR);out[i:i+len(y)]+=y[:len(out)-i]
    return out[:int(seconds*SR)]
if __name__=="__main__":
    t=track(98);w=wave.open("clicks97.wav","wb");w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((np.clip(t,-1,1)*32767).astype("<i2").tobytes());w.close();print({k:(round(len(v)/SR,3),round(float(np.abs(v).max()),2)) for k,v in S.items()},np.abs(t).max())
