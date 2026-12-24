import sys
from PIL import Image
out,*names=sys.argv[1:]
rows=[]
for n in names:
    a,b=[Image.open(f"{v}-{n}.png").convert("RGB") for v in ("old","new")]
    w=Image.new("RGB",(a.width+b.width+8,a.height+8),"white");w.paste(a,(0,0));w.paste(b,(a.width+8,0));rows.append(w)
s=Image.new("RGB",(rows[0].width,sum(r.height for r in rows)));y=0
for r in rows:s.paste(r,(0,y));y+=r.height
s.thumbnail((2000,2000));s.save(out)
