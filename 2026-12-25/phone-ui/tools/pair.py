import glob,os
from PIL import Image,ImageDraw,ImageFont
F=[l for l in glob.glob('/usr/share/fonts/**/*',recursive=True) if any(k in l.lower() for k in('cjk','wqy','ipa')) and l.endswith(('.ttc','.ttf','.otf'))]
f=ImageFont.truetype(F[0],34);os.makedirs('pairs',exist_ok=True)
for out,b,a in [('1-taxi-auto','auto','auto'),('2-taxi-by-hand','hand','hand'),('3-cold-cockpit-guide','cold','cold'),('4-put-away-with-countdown','restwait','restwait'),('5-put-away-pressed','restopen','restopen'),('6-boarding-outside','outside','outside'),('7-pushback','push','push')]:
  for s in('side','up'):
    x,y=[Image.open(f'{d}/{n}-{s}.png').convert('RGB') for d,n in(('b2',b),('a2',a))]
    side=s=='side';W=x.width if side else x.width*2+16;H=(x.height+52)*2 if side else x.height+52
    o=Image.new('RGB',(W,H),'white');d=ImageDraw.Draw(o)
    for i,(im,t) in enumerate(((x,'改之前'),(y,'改之後'))):
      p=(0,i*(x.height+52)) if side else (i*(x.width+16),0)
      d.text((p[0]+8,p[1]+4),t,font=f,fill='black');o.paste(im,(p[0],p[1]+52))
    o.save(f'pairs/{out}-{"landscape" if side else "portrait"}.jpg',quality=86)
