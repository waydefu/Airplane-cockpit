import sys,importlib.util,numpy as np
from scipy.signal import stft
a=sys.argv[1:];sys.argv=[sys.argv[0]]
s=importlib.util.spec_from_file_location("m",__file__.replace("note.py","m.py"));m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
for p in a:
    x,r=m.load(p,8000);f,t,Z=stft(x,r,nperseg=2400,noverlap=2000);P=20*np.log10(abs(Z)+1e-9);print("==",p,round(len(x)/r))
    for g in(392,494,588):
        c=P[(abs(f-g)<4)].max(0);n=np.median(P[(abs(f-g)>12)&(abs(f-g)<60)],axis=0);e=c-n;i=0
        while i<len(t):
            if e[i]>17:
                j=i
                while j+1<len(t) and e[j+1]>9:j+=1
                if .3<t[j]-t[i]<3:print("  %d Hz at %.2f s for %.2f s, +%.0f dB, onset jump %.0f dB"%(g,t[i],t[j]-t[i],e[i:j+1].max(),c[min(len(t)-1,i+3)]-c[max(0,i-8)]))
                i=j+1
            else:i+=1
