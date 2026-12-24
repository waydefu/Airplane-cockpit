import sys,subprocess,numpy as np
f=__import__("os").environ["A320_WORK"]+"/sfx/engine/audio/fs_ryding7.mp3";sr=3000;n=3000;N=24000
x=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",f,"-vn","-ac","1","-ar",str(sr),"-f","f32le","-"],capture_output=True).stdout,np.float32)
w=np.hanning(n);fr=np.fft.rfftfreq(N,1/sr)
def spec(t):
    i=int(t*sr)-n//2;s=np.zeros(n,np.float32);a=max(0,i);b=min(len(x),i+n);s[a-i:b-i]=x[a:b]
    return np.abs(np.fft.rfft(s*w,N))**2/((w**2).sum()*sr/2)
def follow(t0,t1,f0,sl=4,dt=.5):
    out=[];p=f0;t=t0;d=0;step=dt if t1>t0 else -dt
    while (t-t1)*step<0:
        S=spec(t);m=(fr>p+d-sl)&(fr<p+d+sl);m=m if m.any() else (fr>p-sl)&(fr<p+sl);k=np.where(m)[0][S[m].argmax()];q=fr[k];lev=10*np.log10(S[max(0,k-12):k+13].sum()*fr[1]);bg=np.median(10*np.log10(S[max(0,k-200):k+200]+1e-15));out.append((t,q,10*np.log10(S[k]*1.5)-0,10*np.log10(S[k])-bg,lev))
        d=max(-3,min(3,.5*d+.5*(q-p)));p=q;t+=step
    return out
def show(name,o,every=4,per=None):
    print("##",name);print("  "+"  ".join(f"{t:.0f}s:{q:.0f}Hz"+(f"={100*q/per:.0f}%" if per else "")+f"({l:.0f}dBFS)" for t,q,a,e,l in o[::every]))
N2=16645/60
b=follow(141,48,185,5);show("engine B 1/rev backwards",b[::-1],6,N2)
a=follow(33,.5,184,5);show("engine A 1/rev backwards",a[::-1],4,N2)
g=follow(112,133,138,6);show("B growl H1",g,4);g=follow(112,133,278,8);show("B growl H2",g,4);g=follow(112,133,415,10);show("B H3",g,4)
g=follow(5,28,130,6);show("A growl H1",g,4);g=follow(5,28,265,8);show("A growl H2",g,4)
sm=lambda v:v
print("A-weighted-ish overall levels")
def band(t0,t1):
    s=x[int(t0*sr):int(t1*sr)];return 10*np.log10((s**2).mean())
