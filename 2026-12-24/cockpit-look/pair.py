# pair.py out title height x0,y0,x1,y1(fractions) name... : rows old/new of the same pictures, same crop
import sys
from PIL import Image,ImageDraw,ImageFont
out,title,h,box=sys.argv[1],sys.argv[2],int(sys.argv[3]),[float(v) for v in sys.argv[4].split(",")]
import glob
F=[f for f in glob.glob("/usr/share/fonts/**/*",recursive=True) if "CJK" in f and f.endswith((".ttc",".otf"))]
F="/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc"
font=ImageFont.truetype(F,26) if F else ImageFont.load_default(26)
rows=[]
for w,l in(("old","改前"),("new","改後")):
    I=[]
    for n in sys.argv[5:]:
        i=Image.open(f"SCRATCH/shots/{w}-{n}.png").convert("RGB");i=i.crop((int(box[0]*i.width),int(box[1]*i.height),int(box[2]*i.width),int(box[3]*i.height)));I.append(i.resize((round(i.width*h/i.height),h),Image.LANCZOS))
    r=Image.new("RGB",(sum(i.width+8 for i in I)-8,h+38),(28,30,32));x=0
    ImageDraw.Draw(r).text((8,2),l+"　"+title,font=font,fill=(235,235,235))
    for i in I:r.paste(i,(x,38));x+=i.width+8
    rows.append(r)
s=Image.new("RGB",(max(r.width for r in rows),sum(r.height+6 for r in rows)-6))
y=0
for r in rows:s.paste(r,(0,y));y+=r.height+6
s.save(out,quality=88);print(out,s.size)
