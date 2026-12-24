from PIL import Image
import numpy as np
S=__import__("os").environ["A320_WORK"]+"/"
def im(n):return Image.open(S+"glasspix/"+n).convert("RGB")
a=im("b2-scattered-21-close.jpg");b=im("g2-scattered-21-close.jpg");print(a.size)
d=np.abs(np.asarray(a).astype(int)-np.asarray(b)).sum(2)>40;ys,xs=np.where(d);print(xs.min(),xs.max(),ys.min(),ys.max())
w=(xs.min()-10,ys.min()-10,xs.max()+10,ys.max()+10)
o=Image.new("RGB",(w[2]-w[0],2*(w[3]-w[1])));o.paste(a.crop(w),(0,0));o.paste(b.crop(w),(0,w[3]-w[1]));o.save(S+"glassreview/sceptic2/whole.png")
