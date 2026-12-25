import json,glob
def load(d):
    r={}
    for f in sorted(glob.glob(d+'/*.json')): r.update(json.load(open(f)))
    return r
b,a=load('before'),load('a2')
k=next(iter(a)); print({x:(v if x!='targets' else '..') for x,v in a[k].items()}); print({x:(v if x!='targets' else '..') for x,v in b['cold/side'].items()})
def f(r,n,key): return '/'.join(str(r[n+'/'+s][key]) if n+'/'+s in r else '-' for s in('side','up','small'))
names=[];[names.append(x.split('/')[0]) for x in list(a) if x.split('/')[0] not in names]
keys=[x for x in a[k] if not isinstance(a[k][x],(list,dict))]
for n in names: print(n,*[key+' '+f(b,n,key)+' -> '+f(a,n,key) for key in keys],sep=' | ')
