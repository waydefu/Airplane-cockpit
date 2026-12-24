import sys,glob
from PIL import Image,ImageDraw
D=sys.argv[1];names=sys.argv[3:];W,H=480,201;im=Image.new("RGB",(W*4,H*len(names)));d=ImageDraw.Draw(im)
for j,n in enumerate(names):
    f=sorted(glob.glob(f"{D}/{n}/*.jpg"))
    for i,k in enumerate((0,len(f)//3,2*len(f)//3,len(f)-1)):im.paste(Image.open(f[k]).resize((W,H)),(i*W,j*H))
    d.text((5,j*H+4),n,fill=(255,255,0))
im.save(sys.argv[2],quality=84)
