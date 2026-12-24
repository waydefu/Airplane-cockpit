from PIL import Image
import numpy as np
S=__import__("os").environ["A320_WORK"]+"/"
def im(n):return Image.open(S+"glasspix/"+n).convert("RGB")
for t in ["scattered-21","scattered-12","overcast-21","scattered-5.3"]:
  A=im(f"b2-{t}-close.jpg");B=im(f"g2-{t}-close.jpg")
  box=(255,300,500,415);o=Image.new("RGB",(245*4,115*8))
  for i,x in enumerate((A,B)):o.paste(x.crop(box).resize((980,460),Image.NEAREST),(0,460*i))
  o.save(S+f"glassreview/sceptic2/{t}.png")
