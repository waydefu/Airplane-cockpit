import sys;sys.argv=['x','A320-216.ac'];exec(open(__import__("os").environ["A320_WORK"]+'/ext/shape/code/comp.py').read().split("for nm in")[0])
e=load(B+'CFMLEAP1A.ac')
import math
v,f=e['IntakeLEAPL'];cy=-2.330+.0948;cz=5.631
# front x per angle
b={}
for p in v:
    a=round(math.degrees(math.atan2(p[1]-(-2.33),p[2]-5.631))/30)*30
    b.setdefault(a%360,[]).append(p)
for a in sorted(b):
    ps=b[a];q=min(ps,key=lambda p:p[0]);w=max(ps,key=lambda p:p[0]);rr=[math.hypot(p[1]+2.33,p[2]-5.631) for p in ps]
    print(a,'front x %.3f'%q[0],'rear x %.3f'%w[0],'rmin %.3f rmax %.3f'%(min(rr),max(rr)))
print({k:(len(x[0]),len(x[1])) for k,x in e.items()})
