from PIL import Image
import numpy as np
B=__import__("os").environ["A320_WORK"]+'/tarcmp/new/vendor/flightgear-a320/Models/Fuselage/res/'
L=open(B+'A320-216.ac',errors='replace').read().split('\n')
i=next(k for k,l in enumerate(L) if l=='name "Fuselage"')
while not L[i].startswith('numvert'):i+=1
n=int(L[i].split()[1]);V=[list(map(float,l.split()[:3])) for l in L[i+1:i+1+n]];i+=n+1
P=[]
while not L[i].startswith('kids'):
    if L[i].startswith('refs'):
        k=int(L[i].split()[1]);P.append([(V[int(a)],float(u),float(v)) for a,u,v in (l.split()[:3] for l in L[i+1:i+1+k])]);i+=k
    i+=1
im=np.asarray(Image.open(B+'Fuse-Main.png').convert('RGB')).astype(int);S=4096
def loc(u,v,side):
    for p in P:
        for q in range(1,len(p)-1):
            a,b,c=p[0],p[q],p[q+1];d=(b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1])
            if abs(d)<1e-12:continue
            s=((u-a[1])*(c[2]-a[2])-(v-a[2])*(c[1]-a[1]))/d;t=((v-a[2])*(b[1]-a[1])-(u-a[1])*(b[2]-a[2]))/d
            if s>=0 and t>=0 and s+t<=1:
                x=[a[0][k]*(1-s-t)+b[0][k]*s+c[0][k]*t for k in range(3)]
                if x[2]*side>0:return x
import sys
vflip=lambda y:1-(y+.5)/S
for row,side in((397,1),(1373,-1)):
    r=im[row];dark=(r[:,0]<180)&(abs(r[:,0]-r[:,2])<16);out=[];st=-1
    for x in range(614,3072):
        if dark[x] and st<0:st=x
        if not dark[x] and st>=0:
            if x-st>16:
                q=loc(((st+x)/2)/S,vflip(row),side)
                if q:out.append(round(q[0]+18.80,2))
            st=-1
    print(side,len(out),out,np.round(np.diff(out),2))
# exit outline: vertical extent at left exit columns
for y in range(330,480,1):pass
def P2(x,y,s=1):
    q=loc(x/S,vflip(y),s);return q and [round(q[0]+18.8,2),round(q[1],2),round(q[2],2)]
ox=int(.33*S);oy=int(397-.04*S)
for x,y in((196,170),(250,170),(222,117),(222,226),(288,170),(342,170)):print(x,y,P2(ox+x,oy+y))
print('radome edge',[ (x,(P2(x,540) or 0)) for x in (60,100,120,126,128,130,140)])
