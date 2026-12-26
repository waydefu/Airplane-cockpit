import json,numpy as np
m=json.load(open('matrix.json'));T=m['t'];G=m['goal'];N=['CoreOutside','DeepOutside','ShaftOutside','FanOutside','WashOutside','ThrustOutside','HumOutside','WhineOutside']
K=[k for k in T if 'inside' not in k];A=np.array([[10**(T[k].get(n,-200)/10) for n in N] for k in K]);B=np.array([sum(10**(v/10) for n,v in T[k].items() if n not in N) for k in K]);g=np.array([G[k] for k in K])
pl=[k.split()[1] for k in K[:6]];e=pl.index('outEngine')
def bad(d):
    v=10*np.log10(A@10**(d/10)+B);i,r=v[:6],v[6:];s=0
    s+=50*np.clip(abs(v-g)-1.4,0,None).sum()
    for w in (i,r):s+=50*np.clip(np.delete(w,e)-w[e]+.12,0,None).sum()
    s+=50*np.clip(6.0-(r-i),0,None).sum()+50*abs(r[e]+9.0)
    want=np.array([-1,-5,0,-.5,-1.5,1,.5,.5]);s+=(np.array([1,1,1,1,1,1,1,1])*(d-want)**2).sum()*.1
    return s,v
rng=np.random.default_rng(1);best=np.zeros(8);b,_=bad(best);step=2.
for k in range(120000):
    q=best+rng.normal(0,step,8)*(rng.random(8)<.4);s,_=bad(q)
    if s<b:best,b=q,s
    if k%15000==14999:step*=.6
s,v=bad(best);print('left over',round(b,2));print(dict(zip(N,best.round(2))));print(dict(zip(N,(10**(best/20)).round(3))));print([f'{k} {x:.1f}/{x-y:.1f}' for k,x,y in zip(K,v,g)])
