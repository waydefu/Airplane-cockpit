from PIL import Image
import numpy as np,sys
def L(k):return np.asarray(Image.open(f'seat-{k}.png').convert('RGB')).astype(int)
for x,y in (('b1','b2'),('g1','g2'),('b2','g2'),('b2','c2')):
    d=abs(L(x)-L(y)).max(2);ys,xs=np.nonzero(d>4);print(x,y,'differ',(d>0).sum(),'over 4:',len(xs),'max',d.max(),(xs.min(),xs.max(),ys.min(),ys.max()) if len(xs) else '')
