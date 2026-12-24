import subprocess,json,sys,time
def api(**k):
    a=['curl','-sS','-G','https://commons.wikimedia.org/w/api.php','-A','research-client/1.0 (generic)']
    for x,y in k.items():a+=['--data-urlencode',f'{x}={y}']
    for t in range(4):
        r=subprocess.run(a,capture_output=True,text=True).stdout
        try:return json.loads(r)
        except Exception:time.sleep(4+4*t)
    print('ERR',r[:200]);return {}
for q in sys.argv[1:]:
    print('==',q)
    if q.startswith('Category:'):
        d=api(action='query',list='categorymembers',cmtitle=q,cmlimit=150,format='json').get('query',{}).get('categorymembers',[])
    else:d=api(action='query',list='search',srnamespace=6,srlimit=15,format='json',srsearch=q).get('query',{}).get('search',[])
    for r in d:print('  ',r['title'])
    time.sleep(2)
