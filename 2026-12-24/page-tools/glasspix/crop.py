# crop.py OUT PREFIX JOB,JOB CAM,CAM
import sys,os
from PIL import Image
box={'close':(.21,.43,.70,.79),'front':(.22,.38,.78,.70),'side':(.15,.43,.71,.90),'left':(.15,.2,.9,.9),'view':(.4,.25,.9,.75),'aft':(.1,.1,.9,.9)}
out,pre,jobs,cams=sys.argv[1:5];jobs=jobs.split(',');cams=cams.split(',')
o=Image.new('RGB',(760*len(jobs),400*len(cams)))
for x,j in enumerate(jobs):
    for y,c in enumerate(cams):
        f=f'{pre}-{j}-{c}.jpg'
        if os.path.exists(f):
            m=Image.open(f);w,h=m.size;b=box[c];o.paste(m.crop((int(b[0]*w),int(b[1]*h),int(b[2]*w),int(b[3]*h))).resize((760,400),Image.LANCZOS),(760*x,400*y))
o.save(out)
