"""python3 film/mont.py OUT COLS NAME:frame,frame ..."""
import sys;from PIL import Image,ImageDraw
L=[(a.split(":")[0],int(f)) for a in sys.argv[3:] for f in a.split(":")[1].split(",")];c=int(sys.argv[2]);w=1920//c;h=round(w*268/640)
s=Image.new("RGB",(1920,h*-(-len(L)//c)))
for i,(n,f) in enumerate(L):
    im=Image.open(f"clips15/{n}/{f:04d}.jpg").resize((w,h));ImageDraw.Draw(im).text((4,2),f"{n} {f}",fill="yellow");s.paste(im,(w*(i%c),h*(i//c)))
s.save(sys.argv[1])
