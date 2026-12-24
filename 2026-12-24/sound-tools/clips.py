import subprocess,sys,os
from lev import *
OUT=__import__("os").environ["A320_WORK"]+"/snd-listen/";os.makedirs(OUT,exist_ok=True)
C=[("01-引擎啟動-座艙內","startIn",[(13,17),(19,29),(39,44.5)]),("02-引擎啟動-機外引擎旁","startOut",[(13,17),(19,29),(39,44.5)]),
("03-APU啟動-座艙內","apuIn",[(1,6.5),(21,30),(62,67)]),("04-黃色電動泵與PTU-座艙內","ptu",[(1,20)]),("05-塔台講話-機外引擎運轉中","speechOut",[(1.5,18)]),
("06-換視角-座艙內到機外再回來","views",[(1,18.9)]),("07-襟翼放下再收起-座艙內","flaps",[(1,18.9)])]
def cut(x,parts,f=.25):
    n=int(f*FS);out=None
    for a,b in parts:
        y=x[int(a*FS):int(b*FS)].copy();y[:n//5]*=np.linspace(0,1,n//5)[:,None] if out is None else 1
        if out is None:out=y
        else:
            w=np.sin(np.linspace(0,np.pi/2,n))[:,None];mid=out[-n:]*w[::-1]+y[:n]*w;out=np.concatenate([out[:-n],mid,y[n:]])
    out[-n:]*=np.linspace(1,0,n)[:,None];return out
def m(x):
    k=kw(x);p=signal.sosfilt(ph,k,axis=0);u,at=biggest(k,after=.3);return "%.1f LUFS，手機 %.1f，峰值 %.1f dBFS，半秒內最多 +%.1f dB（%.1f 秒）"%(L(k),L(p),20*np.log10(np.abs(x).max()),u,at)
for name,sc,parts in C:
    if len(sys.argv)>1 and sc not in sys.argv[1:]:continue
    a,b=(cut(load(w+"-"+sc),parts) for w in ("base","snd"));x=np.concatenate([a,np.zeros((FS,2)),b]).astype(np.float32)
    subprocess.run(["ffmpeg","-nostdin","-v","error","-y","-f","f32le","-ar","48000","-ac","2","-i","-","-c:a","libmp3lame","-b:a","192k",OUT+name+".mp3"],input=x.tobytes(),check=True)
    r=subprocess.run(["ffmpeg","-nostdin","-v","error","-i",OUT+name+".mp3","-f","f32le","-"],capture_output=True).stdout;d=np.frombuffer(r,np.float32)
    print(name,"%.1f s, mp3 peak %.1f"%(len(x)/FS,20*np.log10(np.abs(d).max())));print("  before",m(a));print("  after ",m(b))
