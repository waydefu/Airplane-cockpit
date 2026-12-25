import sys
from PIL import Image
out,cols,*files=sys.argv[1:]
ims=[Image.open(f).convert("RGB") for f in files];cols=int(cols);rows=[ims[i:i+cols] for i in range(0,len(ims),cols)]
W=max(sum(i.width+8 for i in r) for r in rows);H=sum(max(i.height for i in r)+8 for r in rows)
o=Image.new("RGB",(W,H),"white");y=0
for r in rows:
    x=0
    for i in r:o.paste(i,(x,y));x+=i.width+8
    y+=max(i.height for i in r)+8
o.save(out)
