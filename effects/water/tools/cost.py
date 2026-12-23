# cost.py count.json: shaded pixels x instructions of Mesa's Adreno 740 compiler (../lighter/ir3.py), for ONE picture (the count holds two)
import json,sys,os
D=os.path.dirname(os.path.abspath(__file__))+'/';S={}
for f in (D+'../../../alive/world/lighter/ir3-all.txt',D+'../work/ir3-new.txt'):
    for l in open(f):
        p=l.split()
        if len(p)>11 and p[1].isdigit():S[p[0]]=(int(p[1]),int(p[11]) if p[11].isdigit() else 0)
M={'cockpit':'cockpit_0','cloud-over':'over','ground-apron':'apron','running-drops':'running','blade':'wipe','short veil':'veilshort','streak+splash':'streak','lamp/beam':'lamp'}
miss=set();T={}
for k,o in json.load(open(sys.argv[1])).items():
    way=k.split(' ')[0];new=way.startswith('new');g={}
    for r in o['rows']:
        n=r['prog'];m=M.get(n,n)
        if n=='glass':
            gh=new or '+glass' in way;ou=new or '+out' in way;m='glass_old' if not gh and not ou else 'glass_GHOST'+('OUT' if ou else '') if gh else 'glass_old'
        if m not in S:miss.add(n)
        i,v=S.get(m,(0,0));x=g.setdefault(n+(' ·'+r['size'] if n in('glass',) else ''),[0]*7);x[0]+=r['frag']/2;x[1]+=max(r['inv'],r['frag'])/2;x[2]+=r['reads']/2;x[3]+=r['prims']/2;x[4]+=r['verts']/2;x[5]=i;x[6]+=r['verts']*v/2
    a=dict(px=sum(x[0] for x in g.values()),instr=sum(x[1]*x[5] for x in g.values()),reads=sum(x[2] for x in g.values()),tri=sum(x[3] for x in g.values()),vi=sum(x[6] for x in g.values()),draws=len(o['rows'])/2,passes=sum(1 for p in o['passes'] if p['ops'])/2);T[k]=a
    print(f"{k:22} shaded {a['px']/1e6:5.2f} M  instr {a['instr']/1e9:5.2f} G  reads {a['reads']/1e6:5.1f} M  tri {a['tri']/1e3:5.0f} k  vertex {a['vi']/1e6:4.0f} M  draws {a['draws']:4.0f}  target switches {a['passes']:4.1f}")
    if '-v' in sys.argv:
        for n,x in sorted(g.items(),key=lambda q:-q[1][1]*q[1][5]):print(f"     {n:22}{x[0]/1e3:7.0f}k {x[5]:5} {x[1]*x[5]/1e6:6.0f}M reads {x[2]/1e6:5.2f}M tri {x[3]/1e3:5.0f}k vi {x[6]/1e6:5.1f}M")
        print('     ',' | '.join(p['fb']+': '+p['ops'] for p in o['passes'] if p['ops'])[:900])
if miss:print('no instruction count for',miss)
