import sys,subprocess,numpy as np
def load(p,r=44100):
    b=subprocess.run(["ffmpeg","-v","error","-i",p,"-ac","1","-ar",str(r),"-f","f32le","-"],capture_output=True).stdout
    return np.frombuffer(b,np.float32).astype(float),r
def peaks(x,r,n=8,fmin=80,rng=30):
    if len(x)<256:return []
    N=max(1<<17,len(x));X=np.abs(np.fft.rfft(x*np.hanning(len(x)),N));f=np.fft.rfftfreq(N,1/r)
    w=max(1,int(1.5*r/len(x)/(r/N)));out=[];Y=X.copy();Y[f<fmin]=0;top=Y.max()+1e-20
    while len(out)<n:
        i=Y.argmax()
        if Y[i]<top*10**(-rng/20):break
        out.append((round(f[i],1),round(20*np.log10(Y[i]/top),1)));Y[max(0,i-3*w):i+3*w]=0
    return out
def segs(x,r,thr=-25,win=.005,gap=.02):
    n=int(win*r);e=np.sqrt(np.convolve(x*x,np.ones(n)/n,'same'))[::n//2];d=20*np.log10(e/e.max()+1e-9);on=d>thr;t=np.arange(len(d))*(n//2)/r
    s=[];a=None
    for i,o in enumerate(on):
        if o and a is None:a=t[i]
        if not o and a is not None:s.append([a,t[i]]);a=None
    if a is not None:s.append([a,t[-1]])
    m=[]
    for q in s:
        if m and q[0]-m[-1][1]<gap:m[-1][1]=q[1]
        else:m.append(q)
    return m
for p in sys.argv[1:]:
    x,r=load(p);print("==",p.split('/')[-1],"%.3fs peak %.1f dBFS rms %.1f"%(len(x)/r,20*np.log10(abs(x).max()+1e-9),20*np.log10(np.sqrt((x*x).mean())+1e-9)),"rate",subprocess.run(["ffprobe","-v","error","-show_entries","stream=sample_rate,channels","-of","csv=p=0",p],capture_output=True,text=True).stdout.strip())
    print("  all",peaks(x,r))
    for a,b in segs(x,r)[:14]:print("  %.3f-%.3f"%(a,b),peaks(x[int(a*r):int(b*r)],r,5,rng=22))
