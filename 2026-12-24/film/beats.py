import sys,numpy as np
x=np.fromfile(sys.argv[1]+".raw","<i2")/32768.;a,b=float(sys.argv[2]),float(sys.argv[3]);h=80;w=512
f=np.array([np.abs(np.fft.rfft(x[i:i+w]*np.hanning(w))) for i in range(int(a*8000),int(b*8000)-w,h)])
fl=np.maximum(0,np.diff(np.log(1e-3+f),axis=0));lo=fl[:,:10].mean(1);al=fl.mean(1);o=lo+al
p=[i for i in range(8,len(o)-8) if o[i]==o[i-8:i+9].max() and o[i]>o.mean()+1.6*o.std()]
print(sys.argv[1]," ".join("%.2f(%.1f)"%(a+(i+1)*h/8000,o[i]/o.std()) for i in p))
r=[20*np.log10(np.sqrt((x[int(t*8000):int(t*8000)+2000]**2).mean())+1e-6) for t in np.arange(a,b,.25)];print("rms/0.25s"," ".join("%.0f"%v for v in r))
ac=np.correlate(o-o.mean(),o-o.mean(),"full")[len(o)-1:];q=sorted(((ac[k]/ac[0],k*.01) for k in range(30,220) if ac[k]==ac[max(0,k-5):k+6].max()),reverse=True)[:6];print("periods",q)
