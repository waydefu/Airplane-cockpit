import sys,numpy as np,importlib.util
s=importlib.util.spec_from_file_location("me",sys.argv[1]);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
for f in sys.argv[2:]:
    x=m.load(f);n=16384;h=8000;W=np.hanning(n);out=[]
    fr=np.fft.rfftfreq(n,1/m.SR);df=fr[1]
    for i in range(0,len(x)-n,h):
        L=20*np.log10(np.abs(np.fft.rfft(x[i:i+n]*W))+1e-9)
        def pk(c):
            j=int(c/df);seg=L[j-2:j+3].max();return seg-np.median(L[j-40:j+41])
        b=max((min(pk(2*c),15)+min(pk(4*c),15)+min(pk(c),15)+min(pk(3*c),15),c) for c in np.arange(520,610,1.))
        out.append(b)
    r=[];
    for k,(v,c) in enumerate(out):
        if v>38:r.append((k*h/m.SR,c,v))
    # group
    g=[]
    for t,c,v in r:
        if g and t-g[-1][1]<=.8:g[-1][1]=t;g[-1][2].append(c);g[-1][3]=max(g[-1][3],v)
        else:g.append([t,t,[c],v])
    print(f.split('/')[-1],"; ".join("%.1f-%.1fs f0 %.0f..%.0f (%.0f)"%(a,b+.5,min(c),max(c),v) for a,b,c,v in g if len(c)>1))
