from PIL import Image
S='WORK/reuse/shots/'
import sys
def row(names,box,k):
    ims=[Image.open(S+n).convert('RGB').crop(box).resize(((box[2]-box[0])*k,(box[3]-box[1])*k),0) for n in names]
    return ims
rows=[]
for spec in sys.argv[2:]:
    names,box,k=spec.split('@');rows+=row(names.split(','),tuple(map(int,box.split(','))),int(k))
W=max(i.width for i in rows);o=Image.new('RGB',(W,sum(i.height+6 for i in rows)));y=0
for i in rows:o.paste(i,(0,y));y+=i.height+6
o.save(S+sys.argv[1])
