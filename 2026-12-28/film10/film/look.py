import sys,os,glob
from PIL import Image,ImageDraw
o=sys.argv[1];C=int(sys.argv[2]);fs=[f for a in sys.argv[3:] for f in sorted(glob.glob(a))];w=2520//C;h=int(w*.41875);im=Image.new("RGB",(w*C,(h+13)*((len(fs)+C-1)//C)))
for k,p in enumerate(fs):im.paste(Image.open(p).convert("RGB").resize((w,h)),((k%C)*w,(k//C)*(h+13)));ImageDraw.Draw(im).text(((k%C)*w+4,(k//C)*(h+13)+h),"/".join(p.split("/")[-2:]),fill="white")
im.save(o,quality=85)
