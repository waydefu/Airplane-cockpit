import sys;sys.path.insert(0,__import__("os").environ["A320_WORK"]+'/ext/shape/code')
B=__import__("os").environ["A320_WORK"]+'/tarcmp/new/vendor/flightgear-a320/Models/Fuselage/res/'
def load(fn):
    L=open(fn,errors='replace').read().split('\n');i=0;out={}
    name='';loc=[0,0,0]
    while i<len(L):
        t=L[i].split()
        if not t:i+=1;continue
        if t[0]=='OBJECT':loc=[0,0,0];name=''
        elif t[0]=='name':name=L[i][5:].strip('"')
        elif t[0]=='loc':loc=[float(x) for x in t[1:4]]
        elif t[0]=='numvert':
            n=int(t[1]);v=[[float(x)+loc[k] for k,x in enumerate(L[i+1+j].split()[:3])] for j in range(n)];i+=n;fs=[]
            out[name]=(v,fs)
        elif t[0]=='refs':
            n=int(t[1]);out[name][1].append(([int(L[i+1+j].split()[0]) for j in range(n)],mat));i+=n
        elif t[0]=='mat':mat=int(t[1])
        i+=1
    return out
o=load(B+sys.argv[1])
for nm in sys.argv[2:]:
    v,f=o[nm];key=lambda p:tuple(round(x*2000) for x in p)
    ids={};m=[ids.setdefault(key(p),len(ids)) for p in v];par=list(range(len(ids)))
    def find(a):
        while par[a]!=a:par[a]=par[par[a]];a=par[a]
        return a
    for r,_ in f:
        for a in r[1:]:par[find(m[a])]=find(m[r[0]])
    c={}
    for r,mt in f:
        q=c.setdefault(find(m[r[0]]),[0,set(),set()]);q[0]+=1;q[1].update(r);q[2].add(mt)
    print('##',nm,len(c))
    for q in sorted(c.values(),key=lambda q:min(v[i][0] for i in q[1])):
        P=[v[i] for i in q[1]];a=[min(p[k] for p in P) for k in range(3)];b=[max(p[k] for p in P) for k in range(3)]
        # x from nose = x+18.80
        print(f"f{q[0]:5d} m{sorted(q[2])} nose+{a[0]+18.80:6.2f}..{b[0]+18.80:6.2f} y{a[1]:6.2f}..{b[1]:6.2f} z{a[2]:7.2f}..{b[2]:7.2f}")
