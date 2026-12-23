import csv,re,collections as C,statistics as st
rows=list(csv.DictReader(open("rcss.csv")))
R={"FEW":1,"SCT":2,"BKN":3,"OVC":4,"VV":5}
seas=lambda m:{12:"DJF",1:"DJF",2:"DJF",3:"MAM",4:"MAM",5:"MAM",6:"JJA",7:"JJA",8:"JJA"}.get(m,"SON")
seen=set();obs=[]
for r in rows:
    if r["valid"][-2:]!="00" or r["valid"] in seen: continue   # one report an hour
    seen.add(r["valid"]);t=r["metar"].split(" TEMPO")[0].split(" BECMG")[0].split(" NOSIG")[0].split(" RMK")[0]
    L=[(a,int(h)*100,k) for a,h,k in re.findall(r"\b(FEW|SCT|BKN|OVC|VV)(\d{3})(CB|TCU)?",t)]
    none=bool(re.search(r"\b(CAVOK|NSC|SKC|CLR|NCD)\b",t))
    if not L and not none: continue
    obs.append((int(r["valid"][5:7]),int(r["valid"][11:13]),L,t))
print("hours",len(obs))
def amt(L): return max((R[a] for a,_,_ in L),default=0)
N=["none","FEW","SCT","BKN","OVC","VV"]
def share(o,name):
    c=C.Counter(amt(x[2]) for x in o);n=len(o);print(f"{name:12}"," ".join(f"{N[i]} {100*c[i]/n:4.1f}" for i in range(6)),"n",n)
share(obs,"all");share([o for o in obs if 6<=o[1]<=18],"06-18")
for s in("DJF","MAM","JJA","SON"): share([o for o in obs if seas(o[0])==s and 6<=o[1]<=18],s+" day")
for m in range(1,13): share([o for o in obs if o[0]==m and 6<=o[1]<=18],f"month {m}")
q=lambda v,p:sorted(v)[int(p*(len(v)-1))]
print("layers",{k:round(100*v/len(obs),1) for k,v in sorted(C.Counter(len(o[2]) for o in obs).items())})
for s in("all","DJF","MAM","JJA","SON"):
    o=[x for x in obs if s=="all" or seas(x[0])==s]
    for a in("FEW","SCT","BKN","OVC"):
        v=[h for x in o for b,h,_ in x[2] if b==a]; print(s,a,"ft 10/25/50/75/90:",[q(v,p) for p in(.1,.25,.5,.75,.9)],len(v))
    ce=[min(h for b,h,_ in x[2] if R[b]>=3) for x in o if amt(x[2])>=3];print(s,"ceiling",[q(ce,p) for p in(.1,.25,.5,.75,.9)])
print("commonest combos");c=C.Counter(" ".join(f"{a}{h//100:03d}{k}" for a,h,k in o[2]) for o in obs)
for s in("DJF","MAM","JJA","SON"):
    c=C.Counter(" ".join(f"{a}{h//100:03d}{k}" for a,h,k in o[2]) or "none" for o in obs if seas(o[0])==s and 6<=o[1]<=18);print(s,c.most_common(6))
for s in("DJF","MAM","JJA","SON"):
    o=[x for x in obs if seas(x[0])==s];print(s,"CB%",round(100*sum(any(k=="CB" for _,_,k in x[2]) for x in o)/len(o),2),"TCU%",round(100*sum(any(k=="TCU" for _,_,k in x[2]) for x in o)/len(o),2),"TS%",round(100*sum(bool(re.search(r"\s[+-]?(VC)?TS",x[3])) for x in o)/len(o),2),"rain%",round(100*sum(bool(re.search(r"\s[+-]?(SH|TS)?(RA|DZ)",x[3])) for x in o)/len(o),1))
ra=[x for x in obs if re.search(r"\s[+]?(SH|TS)?RA\b",x[3])];print("rain combos",C.Counter(" ".join(f"{a}{h//100:03d}{k}" for a,h,k in o[2]) for o in ra).most_common(8))
j=[o for o in obs if o[0] in(7,8)];print("Jul/Aug by hour: share BKN+ / CB",[(h,round(100*sum(amt(x[2])>=3 for x in j if x[1]==h)/sum(x[1]==h for x in j)),round(100*sum(any(k=="CB" for _,_,k in x[2]) for x in j if x[1]==h)/sum(x[1]==h for x in j))) for h in range(0,24,3)])
