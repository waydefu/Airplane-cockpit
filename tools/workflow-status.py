import json,sys,os,time
for w in sys.argv[2:]:
    p=sys.argv[1]+'/'+w;r={}
    for l in open(p+'/journal.jsonl'):
        d=json.loads(l)
        if d['type']=='started': r[d['key']]=[d.get('label'),'RUN',d.get('agentId')]
        elif d['type']=='result' and d.get('key') in r: r[d['key']][1]='ok'
    def age(i):
        f=f'{p}/agent-{i}.jsonl'; return round((time.time()-os.path.getmtime(f))/60) if i and os.path.exists(f) else '?'
    print(w[-3:],'done',sum(b=='ok' for a,b,i in r.values()),'running',[(a,str(age(i))+'min') for a,b,i in r.values() if b=='RUN'])
