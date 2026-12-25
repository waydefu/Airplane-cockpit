from PIL import Image
import numpy as np
S="SCRATCH/shots/"
def L(p,box):
    i=Image.open(S+p).convert("RGB");w,h=i.size;a=np.asarray(i.crop((int(box[0]*w),int(box[1]*h),int(box[2]*w),int(box[3]*h))),float)/255
    a=np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4);return a@[.2126,.7152,.0722]
def c(a,hi=99):
    g,t=np.percentile(a,30),np.percentile(a,hi);return (t+.05)/(g+.05)
A={"標籤 航班":("tablet-flight",(.1,.40,.32,.44)),"標籤 檢查單(已完成)":("tablet-checklist",(.2,.40,.36,.44)),"數值 航班":("tablet-flight",(.5,.39,.9,.43)),"數值 天氣":("tablet-weather",(.5,.35,.95,.55)),"分頁名":("tablet-weather",(.17,.27,.28,.295)),"MCDU 綠":("displays-mcdu",(.65,.345,.78,.40)),"MCDU 琥珀":("displays-mcdu",(.69,.262,.78,.33)),"MCDU 白":("displays-mcdu",(.24,.35,.4,.4))}
for n,(f,b) in A.items():
    r=[]
    for t in ("day","night"):
        g=f if t=="day" else f.replace("displays","night").replace("tablet-","tabletnight-")
        r+=[round(c(L(f"{w}-phone-{g}.png",b)),1) for w in("old","new")]
    print(n,"日 %s→%s  夜 %s→%s"%tuple(r))
