import re
t=open('docs/noise.txt').read().split('\n')
des=eng=None;rows=[]
for l in t:
    m=re.search(r'Aircraft Type Designation1?\s+(A320-\S+)',l)
    if m: des=m.group(1)
    m=re.search(r'Engine Type Designation1?\s+(\S+)',l)
    if m: eng=m.group(1)
    m=re.match(r'\s*([A-Z]\d{3,5})\s+(.*)',l)
    if m: rows.append((des,eng,l.split()))
import collections
g=collections.defaultdict(list)
for d,e,r in rows: g[(d,e)].append(r)
for k in g:
    if k[0] in('A320-251N','A320-214'):
        print(k,len(g[k])); 
        for r in g[k][:4]: print('   ',r)
def f(d,e,m):
    s=set()
    for r in g[(d,e)]:
        if r[1].startswith(m): s.add(tuple(r[2:12]))
    return sorted(s)
for m in('79','70'):
    print(m,f('A320-251N','LEAP-1A26',m)[:30])
print('ceo',[ (k,f('A320-214',k,'77')[:20]) for d,k in g if d=='A320-214' and '5B4' in k])
