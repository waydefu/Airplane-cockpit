import sys
from PIL import Image,ImageDraw,ImageFont
out,w,*fs=sys.argv[1:];w=int(w);F=ImageFont.truetype("/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",26);im=[]
for f in fs:
    p,t=f.split("=");i=Image.open(p).convert("RGB");i=i.resize((w,int(i.height*w/i.width)),Image.LANCZOS);d=ImageDraw.Draw(i);b=d.textbbox((14,10),t,font=F);d.rectangle((6,4,b[2]+8,b[3]+8),fill=(0,0,0));d.text((14,10),t,font=F,fill="white");im.append(i)
h=im[0].height;o=Image.new("RGB",(2*w+6,((len(im)+1)//2)*(h+6)-6),"white")
for k,i in enumerate(im):o.paste(i,(k%2*(w+6),k//2*(h+6)))
o.save(out,quality=88)
