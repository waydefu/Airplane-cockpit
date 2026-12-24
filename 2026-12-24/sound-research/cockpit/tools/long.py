import sys,numpy as np,importlib.util
s=importlib.util.spec_from_file_location("me",sys.argv[1]);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
for f in sys.argv[2:]:
    x=m.load(f);fr,P=m.spec(x,65536);L=10*np.log10(P+1e-15);out=[]
    for i in range(80,int(7000/fr[1])):
        if L[i]==L[i-8:i+9].max():
            e=L[i]-np.median(L[max(0,i-100):i+101])
            if e>7:out.append("%.1f+%.0f"%(fr[i],e))
    print(f,len(out)," ".join(out[:60]))
