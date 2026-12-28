"""python3 film/queue.py WORKERS: takes the shots of plan/hd/jobs.txt one after another; what is whole already stays; a shot that fails is tried twice"""
import json,os,subprocess,sys,threading,time
R=json.load(open("plan/ranges.json"));R.update(orbitA=[0,378],orbitB=[297,516],orbitC=[417,720]);OUT="clipsHD/";SUB=dict(n_wheel=3,n_side=4,n_flyby=4)
def missing(n):
    a,b=R[n];h=set(os.listdir(OUT+n)) if os.path.isdir(OUT+n) else set();have=set(f[:4] for f in h if "_" not in f)
    last=max([int(x) for x in have],default=-1);top=min(b,len(os.listdir("clips15/"+n))-1 if os.path.isdir("clips15/"+n) and n!="orbitB" and n!="orbitC" else b)
    return sum(f"{k:04d}" not in have for k in range(a,top+1))
J=[l.rstrip("\n").split("|") for l in open("plan/hd/jobs.txt") if l.strip()];lock=threading.Lock();LOG=open("plan/hd/queue.log","a")
def say(*x):
    with lock:print(time.strftime("%H:%M:%S"),*x,file=LOG,flush=True)
def work():
    while True:
        with lock:
            if not J:return
            names,cmd=J.pop(0)
        names=names.split()
        for go in range(3):
            m=[n for n in names if missing(n)]
            if not m:say("OK",*names);break
            if go==2:say("FAILED",*m,[missing(n) for n in m]);break
            t=time.time();e=dict(os.environ,REEL_URL="http://127.0.0.1:8172/",OUT="clipsHD",W="1920",SITE="site",RANGES="plan/ranges.json")
            subprocess.run(cmd,shell=True,env=e,stdout=open(f"plan/hd/{names[0]}.log","a"),stderr=subprocess.STDOUT);say("ran",*names,round(time.time()-t),"s")
T=[threading.Thread(target=work) for _ in range(int(sys.argv[1]))]
for t in T:t.start();time.sleep(4)
for t in T:t.join()
say("QUEUE EMPTY")
