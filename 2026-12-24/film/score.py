# SPDX-License-Identifier: GPL-2.0-only
"""Trailer score, made from nothing but arithmetic: no samples, no recordings."""
import numpy as np, wave
from scipy.signal import butter, sosfilt, fftconvolve
SR=48000; T=26.; N=int(SR*T); rng=np.random.default_rng(7); mix=np.zeros((N+SR*6,2)); send=np.zeros_like(mix)
hz=lambda m:440*2**((m-69)/12)
def filt(x,f,kind='low',o=2): return sosfilt(butter(o,np.array(f)/(SR/2),kind,output='sos'),x,axis=0)
def put(x,at,g=1.,wet=.3,pan=0.):
    if x.ndim==1: x=np.stack([x*np.sqrt((1-pan)/2),x*np.sqrt((1+pan)/2)],1)*1.414
    i=int(at*SR); n=min(len(x),len(mix)-i); mix[i:i+n]+=x[:n]*g; send[i:i+n]+=x[:n]*g*wet
def env(n,a,r): t=np.arange(n)/SR; d=n/SR; return np.minimum(1,t/a)**1.5*np.minimum(1,(d-t).clip(0)/r)**1.5
def saws(f,d,voices=7,spread=.012,vib=.004):
    n=int(d*SR); t=np.arange(n)/SR; o=np.zeros((n,2))
    for v in range(voices):
        c=(v/(voices-1)*2-1); g=f*(1+c*spread)*(1+vib*np.sin(2*np.pi*(4.7+.5*rng.random())*t+rng.random()*6)*np.minimum(1,t/.6)); p=np.cumsum(g)/SR+rng.random()
        # band-limited sawtooth
        s=sum(np.sin(2*np.pi*k*p)/k for k in range(1,int(min(26,9000/f))+1)); o[:,0]+=s*np.sqrt((1-c*.8)/2); o[:,1]+=s*np.sqrt((1+c*.8)/2)
    return o/voices
def strings(m,at,d,g,bright=1800,a=.5,r=.9): x=filt(saws(hz(m),d),bright)*env(int(d*SR),a,r)[:,None]; put(x,at,g,.55)
def boom(at,g=1.,f0=92,f1=31,d=3.2):
    t=np.arange(int(d*SR))/SR; p=np.cumsum(f1+(f0-f1)*np.exp(-t*13))/SR; x=np.sin(2*np.pi*p)*np.exp(-t*1.5); x=np.tanh(2.2*x)*.7
    k=filt(rng.standard_normal(len(t)),900)*np.exp(-t*24)*1.4; put(x+k,at,g,.35)
def braam(at,m,d,g):
    n=int(d*SR); t=np.arange(n)/SR; x=np.zeros((n,2))
    for o,w in ((0,1.),(7,.5),(12,.65),(-12,.8)): x+=saws(hz(m+o),d,5,.008,.0015)*w
    e=np.minimum(1,t/.05)*np.exp(-t*1.05/d*2.2); open_=np.exp(-t*2.2)[:,None]; x=filt(x,480)*(1-open_)+filt(x,2400)*open_; put(np.tanh(x*2.4)*e[:,None],at,g,.6)
def piano(m,at,g):
    d=5.;t=np.arange(int(d*SR))/SR;f=hz(m);x=sum(np.sin(2*np.pi*f*k*np.sqrt(1+.0004*k*k)*t+k)*np.exp(-t*(.55+.42*k))/k**1.25 for k in range(1,9)); x*=np.minimum(1,t/.004); put(x,at,g,.75,rng.uniform(-.2,.2))
def riser(at,d,g):
    n=int(d*SR); u=np.arange(n)/n; w=rng.standard_normal((n,2)); lo,hi=filt(w,700),filt(w,(1500,7500),'band'); put((lo*(1-u)[:,None]*.3+hi*u[:,None])*(u**2.6)[:,None],at,g,.3)
def spool(at,d,g):   # a turbine running up, on a note that ends on the key
    n=int(d*SR); u=np.arange(n)/n; f=70+(hz(74)-70)*u**1.7; p=np.cumsum(f)/SR; x=sum(np.sin(2*np.pi*p*k)/k**1.4 for k in (1,2,3,5)); put(x*(u**1.8)*np.minimum(1,(1-u)*n/SR/.03),at,g,.5)
def click(at,g):     # a switch: two contacts and a relay
    for q,(dt,f) in enumerate(((0,2600),(.045,1700),(.19,900))):
        t=np.arange(int(.05*SR))/SR; put(filt(rng.standard_normal(len(t)),(f*.6,f*1.7),'band')*np.exp(-t*170)*3,at+dt,g*(1,.7,.45)[q],.35,.15)
B=.5                 # half a second a beat: 120 to the minute
# 1. darkness, one switch
air=filt(rng.standard_normal((int(9*SR),2)),160)*env(int(9*SR),2,2)[:,None]; put(air,0,.5,.2)
click(2.,.55); boom(2.19,.75)
strings(26,2.2,7.2,.42,240,1.8,1.2); strings(38,2.6,6.8,.20,420,2.2,1.)
# 2. screens wake: heartbeat, single notes
for k in range(6): boom(4+k*1.,.30+.03*k,60,40,.5); boom(4.28+k,.20+.02*k,55,38,.4)
for k,m in enumerate((74,77,76,69,74,81)): piano(m,4+k,.20+.012*k)
strings(62,6,4.2,.09,1300,1.6,.8); strings(65,7,3.2,.08,1500,1.4,.8)
# 3. it wakes up: D minor, B flat, F, C
chords=((38,57,62,65),(34,58,62,65),(41,57,60,65),(36,55,60,64)); at=10.
for q,c in enumerate(chords):
    d=2.; g=1+.16*q; braam(at,c[0]-0,1.95,.40*g); boom(at,.75*g)
    for m in c[1:]: strings(m,at-.05,d+.35,.115*g,1500+650*q,.18,.35); strings(m+12,at-.05,d+.35,.055*g*(q>0),2600+800*q,.25,.35)
    run=(c[1],c[2],c[3],c[2]); 
    for k in range(16):  # driving figure in short strings
        x=saws(hz(run[k%4]),.16,4,.01,0); put(filt(x,1500+500*q)*np.exp(-np.arange(len(x))/SR*17)[:,None],at+k*B/4,.30*g*(1.25 if k%4==0 else .8),.3)
    for k in (0,1,1.5,2,3,3.5): boom(at+k*B,.22*g*(1+(k==0)),110,48,.45)
    at+=d
riser(13.5,4.5,.34); spool(11.,7.,.20)
# 4. silence, then the reveal in D major
for m,g in ((26,.55),(38,.42),(50,.22),(57,.17),(62,.17),(66,.15),(69,.14),(74,.11),(78,.08)): strings(m,18.9,6.4,g,2600,.03,4.6)
boom(18.9,1.35,120,29,4.); braam(18.9,26,3.4,.42)
for k,(m,t) in enumerate(((78,20.6),(81,21.3),(86,22.1))): piano(m,t,.17)
cut=int(18.0*SR); gap=np.ones(len(mix)); gap[cut:int(18.9*SR)]=0; gap[cut-240:cut]=np.linspace(1,0,240); mix*=gap[:,None]; send*=gap[:,None]
# the room
n=int(3.6*SR); t=np.arange(n)/SR; ir=filt(rng.standard_normal((n,2)),5200)*np.exp(-t*1.75)[:,None]; ir[:int(.018*SR)]=0; ir/=np.sqrt((ir**2).sum(0))
wet=np.stack([fftconvolve(filt(send[:,c],130,'high'),ir[:,c])[:len(mix)] for c in (0,1)],1); wet[cut:int(18.9*SR)]*=np.linspace(.55,.12,int(18.9*SR)-cut)[:,None]
out=(mix+wet*.75)[:N]; out=filt(out,24,'high'); out*=np.clip((T-np.arange(N)/SR)/2.,0,1)[:,None]
out/=np.abs(out).max(); out=np.tanh(out*2.1); out*=.89/np.abs(out).max()
w=wave.open('score.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((out*32767).astype('<i2').tobytes()); w.close()
r=lambda a,b:20*np.log10(np.sqrt((out[int(a*SR):int(b*SR)]**2).mean())+1e-9); print('level dB per part',*['%.1f'%r(a,b) for a,b in ((0,2),(2,4),(4,10),(10,14),(14,18),(18.2,18.85),(18.9,21),(22,25))])
