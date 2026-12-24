import sys;sys.argv=['x','A320-216.ac'];exec(open(__import__("os").environ["A320_WORK"]+'/ext/shape/code/comp.py').read().split("for nm in")[0])
import math
for nm,cz in(('MLGWheelsL',None),('NLGWheels',None)):
    v,f=o[nm];cx=(min(p[0] for p in v)+max(p[0] for p in v))/2;cy=(min(p[1] for p in v)+max(p[1] for p in v))/2
    s={}
    for p in v:
        r=math.hypot(p[0]-cx,p[1]-cy)
        if r>max(.30,0.0) and p[2]>(3.87 if nm[0]=='M' else 0):s.setdefault(round(p[2],3),set()).add(round(r,3))
    print(nm,[(z,sorted(s[z])) for z in sorted(s)])
