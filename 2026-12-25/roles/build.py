import re,json,html
D=""
F={"1":"1-pilots.md","2":"2-cabin.md","3":"3-ramp.md","4":"4-airline.md","5":"5-airport-atc.md"}
rows={}
def cells(l): return [c.strip() for c in l.strip().strip("|").split("|")]
for n,f in F.items():
    head=None; L=open(D+f).read().split("\n")
    for i,l in enumerate(L):
        if not l.startswith("|"): head=None; continue
        if i+1<len(L) and re.match(r"^\|[\s:|-]+\|?$",L[i+1]) : head=cells(l); continue
        if re.match(r"^\|[\s:|-]+\|?$",l) or not head: continue
        c=cells(l); k=c[0].replace("*","").strip()
        if not re.match(r"^(#|編號)",head[0]): continue
        key=n+"-"+k
        if key in rows: continue
        rows[key]=[[h,v] for h,v in zip(head[1:],c[1:]) if v and v not in "—-"]
t=open(D+"0-all-roles.md").read()
used=set();miss=set()
def md(s): 
    s=html.escape(s,quote=False); s=re.sub(r"\*\*(.+?)\*\*",r"<b>\1</b>",s); return re.sub(r"`(.+?)`",r"\1",s)
def split(k):
    m=re.match(r"^(.*?)(\d+)$",k); return (m[1],int(m[2]),len(m[2])) if m else None
def norm(n,k,last):
    for c in (k,(last or "")+k):
        if n+"-"+c in rows: return n+"-"+c
def refs(m):
    body=m[1] or m[2]; out=[];n=None;last=None;keys=[]
    for tok in re.split(r"([、，,；;]\s*)",body):
        tk=tok.strip()
        mm=re.match(r"^(?:見\s*)?([1-5])-(.+)$",tk)
        if mm: n,tk=mm[1],mm[2]
        if not n or not tk or re.match(r"^[、，,；;]",tk): continue
        tk=tk.replace(" ","")
        r=re.split(r"[–~至到]",tk)
        found=[]
        a=norm(n,r[0],last)
        if a:
            found=[a]; p=split(a.split("-",1)[1]); last=p[0] if p else last
            if len(r)==2 and p:
                b=norm(n,r[1],p[0]); q=split(b.split("-",1)[1]) if b else None
                if q and q[0]==p[0]: found=[x for x in (n+"-"+p[0]+str(i).zfill(p[2] if str(p[1]).zfill(p[2])!=str(p[1]) else 1) for i in range(p[1],q[1]+1)) if x in rows]
        if found: keys+=found
        else: miss.add(m[0])
    if not keys: return m[0]
    used.update(keys)
    return f'\x01{" ".join(keys)}\x02'
def cell(s):
    s=md(s); s=re.sub(r"（((?:見\s*)?[1-5]-[A-Z0-9][^（）]*)）|\(((?:見\s*)?[1-5]-[A-Z0-9][^()]*)\)",refs,s)
    s=re.sub(r"([^；。、：，<>\x01\x02「」]*(?:「[^「」<>\x01\x02]*」[^；。、：，<>\x01\x02「」]*)*|<b>[^<\x01]*</b>)\x01([^\x02]*)\x02",lambda m:f'<a data-k="{m[2]}">{m[1].strip() or "細節"}</a>',s)
    return s
src={}
for n,f in F.items():
    L=open(D+f).read(); i=[m.start() for m in re.finditer(r"(?m)^##+ .*來源\s*$",L)][-1]
    for m in re.finditer(r"(?m)^(?:- )?(S\d+|\d+)[.、 ]\s*(.+)$",L[i:]): src[n+"-"+m[1]]=m[2]
print("sources",{n:sum(k[0]==n for k in src) for n in F})
def sources(key,row):
    n=key[0]; v=next((v for h,v in row if "來源" in h),""); s=re.sub(r"【[^】]*】",";",v)
    if n=="5": ks=re.findall(r"S\d+",s)
    elif n=="1": ks=[m for m in re.findall(r"(?:^|[；;])\s*(\d+)(?=[：:；;、\s]|$)",s)]
    else: ks=[x for g in re.findall(r"\[(\d+(?:[,、 ]+\d+)*)",s) for x in re.findall(r"\d+",g)]
    return [k for k in dict.fromkeys(ks) if n+"-"+k in src]
out=[];nav=[]
part=t[t.index("# (b) 整趟時間線"):t.index("# (c) ")]
for ch in re.split(r"\n### ",part)[1:]:
    title,_,body=ch.partition("\n"); i=len(nav); 
    short=re.sub(r"^第\s*(\d+)\s*章\s*",r"\1. ",title); nav.append(short)
    h=f'<section id="c{i}"><h2>{md(short)}</h2>'
    L=body.split("\n"); head=None
    for j,l in enumerate(L):
        if l.startswith("|"):
            if re.match(r"^\|[\s:|-]+\|?$",l): continue
            if j+1<len(L) and re.match(r"^\|[\s:|-]+\|?$",L[j+1]): head=cells(l); continue
            c=cells(l); h+=f'<article><h3>{cell(c[0])}</h3>'
            for a,b in zip(head[1:],c[1:]):
                if b and b!="—": h+=f'<div data-r="{html.escape(a)}"><i>{md(a)}</i><p>{cell(b)}</p></div>'
            h+="</article>"
        elif l.strip() and not l.startswith("---"): h+=f"<p>{cell(l.lstrip('- '))}</p>"
    out.append(h+"</section>")
extra=[k for k in rows if k not in used]
print(len(rows),"rows",len(used),"used",len(extra),"unused",extra[:20],"| unresolved",len(miss),sorted(miss)[:15])
def simple(txt):
    h="";L=txt.split("\n");head=None
    for j,l in enumerate(L):
        if l.startswith("|"):
            if re.match(r"^\|[\s:|-]+\|?$",l): continue
            if j+1<len(L) and re.match(r"^\|[\s:|-]+\|?$",L[j+1]): head=cells(l); continue
            c=cells(l); 
            if len(c)>1 and not any(c[1:]): h+=f"<h3>{md(c[0])}</h3>"; continue
            h+="<article>"+"".join(f"<div><i>{md(a)}</i><p>{cell(b)}</p></div>" for a,b in zip(head,c) if b and b!="—" and a!="#")+"</article>"
        elif re.match(r"^#+ ",l): h+=f"<h2>{md(re.sub(r'^#+ (?:\\([a-e]\\) *|[a-e]?[0-9]+ +)?','',l))}</h2>"
        elif l.strip() and not l.startswith("---"): h+=f"<p>{cell(l)}</p>"
    return h
a=simple(t[t.index("# (a)"):t.index("# (b)")]); c=simple(t[t.index("# (c)"):t.index("# (d)")]); d=open(D+"page/website.html").read(); e=simple(t[t.index("# (e)"):])
data={k:[rows[k],sources(k,rows[k])] for k in used}
print('rows with a source link',sum(bool(v[1]) for v in data.values()),'marked 推論 only',sum(not v[1] and any('推論' in x[1] for x in v[0]) for v in data.values()))
a,c,e=[re.sub(r'(<h2>)\([a-e]\) *',r'\1',x) for x in (a,c,e)]
P=open(D+"page/shell.html").read()
P=P.replace("%%A%%",a).replace("%%B%%","".join(out)).replace("%%C%%",c).replace("%%D%%",d).replace("%%E%%",e).replace("%%NAV%%","".join(f'<option value="c{i}">{md(n)}</option>' for i,n in enumerate(nav))).replace("%%SRC%%",json.dumps(src,ensure_ascii=False).replace("</","<\\/")).replace("%%DATA%%",json.dumps(data,ensure_ascii=False,separators=(",",":")).replace("</","<\\/"))
open(D+"page/all-roles.html","w").write(P); print(len(P.encode()))
