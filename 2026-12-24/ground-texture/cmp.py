import sys
from PIL import Image;import numpy as np
Image.MAX_IMAGE_PIXELS=None
S=__import__("os").environ["A320_WORK"]+"/bake/"
a=np.asarray(Image.open(S+"cache/png/ground-color.png").convert("RGB")).astype(float);b=np.asarray(Image.open(S+sys.argv[1]).convert("RGB")).astype(float)
for y in range(0,1024,128):
    p,q=a[y:y+128],b[y:y+128];d=(q[...,0]-q[...,1])-(p[...,0]-p[...,1])
    print(y,"rms",np.sqrt(((p-q)**2).mean()).round(1),"chroma err sd",d.std().round(1),"chroma sd src",(p[...,0]-p[...,1]).std().round(1))
r=(slice(300,480),slice(3950,4390))
s=np.concatenate([a[r],b[r]]).astype("uint8");Image.fromarray(s).resize((1320,1080),Image.NEAREST).save(S+"cmp.png")
Image.fromarray(a.astype("uint8")).resize((2000,1000)).save(S+"all.png")
