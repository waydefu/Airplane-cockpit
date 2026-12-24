import sys,json,os
from lev import *
h4=signal.butter(4,400,"hp",fs=FS,output="sos")
name,ws,step=sys.argv[1],sys.argv[2].split(","),float(sys.argv[3])
D={w:rep(w+"-"+name) for w in ws};st={round(l[0]):l[1] for l in json.load(open(R+ws[-1]+"-"+name+".json"))["lines"] if isinstance(l[1],str) and " " in l[1] and len(l)==3}
n=len(D[ws[0]][0])/FS
t=0
while t+step<=n:
    s=slice(int(t*FS),int((t+step)*FS));print("%5.1f "%t+" | ".join("%s %.1f tot %.1f >400 %.1f"%(w,L(k[s]),db((x[s]**2).mean()),db((signal.sosfilt(h4,x[s],axis=0)**2).mean())) for w,(x,k,p) in D.items()),st.get(round(t),"")[:44]);t+=step
