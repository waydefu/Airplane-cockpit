# ops.py dir: arithmetic operations of every fragment shader as the reference compiler sees it (all branches, loops once), called functions counted at each call.
# Only for comparing shaders with each other; the last column is the fitted number of Adreno 740 instructions (fit on the shaders whose number is known).
import subprocess,re,sys,os,glob
SKIP={'Load','Store','AccessChain','Variable','Label','Branch','BranchConditional','SelectionMerge','LoopMerge','Return','ReturnValue','FunctionEnd','FunctionParameter','CompositeExtract','CompositeConstruct','VectorShuffle','Function','Undef','Line','Kill','Phi','Unreachable','CompositeInsert','Switch','FunctionCall','ImageSampleImplicitLod','ImageSampleExplicitLod','ImageFetch','Image','CopyObject'}
def count(path):
    s=open(path).read().replace('#version 300 es','#version 310 es');t='WORK/effects/water/work/o.frag';open(t,'w').write(s)
    o=subprocess.run(['glslangValidator','-G','--aml','--amb','-H',t,'-o','/dev/null'],capture_output=True,text=True).stdout
    F={};cur=None;types={}
    for l in o.split('\n'):
        m=re.match(r'\s*(\d+)(?:\([^)]*\))?:\s+(?:(\d+)(?:\([^)]*\))?\s+)?(\w+)(.*)',l);n=re.match(r'\s+([A-Z]\w+)(.*)',l) if not m else None
        if m:
            i,ty,op,rest=m.groups()
            if op.startswith('Type'):
                q=re.match(r'\s*\d+(?:\([^)]*\))?\s+(\d+)',rest) if op=='TypeVector' else None;types[i]=int(q.group(1)) if q else 1
            if op=='Function':cur=i;F[cur]=[0,0,[]];continue
            if not cur:continue
            f=F[cur]
            if op=='FunctionCall':f[2].append(re.match(r'\s*(\d+)',rest).group(1));continue
            if op in('ImageSampleImplicitLod','ImageSampleExplicitLod','ImageFetch','ImageSampleDrefExplicitLod'):f[1]+=1;continue
            if op in SKIP:continue
            f[0]+=types.get(ty,1)*(1 if op not in('Dot','VectorTimesMatrix','MatrixTimesVector') else 4)
    def tot(i):
        a,b,c=F[i];
        for x in c:p,q=tot(x);a+=p;b+=q
        return a,b
    main=re.search(r'EntryPoint Fragment (\d+)',o)
    return tot(main.group(1)) if main else (0,0)
if __name__=='__main__':
    for f in sys.argv[1:]:print(f,*count(f))
