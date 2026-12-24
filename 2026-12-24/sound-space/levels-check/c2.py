import math
L=math.log10;s=lambda l:10*L(sum(10**(x/10) for x in l))
A=[-39.4,-26.2,-16.1,-8.6,-3.2,0,1.2,1.0,-1.1];atm=[0,.1,.4,1,1.9,3.7,9.7,32.8,117]
for n,v in dict(ceo=[124,124,128,125,123,123,122,121,117],neo=[118,118,121,123,123,121,118,120,117]).items():
  for r in (5,10,20,50,100,300,1000):
    a=[x+w-20*L(r)-8-t*r/1000 for x,w,t in zip(v,A,atm)]; b=[x-20*L(r)-8-t*r/1000 for x,t in zip(v,atm)]
    print(n,r,'if linear: dBA',round(s(a),1),'4k rel',round(a[7]-s(a),1),'8k',round(a[8]-s(a),1),'| if A:',round(s(b),1),'4k rel',round(b[7]-s(b),1))
