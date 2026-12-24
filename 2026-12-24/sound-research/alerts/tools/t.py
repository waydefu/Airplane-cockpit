import sys,numpy as np;sys.argv,a=[sys.argv[0]],sys.argv[1:]
import importlib.util
s=importlib.util.spec_from_file_location("m",__file__.replace("t.py","m.py"));m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
p,hop,win=a[0],float(a[1]),float(a[2]);t0=float(a[3]) if len(a)>3 else 0;t1=float(a[4]) if len(a)>4 else 9
x,r=m.load(p);print(p)
t=t0
while t<min(t1,len(x)/r-win/2):
    y=x[int(t*r):int((t+win)*r)];print("%.3f %6.1f"%(t,20*np.log10(np.sqrt((y*y).mean())+1e-9))," ".join("%.0f(%.0f)"%(f,d) for f,d in m.peaks(y,r,4,rng=20)));t+=hop
