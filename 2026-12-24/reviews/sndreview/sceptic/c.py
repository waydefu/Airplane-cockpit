import sys,wave,numpy as np
w=wave.open(sys.argv[1]);r=w.getframerate();d=np.frombuffer(w.readframes(w.getnframes()),dtype=np.int16 if w.getsampwidth()==2 else np.uint8).astype(float).reshape(-1,w.getnchannels())[:,0]
print(r,len(d)/r,w.getsampwidth())
for i in range(0,len(d)-int(.1*r),int(.15*r)):
    s=d[i:i+int(.2*r)];s=(s-s.mean())*np.hanning(len(s));F=abs(np.fft.rfft(s,1<<17));fr=np.fft.rfftfreq(1<<17,1/r);p=lambda f:20*np.log10(F[abs(fr-f)<8].max()+1e-9)
    print(round(i/r,2),round(fr[F.argmax()],1),"494:%.0f 587:%.0f"%(p(494),p(587)))
