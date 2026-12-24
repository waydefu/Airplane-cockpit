import subprocess,numpy as np,sys
f=sys.argv[1];SR=22050
x=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",f,"-ac","1","-ar",str(SR),"-f","f32le","-"],capture_output=True).stdout,np.float32)
H=220;W=2048;n=(len(x)-W)//H;win=np.hanning(W).astype(np.float32);t=(np.arange(n)*H+W/2)/SR;F=SR/H
S=np.concatenate([np.abs(np.fft.rfft(np.stack([x[i*H:i*H+W]*win for i in range(a,min(n,a+2000))]),axis=1)).astype(np.float32) for a in range(0,n,2000)])
fr=np.fft.rfftfreq(W,1/SR)
L=np.log1p(20*S);flux=np.r_[0,np.maximum(0,np.diff(L,axis=0)).sum(1)];lw=np.log1p(5*S[:,fr<120].sum(1));lowf=np.r_[0,np.maximum(0,np.diff(lw))]
rms=lambda a,b:20*np.log10(np.sqrt(np.mean(x[int(a*SR):int(b*SR)]**2))+1e-9)
print("half seconds:");print(" ".join(f"{a/2:g}:{rms(a/2,a/2+.5):.0f}" for a in range(0,int(len(x)/SR*2)-1)))
fl=flux-np.convolve(flux,np.ones(100)/100,"same")
print("tempo per 12 s (bpm, first beat, strength):")
for a in range(0,int(len(x)/SR)-12,12):
    i0=int(a*F);s=fl[i0:i0+int(12*F)];k=t[i0:i0+len(s)];best=[]
    for bpm in np.arange(60,200,.1):
        z=np.sum(s*np.exp(-2j*np.pi*k*bpm/60));best.append((abs(z),bpm,(np.angle(z)/(2*np.pi)*-1%1)*60/bpm))
    best.sort(reverse=True);q=[best[0]]
    for b in best:
        if all(abs(b[1]-c[1])>3 for c in q):q.append(b)
        if len(q)==3:break
    print(a,[(round(b[1],1),round(b[2],3),int(b[0])) for b in q])
def peaks(v,w,p):
    th=np.percentile(v,p);return [(round(float(t[i]),2),round(float(v[i]/v.max()),2)) for i in range(5,n-5) if v[i]>th and v[i]==v[max(0,i-w):i+w+1].max()]
print("bass strokes",peaks(lowf,40,98.6));print("onsets",peaks(flux,50,98.8))
