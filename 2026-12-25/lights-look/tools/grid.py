import sys
from PIL import Image
d,out,*L=sys.argv[1:]
w,h=800,450;s=Image.new("RGB",(2*w,h*((len(L)+1)//2)))
for i,n in enumerate(L):
  a=n.split(":");im=Image.open(f"shots/{a[1] if len(a)>1 else d}/{a[0]}.png").convert("RGB").resize((w,h));s.paste(im,(i%2*w,i//2*h))
s.save(out)
