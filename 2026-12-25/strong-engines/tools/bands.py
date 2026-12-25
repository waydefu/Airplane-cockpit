# python3 bands.py before after : mono, windows of 4 s, dB in 30-150, 150-800, 800-8000 Hz
import sys,numpy as np
def load(p):return np.frombuffer(open(p,'rb').read(),'<i2').reshape(-1,2).mean(1)/32768
def b(x,t):
    s=x[int((t-2)*48000):int((t+2)*48000)];w=np.hanning(len(s));f=np.fft.rfftfreq(len(s),1/48000);p=abs(np.fft.rfft(s*w))**2/len(s)/(w**2).sum()*2
    return [10*np.log10(p[(f>=a)&(f<z)].sum()+1e-20) for a,z in((30,150),(150,800),(800,8000))]
A,B=sys.argv[1:3]
for c in("outside","cockpit","start"):
    x,y=load(f"{A}-{c}.pcm"),load(f"{B}-{c}.pcm")
    for t in(3,10,17,23):
        p,q=b(x,t),b(y,t);print(f"{c:8}{t:3}s "+"  ".join(f"{u:6.1f}>{v:6.1f} ({v-u:+.1f})" for u,v in zip(p,q)))
