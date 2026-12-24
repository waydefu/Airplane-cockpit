import sys;from PIL import Image
o=sys.argv[1];f=sys.argv[2:];ims=[Image.open(x).convert("RGB") for x in f];w=900;ims=[i.resize((w,i.height*w//i.width)) for i in ims];h=ims[0].height
s=Image.new("RGB",(w*2,h*((len(ims)+1)//2)))
for k,i in enumerate(ims): s.paste(i,(k%2*w,k//2*h))
s.save(o)
