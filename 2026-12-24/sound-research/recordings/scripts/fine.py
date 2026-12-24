# exact frequency and drift of the steady tones near given values, per 20 s
import sys,numpy as np
sys.path.insert(0,__import__("os").environ["A320_WORK"]+'/sfx/recordings/scripts')
import meas
for spec in sys.argv[1:]:
  f,c=spec.split('@');c=float(c);x=meas.dec(f,sr=16000);n=16000*20;o=[]
  for i in range(0,len(x)-n+1,n):
    s=x[i:i+n]*np.hanning(n);p=np.abs(np.fft.rfft(s,4*n))**2;fr=np.fft.rfftfreq(4*n,1/16000);m=(fr>c-14)&(fr<c+14);k=np.argmax(p[m]);md=np.median(p[(fr>c-40)&(fr<c+40)]);o.append(f"{fr[m][k]:.2f}({10*np.log10(p[m][k]/md):.0f})")
  print(f.split('/')[-1],c,' '.join(o))
