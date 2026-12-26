# demo.py FONT : reference, old, new one after the other -> demo.mp4
import sys,subprocess,numpy as np
from PIL import Image,ImageDraw,ImageFont
from scipy.signal import stft
from scipy.io import wavfile
exec(open('bin/cmp2.py').read().split('def spec')[0]);SR=48000
T=sys.argv[2]
P=[('參考','PW1100G 加速（你給的）','r2.wav',2,14),('舊的','機外：慢車→起飛，引擎旁','out/old-outside.wav',7,20),('新的','機外：慢車→起飛，引擎旁',f'out/{T}-outside.wav',7,20),
('參考','LEAP-1A 起飛（你給的，X-Plane）','r4.wav',1,12),('舊的','座艙裡：慢車→起飛','out/old-cockpit.wav',8,20),('新的','座艙裡：慢車→起飛',f'out/{T}-cockpit.wav',8,20),
('舊的','啟動','out/old-start.wav',2,26),('新的','啟動',f'out/{T}-start.wav',2,26)]
F=lambda n:ImageFont.truetype(sys.argv[1],n);pts=np.array([[5,6,20],[60,20,90],[190,50,70],[250,160,40],[255,250,210]],float)
snd=[];cards=[]
for k,(w,n,f,a,b) in enumerate(P):
    x=load(f)[int(a*SR):int(b*SR)];g=.16/np.sqrt((x**2).mean());g=min(g,.9/abs(x).max()) if f[0]=='r' else 1. ;x=x*g
    e=np.minimum(1,np.minimum(np.arange(len(x)),np.arange(len(x))[::-1])/(.12*SR));x=x*e[:,None];snd+=[x,np.zeros((int(.6*SR),2))]
    m=x.mean(1);fr,t,Z=stft(m,SR,nperseg=4096,noverlap=3072);S=20*np.log10(abs(Z)+1e-9);y=np.geomspace(5000,50,300);r=np.array([S[max(1,int(v/fr[1]))] for v in y]);r-=np.percentile(r,99.5);v=np.clip((r+50)/50,0,1)*4;i=np.minimum(v.astype(int),3);c=pts[i]+(pts[i+1]-pts[i])*(v-i)[...,None]
    im=Image.new('RGB',(960,540),(12,14,18));im.paste(Image.fromarray(c.astype('uint8')).resize((880,300)),(40,190));d=ImageDraw.Draw(im);col={'參考':(120,190,255),'舊的':(255,150,120),'新的':(130,235,150)}[w]
    d.text((40,30),w,font=F(64),fill=col);d.text((40,118),n,font=F(34),fill=(235,235,235));d.text((40,500),'越上面音越高，越亮越大聲',font=F(20),fill=(150,150,150));im.save(f'card{k}.png');cards.append((k,(len(x)+.6*SR)/SR))
wavfile.write('demo.wav',SR,np.clip(np.concatenate(snd)*32767,-32768,32767).astype('int16'))
open('cards.txt','w').write(''.join(f"file card{k}.png\nduration {s}\n" for k,s in cards)+f"file card{len(cards)-1}.png\n")
subprocess.run('ffmpeg -loglevel error -y -f concat -i cards.txt -i demo.wav -vf fps=10,format=yuv420p -c:v libx264 -crf 24 -c:a aac -b:a 192k -shortest -movflags +faststart demo.mp4',shell=True,check=True)
