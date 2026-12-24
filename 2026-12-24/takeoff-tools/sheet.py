import sys
from PIL import Image,ImageDraw
out,cols,w=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]);fs=sys.argv[4:]
ims=[Image.open(f).convert("RGB") for f in fs];h=int(w*ims[0].height/ims[0].width)
rows=-(-len(ims)//cols);s=Image.new("RGB",(cols*w,rows*h))
for i,im in enumerate(ims):
    x,y=i%cols*w,i//cols*h;s.paste(im.resize((w,h),Image.LANCZOS),(x,y));ImageDraw.Draw(s).text((x+6,y+h-14),fs[i].split("/")[-1],fill=(255,255,0))
s.save(out)
