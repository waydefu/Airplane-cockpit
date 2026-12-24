import numpy as np,subprocess,sys
db=lambda p:10*np.log10(np.maximum(p,1e-14));A=__import__("os").environ["A320_WORK"]+"/sfx/"
def psd(y,R):
    n=R;w=np.hanning(n);P=0;c=0
    for i in range(0,len(y)-n+1,n//2):P=P+np.abs(np.fft.rfft(y[i:i+n]*w))**2;c+=1
    return np.fft.rfftfreq(n,1/R),P/c/(w**2).sum()/n*2
def rep(name,y,R):
    f,P=psd(y,R);T=P[f>20].sum();o=[db(P[(f>=c/2**.5)&(f<c*2**.5)].sum()/T) for c in(63,125,250,500,1000,2000,4000,8000)]
    print("%-26s >400 rel %.1f | octaves rel to total "%(name,db(P[f>400].sum()/T))+" ".join("%.0f"%v for v in o))
def dec(p,a,d):
    r=subprocess.run(["ffmpeg","-v","quiet","-ss",str(a),"-t",str(d),"-i",A+p,"-ac","1","-ar","24000","-f","f32le","-"],capture_output=True).stdout
    return np.frombuffer(r,np.float32).astype(float)
bed=lambda n,ch=1:np.fromfile(A+"audit/raw/"+n+".f32",np.float32).reshape(-1,ch)[:,0].astype(float)
rep("GPU real idle",dec("check/dl/fs/615556.mp3",20,30),24000);rep("GPU real load",dec("check/dl/fs/615556.mp3",100,30),24000);rep("GPU ours",bed("bed-gpu"),24000)
rep("rain Taipei",dec("check/dl/fs/656506.mp3",30,60),24000);rep("rain ours",bed("bed-rain",2),24000)
rep("motorway park",dec("outside/dl/ia_aporee_21909_25459.mp3",60,60),24000);rep("apron ours",bed("bed-apron"),24000)
rep("cockpit 660303 4.9-9.5",dec("check/dl/fs/660303.mp3",4.9,4.6),24000);rep("avionics ours",bed("rec-avionics"),22050)
rep("LEAP idle 853381",dec("check/dl/fs/853381.mp3",0,8),24000);rep("LEAP idle 729477",dec("engine/audio/fs_ryding7.mp3",310,60),24000);rep("engineInside ours",bed("rec-engineInside"),22050)
x=np.fromfile(A+"audit/raw/scene-both-idle.f32",np.float32).reshape(-1,2)[4*48000:].mean(1);rep("site both idle inside",x,48000)
