import sys
def parse(fn):
    L=open(fn,errors='replace').read().split('\n');i=0;out=[]
    def obj(off):
        nonlocal i
        i+=1;name='';loc=list(off);nv=[];ns=0;tex=''
        while i<len(L):
            t=L[i].split()
            if not t:i+=1;continue
            if t[0]=='name':name=L[i][5:].strip('"');i+=1
            elif t[0]=='texture':tex=L[i][8:].strip('"');i+=1
            elif t[0]=='loc':loc=[off[k]+float(t[k+1]) for k in range(3)];i+=1
            elif t[0]=='data':i+=2
            elif t[0]=='numvert':
                n=int(t[1]);nv=[[float(x)+loc[k] for k,x in enumerate(L[i+1+j].split()[:3])] for j in range(n)];i+=n+1
            elif t[0]=='numsurf':
                ns=int(t[1]);i+=1
            elif t[0]=='SURF':i+=1
            elif t[0]=='kids':
                k=int(t[1]);i+=1
                if nv:out.append((name,tex,len(nv),ns,[min(v[a] for v in nv) for a in range(3)],[max(v[a] for v in nv) for a in range(3)],nv))
                for _ in range(k):
                    while not L[i].startswith('OBJECT'):i+=1
                    obj(loc)
                return
            else:i+=1
    while not L[i].startswith('OBJECT'):i+=1
    obj([0,0,0]);return out
if __name__=='__main__':
    for fn in sys.argv[1:]:
        print('##',fn)
        for n,t,v,s,a,b,_ in parse(fn):print(f"{n:32s}{t:22s}v{v:6d} f{s:6d} ",' '.join(f'{x:7.2f}' for x in a),'|',' '.join(f'{x:7.2f}' for x in b))
