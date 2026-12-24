import sys,subprocess,numpy as np,re
def dec(f,sr=32000,ss=None,t=None):
  c=["ffmpeg","-v","error"]+(["-ss",str(ss)] if ss else [])+["-i",f]+(["-t",str(t)] if t else [])+["-f","f32le","-ac","1","-ar",str(sr),"-"]
  return np.frombuffer(subprocess.run(c,capture_output=True).stdout,np.float32)
db=lambda x:10*np.log10(max(x,1e-14))
def psd(x,n):
  w=np.hanning(n);h=n//2;k=max(1,(len(x)-n)//h+1)
  if len(x)<n: x=np.pad(x,(0,n-len(x)))
  return sum(np.abs(np.fft.rfft(x[i*h:i*h+n]*w))**2 for i in range(k))/k/(w**2).sum()/n*2
B=[(20,150),(150,300),(300,1000),(1000,3000),(3000,8000),(8000,15000)]
def bands(x,sr=32000):
  n=8192;p=psd(x,n);f=np.fft.rfftfreq(n,1/sr);return [db(p[(f>=a)&(f<b)].sum()) for a,b in B],f,p
def tones(x,sr=32000,k=7):
  n=16384;p=psd(x,n);f=np.fft.rfftfreq(n,1/sr);L=10*np.log10(p+1e-14);out=[]
  from numpy.lib.stride_tricks import sliding_window_view as v
  m=np.median(v(np.pad(L,40,'edge'),81),axis=1);d=L-m
  for i in np.argsort(-d):
    if f[i]<30 or f[i]>12000: continue
    if any(abs(f[i]-a)<12 for a,_ in out): continue
    out.append((f[i],d[i])); 
    if len(out)>=k or d[i]<7: break
  return ' '.join(f'{a:.0f}({b:.0f})' for a,b in out if b>=7)
if __name__=='__main__':
  for a in sys.argv[1:]:
    f,_,r=a.partition('@');ss=t=None
    if r: ss,t=map(float,r.split('+'))
    x=dec(f,ss=ss,t=t)
    if len(x)<800: print(a,'none');continue
    e=subprocess.run(["ffmpeg","-v","info","-nostats"]+(["-ss",str(ss),"-t",str(t)] if r else [])+["-i",f,"-af","ebur128=peak=true","-f","null","-"],capture_output=True,text=True).stderr.split('Summary')[-1]
    I=re.search(r'I:\s+(\S+)',e);P=re.search(r'Peak:\s+(\S+)',e)
    s=[np.sqrt((x[i:i+8000]**2).mean()) for i in range(0,max(1,len(x)-8000),8000)];s=20*np.log10(np.array(s)+1e-9)
    clip=int((np.abs(x)>.985).sum())
    bb=bands(x)[0]
    print(f"{a.split('/')[-1]} {len(x)/32000:.1f}s I={I and I.group(1)} pk={P and P.group(1)} clip={clip} rms p10/50/90={np.percentile(s,10):.0f}/{np.percentile(s,50):.0f}/{np.percentile(s,90):.0f} bands={[round(b) for b in bb]} tones={tones(x)}")
