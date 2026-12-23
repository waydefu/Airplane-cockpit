#!/usr/bin/python3 -I
# Stand-in for flock(1): lanes/browser.lock stands for several places instead of one; everything else goes to the real flock.
# Place P only for the next pull request (folders *integrate4*), 1 always, 2 while load < 4, 3 while load < 3. First come, first served.
import os,sys,fcntl,time,subprocess
REAL="/usr/bin/flock.real";D="WORK/lanes";B=D+"/browser.lock";P=D+"/pool"
a=sys.argv[1:]
def real(): os.execv(REAL,["flock"]+a)
def link(pid,fd):
    try: return os.readlink(f"/proc/{pid}/fd/{fd}")
    except OSError: return ""
def born(pid):
    try: return open(f"/proc/{pid}/stat").read().rsplit(")",1)[1].split()[19]
    except OSError: return ""
byfd=len(a)==1 and a[0].isdigit() and link("self",a[0])==B
bycmd=len(a)>=2 and not a[0].startswith("-") and os.path.realpath(a[0])==B
if not(byfd or bycmd): real()
first="integrate4" in os.getcwd();pp=os.getppid()
t=f"{P}/queue/{time.time():.3f}-{os.getpid()}-{'P' if first else 'n'}";open(t,"w").close()
def ahead():
    n=0
    for q in sorted(os.listdir(P+"/queue")):
        if q==os.path.basename(t): return n
        _,pid,k=q.split("-")
        if not os.path.exists("/proc/"+pid):
            try: os.unlink(P+"/queue/"+q)
            except OSError: pass
        elif k=="n": n+=1
    return n
def take():
    load=os.getloadavg()[0]
    for s in (["P"] if first else [])+["1"]+(["2"] if load<4 else [])+(["3"] if load<3 else []):
        f=os.open(P+"/place"+s,os.O_RDWR|os.O_CREAT,0o644)
        try: fcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB);return f
        except OSError: os.close(f)
try:
    while True:
        if first or ahead()==0:
            f=take()
            if f is not None: break
        if byfd and os.getppid()!=pp: sys.exit(1)
        time.sleep(1)
finally:
    try: os.unlink(t)
    except OSError: pass
if bycmd:
    c=["/bin/sh","-c",a[2]] if a[1]=="-c" else a[1:]
    try: r=subprocess.call(c)
    except FileNotFoundError: sys.exit(69)
    sys.exit(r if r>=0 else 128-r)
b=born(pp)
if os.fork(): os._exit(0)
os.setsid()                       # keeps the place until the caller closes its file or ends
n=os.open("/dev/null",os.O_RDWR)
for i in (0,1,2): os.dup2(n,i)
for x in os.listdir("/proc/self/fd"):
    if int(x)>2 and int(x)!=f:
        try: os.close(int(x))
        except OSError: pass
while born(pp)==b and link(pp,a[0])==B: time.sleep(.5)
