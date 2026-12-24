exec(open(__import__("os").environ["A320_WORK"]+'/sfx/engine/bin/track.py').read().split("b=follow(")[0])
N2=16645/60;B=11.568*100
show("B crank->idle 1/rev",follow(104.5,109.5,80.5,3,.5)+follow(110,141,88,5,.5),2,N2)
show("BPF spool",follow(376,384,230,14,.25)+follow(384,396,560,45,.25),2,B)
# harmonic structure of growl: strongest peaks 100-900 Hz in 1 s windows
for t in(5,10,15,20,24,27,111,115,120,125,129,132):
    S=np.mean([spec(t+d) for d in(-.5,0,.5)],0);L=10*np.log10(S+1e-15);r=[]
    for i in np.where((fr>60)&(fr<900))[0]:
        if L[i]==L[max(0,i-60):i+61].max():
            e=L[i]-np.median(L[max(0,i-250):i+250])
            if e>13:r.append((e,fr[i]))
    print(t," ".join(f"{b:.0f}(+{a:.0f})" for a,b in sorted(sorted(r,reverse=True)[:7],key=lambda v:v[1])))
