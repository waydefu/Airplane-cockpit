import sys;sys.argv=["x",".9",".75","1.25","2","9.1","idle2"]
from table2 import P
from plan import *
import subprocess
def voice(f):
    x=np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",f,"-ac","1","-ar","48000","-f","f32le","-"],capture_output=True).stdout,dtype="<f4")
    fr=x[:len(x)//4800*4800].reshape(-1,4800);act=(fr**2).mean(1);x=fr[act>act.max()*10**-3].ravel();f_,p=signal.welch(x,fs=48000,nperseg=16384,detrend=False);return np.interp(F,f_,p)
P0=__import__("os").environ["A320_WORK"]+"/step7/public/audio/atc/"
v=np.mean([voice(P0+n) for n in ["startup-approved-2.mp3","clearance-2.mp3","ground-info-1.mp3","tower-birds.mp3"]],0)*.72**2
b=(F>1000)&(F<4000);sp=lufs(v,v)
print("1-4k speech over ducked bed, idle; and total level before/while speaking")
for e in G["ears"]:
    if "port" in e:continue
    a=measure(G["states"]["idle2"][e]);q=a if e=="inside" else run("idle2",e,P);o=[]
    for m,d in((a,6.02),(q,9.1)):
        o.append(f"{db((2*v)[b].sum()/(m['L']+m['R'])[b].sum())+d:+.1f} dB, {m['lufs']:.1f}->{10*math.log10(10**(sp/10)+10**((m['lufs']-d)/10)):.1f}")
    print(e,o)
# take-off bed of -19 LUFS with speech -18.6: duck needed
print("cross fade back from the tail: linear now, and equal power")
for f in(.5,.7071):
    for t in(.1,.2,.25,.3,.4):
        k=t/.5;w=math.exp(-t/.1667);out=-16.6;h=10**(-14/20)/1.6
        go=(1-k) if f==.5 else math.cos(k*math.pi/2);inn=k if f==.5 else math.sin(k*math.pi/2)
        way=h+(1-h)*w
        print("lin" if f==.5 else "eqp",t,round(10*math.log10(10**(out/10)*(go*way)**2+10**(-24.7/10)*inn**2),1),end="; ")
    print()
