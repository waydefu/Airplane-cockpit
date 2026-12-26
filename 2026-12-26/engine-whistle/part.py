# part.py WORD... : runs only the sections of browser-sound.mjs whose title has one of these words, each in its own process
import sys,re,subprocess,os
T='../tips/tests/';s=open(T+'browser-sound.mjs').read();i=s.index('  // ---- ');j=s.index('\n}',s.index('  // ---- the page itself'))
head,tail=s[:i],s[j:];P=re.split(r'(?=^  // ---- )',s[i:j],flags=re.M);ps=[]
for k,w in enumerate(sys.argv[1:]):
    sec=[p for p in P if w in p.split('\n')[0]];f=T+f'zz-part{os.getpid()}-{k}.mjs';open(f,'w').write(head+''.join(sec)+tail)
    ps.append((w,f,subprocess.Popen(['node',f],stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,env={**os.environ,'SMOKE_URL':'http://127.0.0.1:8173/','SMOKE_CHANNEL':''})))
for w,f,p in ps:
    o=p.communicate(timeout=170)[0];os.remove(f);print('##',w,'exit',p.returncode);print('\n'.join(l[:1900] for l in o.split('\n') if re.search(r'^take-off|^LUFS|^a voice|Assertion|^buzz|^open|^view|^engine 1|^first',l)))
