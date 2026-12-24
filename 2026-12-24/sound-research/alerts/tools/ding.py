import sys,importlib.util,numpy as np
from scipy.signal import stft
s=importlib.util.spec_from_file_location("m",__file__.replace("ding.py","m.py"));m=importlib.util.module_from_spec(s);sys.argv,a=[sys.argv[0]],sys.argv[1:];s.loader.exec_module(m)
for p in a:
    x,r=m.load(p,16000);f,t,Z=stft(x,r,nperseg=3200,noverlap=2400);D=20*np.log10(abs(Z)+1e-9);b=(f>350)&(f<1300);D=D[b];F=f[b]
    med=np.array([np.median(D[max(0,i-20):i+20],axis=0) for i in range(len(F))]);E=D-med;k=E.argmax(0);v=E.max(0);print("==",p,round(len(x)/r,1));last=None;n=0
    i=0
    while i<len(t):
        if v[i]>22:
            j=i
            while j+1<len(t) and v[j+1]>14 and abs(F[k[j+1]]-F[k[i]])<11:j+=1
            if t[j]-t[i]>=.25:
                seg=x[int(max(0,t[i])*r):int((t[i]+.35)*r)];X=abs(np.fft.rfft(seg*np.hanning(len(seg)),1<<17));ff=np.fft.rfftfreq(1<<17,1/r);bb=(ff>F[k[i]]-12)&(ff<F[k[i]]+12);print("  %.2fs %.1f Hz %.0f dB over floor, %.2f s"%(t[i],ff[bb][X[bb].argmax()],v[i:j+1].max(),t[j]-t[i]));n+=1
            i=j+1
        else:i+=1
        if n>25:break
