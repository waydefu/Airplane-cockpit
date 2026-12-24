import numpy as np,subprocess,sys
def load(f,sr=12000,ss=None,t=None):
    c=['ffmpeg','-v','error']+(['-ss',str(ss)] if ss is not None else [])+(['-t',str(t)] if t else [])+['-i',f,'-ac','1','-ar',str(sr),'-f','f32le','-']
    return np.frombuffer(subprocess.run(c,capture_output=True).stdout,dtype='f4').astype(float),sr
def spec(x,sr,n):
    w=np.hanning(n);h=n//2
    fr=[x[i:i+n]*w for i in range(0,len(x)-n+1,h)]
    P=np.mean([np.abs(np.fft.rfft(f))**2 for f in fr],axis=0)/(w.sum()**2)*2
    return np.fft.rfftfreq(n,1/sr),10*np.log10(P+1e-20)
def peaks(f,S,lo,hi,prom=8,width=25,top=14):
    df=f[1];k=int(width/df);out=[]
    a,b=int(lo/df),int(hi/df)
    for i in range(max(a,k),min(b,len(S)-k)):
        if S[i]==S[i-3:i+4].max():
            bg=np.median(np.r_[S[i-k:i-3],S[i+4:i+k]])
            if S[i]-bg>prom:
                y0,y1,y2=S[i-1:i+2];d=.5*(y0-y2)/(y0-2*y1+y2)
                out.append((float(round((i+d)*df,1)),int(round(S[i]-bg)),int(round(S[i]))))
    return sorted(sorted(out,key=lambda p:-p[1])[:top])
if __name__=='__main__':
    f=sys.argv[1];n=int(sys.argv[2]);lo,hi,pr=map(float,sys.argv[3:6])
    for a in sys.argv[6:]:
        s,t=map(float,a.split(':'));x,sr=load(f,ss=s,t=t)
        print(a,peaks(*spec(x,sr,n),lo,hi,pr))
