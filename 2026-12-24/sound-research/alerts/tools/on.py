import sys,importlib.util,numpy as np
a=sys.argv[1:];sys.argv=[sys.argv[0]]
s=importlib.util.spec_from_file_location("m",__file__.replace("on.py","m.py"));m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
for p in a:
    x,r=m.load(p);n=int(.004*r);e=np.array([np.sqrt((x[i:i+n]**2).mean()) for i in range(0,len(x)-n,n//2)]);d=20*np.log10(e+1e-6);h=n/2/r;on=[]
    for i in range(3,len(d)):
        if d[i]-d[i-3]>6 and d[i]>-30 and (not on or i*h-on[-1]>.05):on.append(i*h)
    print(p.split('/')[-1],'onsets',[round(o,3) for o in on][:16])
