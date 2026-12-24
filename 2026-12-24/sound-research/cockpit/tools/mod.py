import sys,numpy as np,importlib.util
s=importlib.util.spec_from_file_location("me",sys.argv[1]);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
for f in sys.argv[2:]:
    x=m.load(f);h=m.SR//50;W=np.hanning(1024);n=(len(x)-1024)//h
    if n<700:continue
    fr=np.fft.rfftfreq(1024,1/m.SR);sel=(fr>150)&(fr<1500)
    e=np.array([(np.abs(np.fft.rfft(x[i*h:i*h+1024]*W))[sel]**2).sum() for i in range(n)]);e=10*np.log10(e+1e-12)
    out=[]
    for i in range(0,n-600,150):
        y=e[i:i+600]-np.convolve(e[i:i+600],np.ones(150)/150,'same');y=y[75:-75];S=np.abs(np.fft.rfft(y*np.hanning(len(y)),4096))**2;q=np.fft.rfftfreq(4096,.02)
        k=(q>.5)&(q<4);j=np.argmax(np.where(k,S,0));out.append((S[j]/S[(q>.3)&(q<25)].mean(),q[j],i*.02,y.std()))
    out.sort(reverse=True);print(f.split('/')[-1]," ".join("t%.0f %.2fHz x%.0f sd%.1f;"%(t,q,r,sd) for r,q,t,sd in out[:4]))
