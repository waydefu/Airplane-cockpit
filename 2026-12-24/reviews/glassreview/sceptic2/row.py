from PIL import Image
import numpy as np
S=__import__("os").environ["A320_WORK"]+"/glasspix/"
L=lambda n:np.asarray(Image.open(S+n).convert("L")).astype(int)
for t in ["scattered-21","overcast-21","fair-21","scattered-12","scattered-5.3"]:
  a=L(f"b2-{t}-close.jpg");b=L(f"g2-{t}-close.jpg");print(t)
  for y in (360,363,366,370,375,380):
    r=slice(255+2,255+40) if y>372 else slice(262,300)
    print(y,"B",*a[y,r]);print(y,"A",*b[y,r])
