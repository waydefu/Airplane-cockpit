# how much the loudness beats at 3-40 Hz, and the lines that stick out of the noise, per file and time
import subprocess,numpy as np
from concurrent.futures import ThreadPoolExecutor
import os;D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','');R=16000
def load(n):
    return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',D+n+'.mp3','-ac','1','-ar',str(R),'-f','f32le','-'],capture_output=True).stdout,np.float32)
def one(a):
    n,t=a;x=load(n)[int(t*R):int((t+4)*R)];out=[]
    X=np.fft.rfft(x);f=np.fft.rfftfreq(len(x),1/R)
    for lo,hi in((100,400),(400,1600),(1600,6000)):
        y=np.fft.irfft(np.where((f>=lo)&(f<hi),X,0),len(x));e=y**2
        k=R//200;e=e[:len(e)//k*k].reshape(-1,k).mean(1);e=np.sqrt(e);m=e.mean()
        E=np.abs(np.fft.rfft((e/m-1)*np.hanning(len(e))))*4/len(e);g=np.fft.rfftfreq(len(e),1/200)
        s=(g>=3)&(g<=60);i=np.argmax(E*s);out.append(f'{lo}-{hi}: depth {np.std(e/m)*100:3.0f}% peak {g[i]:4.1f}Hz {E[i]*100:3.0f}%')
    P=20*np.log10(np.abs(np.fft.rfft(x*np.hanning(len(x))))+1e-9);l=[]
    w=int(60*4)
    for i in range(80*4,3000*4):
        if P[i]==P[max(0,i-20):i+21].max():
            q=P[i]-np.median(P[max(0,i-w):i+w])
            if q>18:l.append((q,f[i]))
    return n,t,out,[f'{b:.0f}(+{a:.0f})' for a,b in sorted(sorted(l,reverse=True)[:12],key=lambda z:z[1])]
J=[(f'{v}-{p}',t) for p in('outside','cockpit','start') for t in((2,17) if p!='start' else (22,)) for v in('before','after')]
with ThreadPoolExecutor(4) as e:
    for n,t,o,l in e.map(one,J):print(n,t,'\n  ','\n   '.join(o),'\n   lines',' '.join(l))
