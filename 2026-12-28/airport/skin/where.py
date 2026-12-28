import sys,numpy as np
from PIL import Image
L=lambda f:np.asarray(Image.open(f).convert('L'),dtype=np.float32)
s='wn';D={}
for t in ['fb','fx']+sys.argv[1:]:
    a=np.stack([L(f'{t}-{s}{i}.png') for i in range(5)]);D[t]=np.abs(a[1:-1]*2-a[:-2]-a[2:]).mean(0)
for t in sys.argv[1:]:
    d=D[t]-D['fx'];print(t,'total',d.mean());b=d[:544,:1280].reshape(8,68,16,80).mean((1,3));print(np.round(b,2))
    Image.fromarray(np.clip(128+d*20,0,255).astype('uint8')).save(f'where-{t}.png')
    h=np.clip(np.round(D[t]*4)/4,0,12);g=np.clip(np.round(D['fx']*4)/4,0,12)
    print('hist',[(k,round(float((h==k).mean()-(g==k).mean()),3)) for k in (0,.75,1,1.25,1.5,2,2.75,3,4,6,12)])
