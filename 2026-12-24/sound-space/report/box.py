# distances from the eyes to the cockpit's own 3D model: rays against the triangles of cockpit.glb
import json,struct,numpy as np
f=open(__import__("os").environ["A320_WORK"]+"/step7/public/assets/a320/cockpit.glb","rb");f.read(12)
n,_=struct.unpack("<I4s",f.read(8));j=json.loads(f.read(n));n,_=struct.unpack("<I4s",f.read(8));bin_=f.read(n)
print(j.get("extensionsUsed"),[ (k,v) for k,v in j["scenes"][0].items()][:1] and "")
T={5120:"i1",5121:"u1",5122:"<i2",5123:"<u2",5125:"<u4",5126:"<f4"};W={"SCALAR":1,"VEC2":2,"VEC3":3,"VEC4":4}
def acc(i):
    a=j["accessors"][i];b=j["bufferViews"][a["bufferView"]];o=b.get("byteOffset",0)+a.get("byteOffset",0);w=W[a["type"]];t=np.dtype(T[a["componentType"]]);st=b.get("byteStride",0)or t.itemsize*w
    raw=np.frombuffer(bin_,dtype="u1",count=st*(a["count"]-1)+t.itemsize*w,offset=o)
    if st==t.itemsize*w:return raw.view(t).reshape(-1,w)
    return np.stack([raw[k*st:k*st+t.itemsize*w].view(t) for k in range(a["count"])])
def mat(n):
    if "matrix" in n:return np.array(n["matrix"]).reshape(4,4).T
    m=np.eye(4);x,y,z,w=n.get("rotation",[0,0,0,1]);R=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
    m[:3,:3]=R*np.array(n.get("scale",[1,1,1]));m[:3,3]=n.get("translation",[0,0,0]);return m
tri=[];name=[]
def walk(i,M):
    nd=j["nodes"][i];M=M@mat(nd)
    if "mesh" in nd:
        for p in j["meshes"][nd["mesh"]]["primitives"]:
            v=acc(p["attributes"]["POSITION"]).astype(float);v=v@M[:3,:3].T+M[:3,3];ix=acc(p["indices"]).ravel() if "indices" in p else np.arange(len(v))
            t=v[ix.reshape(-1,3)];tri.append(t);name.extend([nd.get("name","?")]*len(t))
            if nd.get("name") in ("CockpitDoor","WindowGlassCpt","WindowGlassFo","WindowCpt"):print(nd["name"],v.min(0).round(2),v.max(0).round(2))
    for c in nd.get("children",[]):walk(c,M)
for r in j["scenes"][j.get("scene",0)]["nodes"]:walk(r,np.eye(4))
tri=np.concatenate(tri);print(len(tri),tri.min((0,1)).round(2),tri.max((0,1)).round(2))
A=tri[:,0];E1=tri[:,1]-A;E2=tri[:,2]-A
def ray(o,d):
    o=np.array(o,float);d=np.array(d,float);d/=np.linalg.norm(d);P=np.cross(d,E2);det=(E1*P).sum(1);ok=abs(det)>1e-12;inv=np.where(ok,1/np.where(ok,det,1),0)
    t=o-A;u=(t*P).sum(1)*inv;q=np.cross(t,E1);v=(q@d)*inv;s=(E2*q).sum(1)*inv;h=np.where(ok&(u>=0)&(v>=0)&(u+v<=1)&(s>1e-3))[0];h=h[np.argsort(s[h])]
    out=[]
    for i in h:
        if not out or name[i]!=out[-1][1]:out.append((round(s[i],2),name[i]))
    return out[:3]+out[-1:] if len(out)>3 else out
for vn,e in dict(captain=[.24,.62,.52],overview=[.91,.64,.06]).items():
    for dn,d in dict(forward=[-1,0,0],back=[1,0,0],up=[0,1,0],down=[0,-1,0],left=[0,0,1],right=[0,0,-1]).items():print(vn,dn,ray(e,d))
