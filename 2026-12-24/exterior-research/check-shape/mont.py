import sys
from PIL import Image
out=sys.argv[1];ims=[Image.open(f).convert('RGB') for f in sys.argv[2:]]
W=1000;r=[i.resize((W,int(i.height*W/i.width))) for i in ims]
cols=2;rows=[r[i:i+cols] for i in range(0,len(r),cols)];H=sum(max(x.height for x in q) for q in rows)
o=Image.new('RGB',(W*cols,H));y=0
for q in rows:
  for k,x in enumerate(q):o.paste(x,(k*W,y))
  y+=max(x.height for x in q)
o.save(out)
