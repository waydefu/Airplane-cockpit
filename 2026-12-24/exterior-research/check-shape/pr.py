exec(open('win.py').read().split("import sys\nvflip")[0])
# door frame colour vs surroundings at door 1; radome lines
import numpy as np
for x0,x1,y in ((330,600,397),):
    r=im[y,x0:x1];print([(x0+i,tuple(int(c) for c in p)) for i,p in enumerate(r) if i==0 or abs(r[i]-r[i-1]).sum()>25][:40])
