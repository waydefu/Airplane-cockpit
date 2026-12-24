import sys,subprocess,numpy as np,re
SR=44100
def load(p):
    r=subprocess.run(['ffmpeg','-v','error','-i',p,'-f','f32le','-ac','2','-ar',str(SR),'-'],capture_output=True).stdout
    return np.frombuffer(r,np.float32).reshape(-1,2)
def A(f):
    f=np.maximum(f,1e-6);f2=f*f
    return 20*np.log10(12194**2*f2*f2/((f2+20.6**2)*np.sqrt((f2+107.7**2)*(f2+737.9**2))*(f2+12194**2)))+2
def spec(x,n=8192):
    k=len(x)//(n//1)
    w=np.hanning(n);P=0
    if k<1: x=np.pad(x,(0,n-len(x)));k=1
    out=[]
    for i in range(k):
        s=np.fft.rfft(x[i*n:(i+1)*n]*w);out.append((np.abs(s)**2)/(n*np.sum(w*w))*2)
    return np.array(out),np.fft.rfftfreq(n,1/SR)
db=lambda p:10*np.log10(np.maximum(p,1e-15))
OCT=[31.5,63,125,250,500,1000,2000,4000,8000,16000]
def bands(P,f): return [db(P[(f>=c/2**.5)&(f<c*2**.5)].sum()) for c in OCT]
def lufs(p):
    e=subprocess.run(['ffmpeg','-v','info','-nostats','-i',p,'-af','ebur128=framelog=quiet:peak=true','-f','null','-'],capture_output=True,text=True).stderr
    g=re.findall(r'I:\s+(-?[\d.]+) LUFS',e);r=re.findall(r'LRA:\s+(-?[\d.]+) LU',e);k=re.findall(r'Peak:\s+(-?[\d.]+) dBFS',e)
    s=re.search(r'(\d+ Hz), (\w+).*?(\d+ kb/s)',e)
    return g[-1:],r[-1:],k[-1:],s.groups() if s else None
if __name__=='__main__':
  for p in sys.argv[1:]:
    x=load(p);m=x.mean(1);P,f=spec(x[:,0]*.7071);P2,_=spec(x[:,1]*.7071);P=P+P2
    dur=len(m)/SR; hop=8192/SR
    LA=db((P*10**(A(f)/10)).sum(1)); n=max(1,round(1/hop)); L=np.array([db(np.mean(10**(LA[i:i+n]/10))) for i in range(0,len(LA),n)])
    print('==',p.split('/')[-1],f'{dur:.0f}s','I/LRA/TP',*lufs(p),'LA10/50/90 %.1f %.1f %.1f max %.1f'%(*np.percentile(L,[90,50,10]),L.max()))
    base=P[LA<=np.percentile(LA,20)].mean(0); 
    k=int(np.argmax(L)); top=P[k*n:(k+3)*n].mean(0)
    print('   oct',*OCT); print('   all  ',*['%.0f'%b for b in bands(P.mean(0),f)]); print('   quiet',*['%.0f'%b for b in bands(base,f)]); print('   loud ',*['%.0f'%b for b in bands(top,f)],'at %.0fs'%(k*n*hop))
    st=max(1,len(L)//60); print('   env',' '.join('%.0f'%L[i:i+st].max() for i in range(0,len(L),st)), 'step %.1fs'%(st*n*hop))
    clip=np.mean(np.abs(x)>.985); print('   clip %.5f LRcorr %.2f'%(clip,np.corrcoef(x[:,0],x[:,1])[0,1]))
