# The delivered comparison: the same pieces of the picture, drawn as now and with reuse. Software drawing, 1828x822 unless said.
from PIL import Image,ImageDraw,ImageFont
R='WORK/reuse/';S=R+'shots/';F='/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'
f=lambda n:ImageFont.truetype(F,n)
W=2000;rows=[
 ('整張畫面（機長席，正在轉頭）',[('原本','plain-turned'),('重用＋分層','layers-turned')],(0,0,1828,822),None),
 ('主儀表，頭不動',[('原本','plain-still'),('重用＋分層','layers-still'),('差別 ×8','diff-still')],(655,385,1015,525),None),
 ('主儀表，正在轉頭（圖是 1.3 度以前畫的）',[('原本','plain-turned'),('重用＋分層','layers-turned'),('差別 ×8','diff-turned')],(655,385,1015,525),None),
 ('快速滑動中（粗的那張圖，0.6 倍）',[('原本','plain-far'),('重用＋分層','layers-far')],(560,380,1000,540),None),
 ('窗框和窗外，頭不動（窗外每邊 3/4）',[('原本','plain-still'),('重用＋分層','layers-still')],(300,150,740,310),None),
 ('夜裡，正在轉頭',[('原本','plain-night'),('重用＋分層','layers-night')],(655,285,1255,525),None),
 ('放大 4 倍，正在轉頭',[('原本','plain-zoom-turned'),('重用＋分層','layers-zoom-turned')],(560,250,1160,490),None),
 ('頂部面板',[('原本','plain-overhead'),('重用＋分層','layers-overhead'),('差別 ×8','diff-overhead')],(760,370,1070,530),None),
 ('全解析度 2796×1257，正在轉頭',[('一般解析度（放大到一樣大）','layers-turned'),('全解析度，重用＋分層','sharp-turned')],(735,395,975,515),1.5295),
]
blocks=[]
for title,cols,box,big in rows:
    w=(W-20*(len(cols)+1))//len(cols);h=round(w*(box[3]-box[1])/(box[2]-box[0]));b=Image.new('RGB',(W,h+84),(12,22,30));d=ImageDraw.Draw(b);d.text((20,10),title,font=f(28),fill=(255,190,90))
    for i,(t,n) in enumerate(cols):
        im=Image.open(S+n+'.jpg').convert('RGB');k=im.width/1828;c=im.crop(tuple(round(x*k) for x in box)).resize((w,h),Image.NEAREST if box[2]-box[0]<1000 else Image.LANCZOS);x=20+i*(w+20);b.paste(c,(x,80));d.text((x,46),t,font=f(24),fill=(230,238,242))
    blocks.append(b)
o=Image.new('RGB',(W,sum(b.height+14 for b in blocks)+70),(12,22,30));d=ImageDraw.Draw(o);d.text((20,14),'座艙重用：畫面比較。電腦軟體繪圖，只比長相，不比速度；窗外是替身；和飛行訓練無關。座艙：FlightGear A320-family，GPL-2.0',font=f(24),fill=(170,190,200));y=60
for b in blocks:o.paste(b,(0,y));y+=b.height+14
o.save(R+'compare.jpg',quality=88);print(o.size)
