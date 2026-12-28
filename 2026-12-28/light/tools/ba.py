import sys
from PIL import Image,ImageDraw,ImageFont
F="/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc";T=ImageFont.truetype(F,46);t=ImageFont.truetype(F,28);W=1280;H=545;G=12
def make(out,title,rows,L="左：改之前　右：改之後"):
    im=Image.new("RGB",(W*2+G,84+len(rows)*(H+50)),(18,22,28));d=ImageDraw.Draw(im);d.text((20,14),title,font=T,fill="white");d.text((W*2-20,30),L,font=t,fill=(170,185,200),anchor="ra")
    for i,(a,b,ca,cb) in enumerate(rows):
        y=84+i*(H+50)
        for k,(p,c) in enumerate(((a,ca),(b,cb))):
            im.paste(Image.open(p).convert("RGB").resize((W,H),Image.LANCZOS),(k*(W+G),y));d.text((k*(W+G)+12,y+H+7),c,font=t,fill=(215,225,235))
    im.save(out,quality=90)
