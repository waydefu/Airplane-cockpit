from PIL import Image,ImageDraw,ImageFont
import glob
F=[f for f in glob.glob('/usr/share/fonts/**/*',recursive=True) if any(k in f for k in('CJK','wqy','Droid','noto'))and f.endswith(('ttc','ttf','otf'))]
font=ImageFont.truetype(F[0],24)
rows=[("turnon","turnoffd","21:00 滑行"),("holdon","holdoff","21:00 等待點"),("person","personfar","21:00 後推，前方的車"),("dawntail","dawntailoff","5:05 標誌燈")]
w,h=960,540;s=Image.new("RGB",(2*w,h*len(rows)));d=ImageDraw.Draw(s)
for i,(a,b,t) in enumerate(rows):
  for k,(n,l) in enumerate([(a,"開燈"),(b,"關燈")]):
    s.paste(Image.open(f"shots/v5/{n}.png").convert("RGB").resize((w,h),Image.LANCZOS),(k*w,i*h));x=f"{l}  {t}";d.rectangle((k*w,i*h,k*w+16+int(d.textlength(x,font=font)),i*h+36),fill=(0,0,0));d.text((k*w+8,i*h+3),x,fill="white",font=font)
s.save("v5-4-on-off.jpg",quality=90)
