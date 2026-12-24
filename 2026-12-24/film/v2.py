import sys
from PIL import Image,ImageEnhance
a,b,ca,cb=sys.argv[1],sys.argv[2],eval(sys.argv[3]),eval(sys.argv[4]);o=Image.new('RGB',(1920,1206));E=lambda i:ImageEnhance.Brightness(i).enhance(1.7)
for i,k in enumerate((a+'-0',a+'-2',b+'-0',b+'-2')):o.paste(E(Image.open(f'plan101/{k}.jpg')),(i%2*960,i//2*402))
for i,(k,c) in enumerate(((a,ca),(b,cb))):o.paste(E(Image.open(f'plan101/{k}-2.jpg').crop((c[0],c[1],c[0]+320,c[1]+134)).resize((960,402),3)),(i*960,804))
o.save('plan101/v.jpg')
