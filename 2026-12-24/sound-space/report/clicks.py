# decay inside the clicks (do they already contain a room?) and whether a cockpit tail would be heard over the fans
import sys,json,math,numpy as np
sys.path.insert(0,__import__("os").environ["A320_WORK"]+"/sfx-space/ours")
from an import *
gain={"button":.5,"button2":.55,"fcu":.45,"switch":.4,"knob":.3,"lever":.55,"flaplever":.6,"relay":.6,"relayBattery":.35,"chime":.35}
from scipy import signal as S
def kf(x,phone):
    y=S.lfilter(kb2,ka2,S.lfilter(kb1,ka1,x))
    if phone:
        b,a=S.butter(1,300,"high",fs=48000)
        for _ in range(4):y=S.lfilter(b,a,y)
    return y
for n,g in gain.items():
    r=B[n]["rate"];x=np.fromfile(D+f"buf-{n}-0.f32",dtype="<f4").astype(float)*g*.72
    e=np.cumsum((x**2)[::-1])[::-1];e/=e[0];t=lambda d:np.argmax(e<10**(-d/10))/r*1000
    pk=np.argmax(abs(x));
    y=kf(np.concatenate([x,np.zeros(4800)]),True);E=(y**2).sum()
    # tail energy of a 0.12 s room at wet w spread over the first 60 ms
    out=[]
    for wet in (-6,-10,-14):
        T=.12;frac=1-10**(-6*.06/T);out.append(round(-.691+db(2*E*10**(wet/10)*frac/(.06*48000)),1))
    print(f"{n:13s} len {len(x)/r*1000:5.0f} ms, energy -10/-20/-30 dB after {t(10):.0f}/{t(20):.0f}/{t(30):.0f} ms, peak {20*math.log10(abs(x).max()):.1f} dBFS at {pk/r*1000:.0f} ms; click over 100 ms {-.691+db(2*E/4800):.1f} LUFS(phone); room tail over 60 ms wet -6/-10/-14: {out}")
for s in ("cold","ext","packs","idle2"):print(s,"inside bed phone",round(measure(G['states'][s]['inside'])['phone'],1))
