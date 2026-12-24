from lib import *
import glob
def feats(x,rate,ms=50):
    n=int(rate*ms/1000);m=len(x)//n;w=np.hanning(n);S=np.abs(np.fft.rfft(x[:m*n].reshape(m,n)*w,axis=1))**2;f=np.fft.rfftfreq(n,1/rate)
    e=np.geomspace(100,8000,20);F=np.array([db(S[:,(f>=a)&(f<b)].sum(1)+1e-9) for a,b in zip(e,e[1:]) if ((f>=a)&(f<b)).any()]).T
    return F
def rep(x,rate):
    F=feats(x,rate);sd=F.std(0).mean();G=(F-F.mean(0));L=len(G);out=[]
    for lag in range(8,L//2): out.append(((G*np.roll(G,lag,0)).sum()/(G*G).sum(),lag*.05))
    return sd,max(out)
print("repetition: feature sd (dB), best autocorrelation below half the loop, lag s; matching half-second waveforms")
rows=json.load(open("raw/beds.json"))
src=dict(engineInside=5,engineOutside=5.9,apu=2.721,aircond=3.401,avionics=3.918,pump=1.814,flaps=3.5)
for r in rows:
    if r["loopEnd"]-r["loopStart"]<1: continue
    x=load(("bed-" if r["kind"]=="bed" else "rec-")+r["name"],r["ch"])[0];rate=r["rate"];y=x[int(r["loopStart"]*rate):int(r["loopEnd"]*rate)]
    sd,(c,lag)=rep(y,rate)
    # half-second chunks that come again, same or backwards
    n=rate//2;N=1<<int(np.ceil(np.log2(len(y)*1.6)));Y=np.fft.rfft(y,N);cs=np.concatenate([[0],np.cumsum(y**2)]);cnt=[];gaps=[]
    for s in range(0,len(y)-n,n):
        q=y[s:s+n];hit=[]
        for v in (q,q[::-1]):
            z=np.fft.irfft(Y*np.conj(np.fft.rfft(v,N)),N)[:len(y)-n];nc=z/np.sqrt((v**2).sum()*(cs[n:n+len(z)]-cs[:len(z)])+1e-12)
            for p in np.flatnonzero(nc>.8):
                if abs(p-s)>n*.5 and all(abs(p-h)>n*.5 for h in hit): hit.append(int(p))
        cnt.append(len(hit));gaps+= [min(abs(h-s) for h in hit)/rate] if hit else []
    print(f'{r["name"]:14s} loop {len(y)/rate:5.1f} source {src.get(r["name"],0):4.1f}  sd {sd:4.1f}  autocorr {c:.2f} at {lag:.2f}s  half-seconds heard again within a loop {100*np.mean(np.array(cnt)>0):.0f}%, on average {np.mean(cnt):.1f} more times, median shortest gap {np.median(gaps) if gaps else 0:.1f}s')
print("\nscenes (4-12 s)")
S={}
for p in ("s1","s2","s3"):
    for r in json.load(open(f"raw/{p}.json")):
        x=load("scene-"+r["name"],2)[:,4*48000:];m=measure(list(x),48000);S[r["name"]]=m
        lr=[db((c**2).mean()) for c in x]
        print(f'{r["name"]:24s} rms {m["rms"]:6.1f} L/R {lr[0]:6.1f}/{lr[1]:6.1f} pk {m["peak"]:6.1f} LUFS {m["lufs"]:6.1f} >300 {m["a300"]:6.1f} >400 {m["a400"]:6.1f} bands '+" ".join(f'{v:6.1f}' for v in m["bands"])+f'  phone loss {m["rms"]-m["a400"]:.1f}')
json.dump(S,open("scenes-measured.json","w"),default=float)
c=load("clicks",2);k=json.load(open("raw/clicks.json"))[0]["kinds"]
print("\nclicks")
for i,n in enumerate(k):
    a=int((1+1.5*i)*48000)-200;x=c[:,a:a+int(1.45*48000)];pk=np.abs(x).max();e=env(x.mean(0),48000,5);on=np.flatnonzero(e>20*np.log10(pk+1e-9)-30);dur=(on[-1]-on[0]+1)*5 if len(on) else 0
    win=int(.05*48000);best=max(db((x[:,j:j+win]**2).mean()) for j in range(0,x.shape[1]-win,480))
    m=measure(list(x),48000);tot=db(sum(10**(b/10) for b in m["bands"]))
    print(f'{n:12s} pk {20*np.log10(pk+1e-9):6.1f} loudest 50ms {best:6.1f} length(-30dB) {dur} ms  share of energy per band dB '+" ".join(f'{v-tot:6.1f}' for v in m["bands"]))
