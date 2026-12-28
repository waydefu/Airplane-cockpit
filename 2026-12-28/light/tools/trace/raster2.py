import numpy as np
t=np.fromfile("tris.f32","f4").reshape(-1,12);p=t[:,:9].reshape(-1,3,3).astype(float)
n=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0]);A=np.linalg.norm(n,axis=1)/2;n/=np.maximum(A[:,None]*2,1e-12);cen=p.mean(1);own=(n*cen).sum(1);S=.002
p=p[:,:,[1,0,2]];n=n[:,[1,0,2]];cen=cen[:,[1,0,2]]
def raster(name,x0,x1,z0,z1,m,lo,hi):
    W,H=round((x1-x0)/S),round((z1-z0)/S);out=np.zeros((H,W,6),"f4");best=np.full((H,W),-9.)
    I=np.where((n@m>.95)&(cen@m>lo)&(cen@m<hi)&(p[:,:,0].max(1)>x0)&(p[:,:,0].min(1)<x1)&(p[:,:,2].max(1)>z0)&(p[:,:,2].min(1)<z1)&(A>1e-9))[0]
    # 同一塊板：方向差 2 度內、平面距離差 2 公釐內
    key=[tuple(np.round(n[i]*25).astype(int))+(int(round(own[i]/.003)),) for i in I];ar={}
    for i,k in zip(I,key):ar[k]=ar.get(k,0)+A[i]
    def near(k):return sum(ar.get((k[0]+a,k[1]+b,k[2]+c,k[3]+d),0) for a in(-1,0,1) for b in(-1,0,1) for c in(-1,0,1) for d in(-1,0,1))
    ok_={k:near(k)>.008 for k in ar}
    for i,k in zip(I,key):
        if not ok_[k]:continue
        a,b,c=[p[i,j,[0,2]] for j in range(3)];D=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
        if abs(D)<1e-10:continue
        l=np.floor((np.minimum(np.minimum(a,b),c)-[x0,z0])/S-.5).astype(int);g=np.ceil((np.maximum(np.maximum(a,b),c)-[x0,z0])/S+.5).astype(int)
        X=np.arange(max(0,l[0]),min(W,g[0]));Z=np.arange(max(0,l[1]),min(H,g[1]))
        if not len(X) or not len(Z):continue
        xx,zz=np.meshgrid(x0+(X+.5)*S,z0+(Z+.5)*S)
        u=((b[0]-xx)*(c[1]-zz)-(b[1]-zz)*(c[0]-xx))/D;v=((c[0]-xx)*(a[1]-zz)-(c[1]-zz)*(a[0]-xx))/D;w=1-u-v
        y=u*p[i,0,1]+v*p[i,1,1]+w*p[i,2,1];h=xx*m[0]+y*m[1];B=best[np.ix_(Z,X)];q=(u>=-1e-6)&(v>=-1e-6)&(w>=-1e-6)&(h>B);B[q]=h[q];best[np.ix_(Z,X)]=B
        O=out[np.ix_(Z,X)];O[q]=np.stack([xx,y,zz,*[np.full_like(xx,n[i,k]) for k in range(3)]],-1)[q];out[np.ix_(Z,X)]=O
    out=out[...,[1,0,2,4,3,5]].copy();out.tofile(name+".pts");print(name,W,H,round(float((best>-9).mean()),3))
raster("mp",-.04,.34,-.80,.80,np.array([.288,.958,0]),-.60,-.45)
raster("gs",.40,.53,-.85,.85,np.array([.3,.954,0]),-.24,-.19)
