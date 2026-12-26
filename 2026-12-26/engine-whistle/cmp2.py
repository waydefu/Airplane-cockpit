import sys,numpy as np
from scipy.io import wavfile
from scipy.signal import stft
from scipy.ndimage import median_filter
def load(f):
    sr,x=wavfile.read(f);x=x.astype(float);return x/32768 if abs(x).max()>2 else x
def spec(x,a,b,n):
    m=x[int(a*48000):int(b*48000)].mean(1);f,t,Z=stft(m,48000,nperseg=n,noverlap=n//2);return f,(abs(Z)**2).mean(1)
P=[('LEAP near','r1.wav',6,8.2),('PW full','r2.wav',16,29),('neo pure','r3.wav',1,18),('XP takeoff','r4.wav',12,40),('PW idle','r2.wav',.2,3.5),('XP idle','r4.wav',.2,3.5)]
for t in sys.argv[1:]:P+=[(t+' out idle',f'out/{t}-outside.wav',2,5),(t+' engine 16-20',f'out/{t}-outside.wav',16.5,20),(t+' tail full',f'out/{t}-outside.wav',22,27),(t+' cock idle',f'out/{t}-cockpit.wav',2,5),(t+' cock full',f'out/{t}-cockpit.wav',22,27)]
c=[31.5,63,125,250,500,1000,2000,4000,8000]
print(' '*18,*[f'{int(k):>4}' for k in c],'  rms | low comb 40-450 Hz: lines>8 dB | tones 450-9000 Hz')
for n,f,a,b in P:
    x=load(f);F,p=spec(x,a,b,8192);T=p[(F>22)&(F<11300)].sum()
    r=[10*np.log10(p[(F>=k/2**.5)&(F<k*2**.5)].sum()/T+1e-9) for k in c]
    F,p=spec(x,a,b,16384);q=10*np.log10(p+1e-14);d=q-median_filter(q,size=61);o=[]
    for i in np.argsort(-d):
        if 40<F[i]<9000 and d[i]>5 and all(abs(F[i]-z)>25 for z,_ in o):o.append((F[i],d[i]))
    low=sum(1 for z,v in o if z<450 and v>8);hi=sorted(sorted([w for w in o if w[0]>=450],key=lambda w:-w[1])[:6])
    rms=20*np.log10(np.sqrt((x[int(a*48000):int(b*48000)]**2).mean()))
    print(n.ljust(18),*[f'{v:4.0f}' for v in r],f'{rms:6.1f} | {low} |',' '.join(f'{z:.0f}:{v:.0f}' for z,v in hi))
