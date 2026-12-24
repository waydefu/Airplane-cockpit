import subprocess,sys,numpy as np,field
from recipes import SKY
from maps import *
n=sys.argv[1]
for seed in map(int,sys.argv[2:]):
    p=dict(SKY[n],seed=seed);t,b=field.build(p);o=f'../out/try-{n}';t.tofile(o+'.t');b.tofile(o+'.b')
    subprocess.check_call(['../bake',f'field={o}',f'out={o}-{seed}.f32']+[f'{k}={p[k]}' for k in p if k in ('L','end','aper','z0','H','gamma','base','sigma','erode','soft')]+['sun=38','w=1024','h=256'],stderr=subprocess.DEVNULL)
    d=load(f'{o}-{seed}.f32',1024,256);q=1-d[...,0];e,a=dirs(256,1024);deg=np.degrees(e[:,0]);W=np.cos(e)*np.gradient(e[:,0])[:,None]
    sh=lambda m:float((q*W)[m].sum()/(W[m].sum()*1024));al=[sh((deg>lo)&(deg<hi)) for lo,hi in((2,8),(8,20),(20,40),(40,90))]
    # largest patch of 20 degrees round, above 28 degrees
    disc_=to_disc(q,256);E,A=disc(256);v=np.stack([np.cos(E)*np.cos(A),np.cos(E)*np.sin(A),np.sin(E)],-1).reshape(-1,3);f=disc_.ravel();k=np.arange(0,len(f),7);c=[f[k][(v[k]@x)>np.cos(R*10)].mean() for x in v[(E.ravel()>28*R)&(np.arange(len(f))%151==0)]]
    print(n,seed,'share 2-8,8-20,20-40,40-90:',*['%.2f'%x for x in al],'fullest 20 deg %.2f'%max(c),flush=True)
