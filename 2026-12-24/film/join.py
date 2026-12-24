import numpy as np,subprocess,wave
SR=48000
def music(f,at,d,rate=SR):
    r=subprocess.run(["ffmpeg","-loglevel","error","-ss",str(at),"-t",str(d),"-i",f"web/{f}.mp3","-ac","2","-af",f"aresample={SR}"+("" if rate==SR else f",asetrate={rate},aresample={SR}"),"-f","f32le","-"],capture_output=True,check=True).stdout
    return np.frombuffer(r,"<f4").reshape(-1,2).copy()
def onset(x,h=240):
    m=x.mean(1);S=np.array([np.abs(np.fft.rfft(m[i:i+2048]*np.hanning(2048))) for i in range(0,len(m)-2048,h)]);d=np.maximum(0,np.diff(np.log(1e-2+S),axis=0));return d[:,:14].mean(1)+d.mean(1)
def phase(f,a,b,bar,div):
    o=onset(music(f,a,b-a));dt=240/SR;st=bar/div;r=[]
    for p in np.arange(0,bar,.01):
        t=np.arange(p,b-a-.1,bar);r.append((np.mean([o[int(q/dt):int(q/dt)+4].max() for q in t]),round((a+p)%bar,2)))
    return sorted(r,reverse=True)[:4]
if __name__=="__main__":
    print("vanguard bars, late",phase("vanguard",180,216,1.8,4));print("vanguard bars, middle",phase("vanguard",110,150,1.8,4));print("vanguard bars, start",phase("vanguard",20,56,1.8,4))
    x=music("vanguard",0,30).mean(1);print("start level/s",[int(20*np.log10(np.sqrt((x[i*SR:(i+1)*SR]**2).mean())+1e-6)) for i in range(30)])
    x=music("vanguard",190,45).mean(1);print("late level/s from 190",[int(20*np.log10(np.sqrt((x[i*SR:(i+1)*SR]**2).mean())+1e-6)) for i in range(44)])
