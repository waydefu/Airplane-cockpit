import numpy as np,sys
B=[(20,60),(60,120),(120,250),(250,500),(500,1000),(1000,2000),(2000,5000)]
print('file'.ljust(22),*['%d-%d'%b for b in B],sep='\t')
for f in sys.argv[1:]:
    x=np.fromfile(f,dtype='<f4').reshape(-1,2);sr=48000;ref=None
    for t0,t1 in((2,5),(9,11),(14,16),(19,21),(25,29)):
        s=x[int(t0*sr):int(t1*sr)];n=len(s);P=(np.abs(np.fft.rfft(s*np.hanning(n)[:,None],axis=0))**2).sum(1);fr=np.fft.rfftfreq(n,1/sr)
        v=np.array([10*np.log10(P[(fr>=a)&(fr<b)].sum()/n) for a,b in B]);ref=v if ref is None else ref
        print((f.split('/')[-1]+' %g'%t0).ljust(22),*['%+.1f'%d for d in v-ref],sep='\t')
