import numpy as np
t=np.fromfile("tris.f32","f4").reshape(-1,12);p=t[:,:9].reshape(-1,3,3)
n=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0]);A=np.linalg.norm(n,axis=1)/2;n/=np.maximum(A[:,None]*2,1e-12);c=p.mean(1)
def rep(name,m,ny):
    print(name);k={}
    for i in np.where(m&(A>1e-9))[0]:
        key=tuple(np.round(n[i],2))+(round(float((n[i]*c[i]).sum())*500)/500,);q=k.setdefault(key,[0,[9]*3,[-9]*3]);q[0]+=A[i];q[1]=np.minimum(q[1],p[i].min(0));q[2]=np.maximum(q[2],p[i].max(0))
    for key,q in sorted(k.items(),key=lambda e:-e[1][0])[:14]:print(key,"%.0f cm2"%(q[0]*1e4),np.round(q[1],2),np.round(q[2],2))
rep("頭頂",(n[:,1]<-.7)&(c[:,1]>.75)&(abs(c[:,2])<.5),0)
rep("中央台",(n[:,1]>.7)&(abs(c[:,2])<.3)&(c[:,1]<.2)&(c[:,1]>-.4)&(c[:,0]>-.5),0)
rep("主面板",(n[:,0]>.7)&(c[:,0]<-.4)&(abs(c[:,2])<.75)&(c[:,1]<.45)&(c[:,1]>-.2),0)
