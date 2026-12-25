# bands at steady N1. usage: steady.sh old|new
REC=${REC:?path of record-layers-2.mjs} OUT=${OUT:?absolute folder for the recordings}
p=8123; [ $1 = old ] && p=8124
for w in inside outEngine; do for n in 20.1 35 50 65 76; do node "$REC" http://127.0.0.1:$p/ $OUT/sd-$1-$w-$n.f32 $w "" $n >/dev/null; done & done; wait
cd "$OUT"; python3 - $1 <<'P'
import numpy as np,sys
B=[(20,60),(60,120),(120,250),(250,500),(500,1000),(1000,2000),(2000,5000)]
for w in('inside','outEngine'):
    ref=None
    for n in('20.1','35','50','65','76'):
        x=np.fromfile('sd-%s-%s-%s.f32'%(sys.argv[1],w,n),dtype='<f4').reshape(-1,2)[5*48000:14*48000]
        P=(np.abs(np.fft.rfft(x*np.hanning(len(x))[:,None],axis=0))**2).sum(1);f=np.fft.rfftfreq(len(x),1/48000)
        v=np.array([10*np.log10(P[(f>=a)&(f<b)].sum()) for a,b in B]);ref=v if ref is None else ref
        print(sys.argv[1],w.ljust(9),n.ljust(5),*['%+5.1f'%d for d in v-ref])
P
