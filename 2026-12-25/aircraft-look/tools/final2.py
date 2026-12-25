from PIL import Image,ImageDraw,ImageFont
import glob
S="SCRATCH/";W=900
fp=['/usr/share/fonts/opentype/unifont/unifont_jp.otf']
F=lambda n:ImageFont.truetype(sorted(fp)[0],n)
rows=[("doorEdge-12",(950,100,450,320),"左前門打開，拉近看後緣"),("noseDoors-12",(80,280,480,340),"前輪前艙門中線"),("cowlRear-12",(760,440,360,256),"引擎罩後緣（線上版就有的黑塊）"),("beacon-21",(690,560,360,256),"夜裡的紅色信標")]
H=[W*b[3]//b[2] for _,b,_ in rows];o=Image.new("RGB",(W*2+36,sum(H)+len(rows)*64+70),(245,245,245));d=ImageDraw.Draw(o)
d.text((12,14),"複查前（#89 原本）",font=F(34),fill=(150,40,30));d.text((W+24,14),"修正後",font=F(34),fill=(20,110,60));y=66
for (n,(x,yy,w,h),t),hh in zip(rows,H):
    d.text((12,y+12),t,font=F(28),fill=(30,30,30));y+=56
    for i,k in enumerate(("old2","new2")):o.paste(Image.open(S+k+"/"+n+".png").convert("RGB").crop((x,yy,x+w,yy+h)).resize((W,hh),Image.LANCZOS),(12+i*(W+12),y))
    y+=hh+8
o.save(S+"對照4-複查後修正.jpg",quality=90);print(o.size,sorted(fp)[0])
