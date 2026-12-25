from PIL import Image,ImageDraw,ImageFont
import numpy as np,os
S="WORK/shots/";font=ImageFont.truetype("/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",26)
def sheet(out,rows):
    W,H=900,520;im=Image.new("RGB",(W*2+10,(H+44)*len(rows)),(24,24,26));d=ImageDraw.Draw(im)
    for j,(k,t) in enumerate(rows):
        y=j*(H+44)
        for i,(p,n) in enumerate((("now-","原本"),("t6-","試作"))):
            d.text((12+i*(W+10),y+5),t+"："+n,font=font,fill="white");im.paste(Image.open(S+p+k+".png").convert("RGB"),(i*(W+10),y+44))
    im.save(S+out,quality=88)
sheet("2-dawn-stand.jpg",[("stand4.6","4:36 停機位"),("stand4.95","4:57 停機位"),("stand5.05","5:03 停機位"),("stand5.2","5:12 停機位")])
sheet("2-after-push.jpg",[("push5.05","5:03 後推後"),("push5.2","5:12 後推後"),("push21","21:00 後推後")])
sheet("2-cockpit.jpg",[("cockLine","21:00 對準跑道"),("cockTaxi","21:00 滑行中"),("cockDusk","18:42 對準跑道"),("cockRain","21:00 雨天")])
sheet("2-outside.jpg",[("apron","21:00 停機位"),("outTaxi","21:00 滑行"),("outLine","21:00 跑道近看"),("outTail","21:00 跑道遠看")])
for k in "stand4.6 stand4.95 stand5.05 stand5.2 push5.05 push5.2 push21 cockLine cockTaxi cockDusk cockRain cockDay apron apronDusk apronDay outLine outTail outTaxi".split():
    r=[]
    for t in("now-","t6-"):
        a=np.asarray(Image.open(S+t+k+".png").convert("RGB")).astype(float)@[.2126,.7152,.0722]
        r.append("mean %.1f lower %.1f black %.0f%% bright %.2f%%"%(a.mean(),a[330:].mean(),(a<6).mean()*100,(a>200).mean()*100))
    print(k,"|",r[0],"|",r[1])
# beam against what lies beside it, from the flight deck lined up
for t in("now-","t6-"):
    a=np.asarray(Image.open(S+t+"cockLine.png").convert("RGB")).astype(float)@[.2126,.7152,.0722]
    print(t,"beam %.0f beside %.0f"%(a[245:260,340:370].mean(),a[262:272,640:760].mean()))
