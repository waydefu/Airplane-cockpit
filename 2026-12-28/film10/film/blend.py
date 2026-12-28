"""python3 film/blend.py NAMES: the part-pictures of a fast shot become one picture, as in a real shutter (added as light, not as numbers)"""
import sys,os,glob,numpy as np
from PIL import Image
from multiprocessing import Pool
def one(f):
    s=sorted(glob.glob(f[:-4]+"_*.jpg"))
    if not s:return
    a=np.mean([(np.asarray(Image.open(q),np.float32)/255)**2.2 for q in s+[f]],0);Image.fromarray((a**(1/2.2)*255+.5).astype(np.uint8)).save(f+".tmp","JPEG",quality=95);os.replace(f+".tmp",f);[os.remove(q) for q in s]
if __name__=="__main__":
    HD=os.environ.get("HD","clips15/")
    with Pool(3) as p:
        for n in sys.argv[1:]:F=[f for f in glob.glob(HD+n+"/*.jpg") if "_" not in os.path.basename(f)];p.map(one,F);print(n,len(F))
