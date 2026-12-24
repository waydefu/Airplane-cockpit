import sys,numpy as np,importlib.util
s=importlib.util.spec_from_file_location("me",sys.argv[1]);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
f,t0,d,st=sys.argv[2],*map(float,sys.argv[3:6]);x=m.load(f,t0,d);n=int(st*m.SR)
for i in range(0,len(x)-n+1,n):
    y=x[i:i+n];k=min(8192,2**int(np.log2(n)));fr,P=m.spec(y,k);db=lambda v:10*np.log10(v+1e-15)
    print("%.1f A%.0f pk%.0f | %s"%(t0+i/m.SR,db((P*10**(m.aw(fr)/10)).sum()),20*np.log10(abs(y).max()+1e-9)," ".join("%.0f"%db(P[(fr>=a)&(fr<b)].sum()) for a,b in((20,60),(60,150),(150,400),(400,1000),(1000,3000),(3000,8000)))))
