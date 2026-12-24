import cv2,numpy as np,subprocess
c=cv2.VideoCapture("film60.mp4");p=None;d=[];lv=[]
while True:
    ok,f=c.read()
    if not ok:break
    g=cv2.cvtColor(cv2.resize(f,(480,270)),cv2.COLOR_BGR2GRAY).astype(float);d.append(0 if p is None else abs(g-p).mean());lv.append(g.mean());p=g
d=np.array(d);lv=np.array(lv);n=len(d);print("frames",n)
S=[4.0,7.3,10.7,13.10,16.70,18.50,20.30,22.10,23.90,24.80,25.70,27.50,29.83,30.73,32.94,34.58,38.34,44.697,47.876,51.054,63.77]
for s in S:
    k=round(s*24);a=max(1,k-4);j=a+int(d[a:k+5].argmax());print(f"{s:7.3f} plan frame {k} strongest {j} change {d[j]:.1f}")
mask=np.ones(n,bool)
for s in S:
    k=round(s*24);mask[max(0,k-2):k+3]=False
med=np.array([np.median(d[max(0,i-6):i+7]) for i in range(n)])
print("other jumps",[(i,round(i/24,2),round(d[i],1),round(med[i],1)) for i in range(n) if mask[i] and d[i]>3*med[i]+1.5])
b=lv-np.array([np.median(lv[max(0,i-2):i+3]) for i in range(n)])
print("level blips",[(i,round(b[i],1)) for i in range(n) if mask[i] and abs(b[i])>1.2])
