from an import *
import wave
# speech over engines at each view
def voice(f):
    x=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",f,"-ac","1","-ar","48000","-f","f32le","-"],capture_output=True).stdout,dtype="<f4")
    fr=x[:len(x)//4800*4800].reshape(-1,4800);act=(fr**2).mean(1);x=fr[act>act.max()*10**-3].ravel()
    f_,p=signal.welch(x,fs=48000,nperseg=16384,detrend=False);return np.interp(F,f_,p)
P=__import__("os").environ["A320_WORK"]+"/step7/public/audio/atc/"
v=np.mean([voice(P+n) for n in ["startup-approved-2.mp3","clearance-2.mp3","ground-info-1.mp3","tower-birds.mp3"]],0)*(.9*.8)**2
sb=(F>=300)&(F<3400)
print("speech active LUFS",lufs(v,v))
for s in ["cold","idle2","idle2_L1","start1_lit","packs"]:
  for e in G["ears"]:
    m=measure(G["states"][s][e]);bg=(m["L"]+m["R"])
    print(s,e,"speech-bg ducked: K",round(lufs(v,v)-(m["lufs"]-6.02),1)," 300-3400 Hz",round(db((2*v)[sb].sum()/bg[sb].sum())+6.02,1)," 1-4k",round(db((2*v)[(F>1000)&(F<4000)].sum()/bg[(F>1000)&(F<4000)].sum())+6.02,1))
# orbit
print("ORBIT idle2");
for k,cs in G["extra"].items():
    if "land" in k:
        m=measure(cs);print(k,f"{m['lufs']:.1f} R-L {m['bal']:+.1f}")
# single engine balance outside
print("ENGINE1 only, balance")
for e in G["ears"]:
    for grp in ("engine1","engine2"):
        m=measure([c for c in G["states"]["idle2"][e] if c["name"].startswith(grp)]);print(e,grp,f"{m['lufs']:.1f} R-L {m['bal']:+.1f}")
