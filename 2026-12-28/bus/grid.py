import sys
from PIL import Image
out,cols,w,*fs=sys.argv[1:];cols=int(cols);w=int(w);im=[Image.open(f).convert("RGB") for f in fs];im=[i.resize((w,int(i.height*w/i.width)),Image.LANCZOS) for i in im]
h=im[0].height;o=Image.new("RGB",(cols*(w+6)-6,((len(im)+cols-1)//cols)*(h+6)-6),"white")
for k,i in enumerate(im):o.paste(i,(k%cols*(w+6),k//cols*(h+6)))
o.save(out)
