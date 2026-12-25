import sys
from PIL import Image,ImageDraw
out,cols,w=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]);fs=sys.argv[4:]
ims=[Image.open(f).convert("RGB") for f in fs];h=round(w*ims[0].height/ims[0].width)
rows=-(-len(ims)//cols);S=Image.new("RGB",(cols*w,rows*h))
for i,(im,f) in enumerate(zip(ims,fs)):
    im=im.resize((w,h),Image.LANCZOS);ImageDraw.Draw(im).text((8,6),f[:-4],fill=(255,255,0));S.paste(im,(i%cols*w,i//cols*h))
S.save(out,quality=88)
