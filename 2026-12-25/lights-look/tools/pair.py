import sys
from PIL import Image,ImageDraw,ImageFont
import glob
F=[f for f in glob.glob('/usr/share/fonts/**/*',recursive=True) if any(k in f for k in('CJK','wqy','Droid','noto'))and f.endswith(('ttc','ttf','otf'))]
font=ImageFont.truetype(F[0],24) if F else ImageFont.load_default()
zh=bool(F)
new,out,*items=sys.argv[1:]
w,h=960,540;s=Image.new("RGB",(2*w,h*len(items)))
d=ImageDraw.Draw(s)
for i,it in enumerate(items):
  n,t,*c=it.split("|");box=tuple(map(int,c[0].split(","))) if c else None
  for k,(dr,l) in enumerate([("before","改前" if zh else "BEFORE"),(new,"改後" if zh else "AFTER")]):
    im=Image.open(f"shots/{dr}/{n}.png").convert("RGB")
    if box: im=im.crop(box)
    s.paste(im.resize((w,h),Image.LANCZOS),(k*w,i*h));x=f"{l}  {t if zh else n}";d.rectangle((k*w,i*h,k*w+16+int(d.textlength(x,font=font)),i*h+36),fill=(0,0,0));d.text((k*w+8,i*h+3),x,fill=(255,255,255),font=font)
s.save(out,quality=90)
