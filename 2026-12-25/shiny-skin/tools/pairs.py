# SPDX-License-Identifier: GPL-2.0-only
# python3 pairs.py OUTDIR : before/NAME.png above final/NAME.png
from PIL import Image,ImageDraw,ImageFont
import glob,sys
f=[x for x in glob.glob('/usr/share/fonts/**/*',recursive=True) if ('CJK' in x or 'wqy' in x) and x.endswith(('.ttc','.ttf','.otf'))]
font=ImageFont.truetype(f[0],30) if f else ImageFont.load_default(30)
names=[('1-day-side','side'),('2-dusk-nose','nose'),('3-night-stand','night'),('4-rain','rain'),('5-rain-night','rainNight'),('6-runway-low','runway'),('7-inlet-lip','lip'),('8-apron-close','apron'),('9-runway-rain-night','runwayNightWet')]
for out,n in names:
    o=Image.new('RGB',(1280,1440))
    for i,d in enumerate(('before','final')):
        o.paste(Image.open(f'{d}/{n}.png').convert('RGB'),(0,720*i))
        ImageDraw.Draw(o).text((16,720*i+12),('之前','之後')[i] if f else ('before','after')[i],font=font,fill='white',stroke_width=3,stroke_fill='black')
    o.save(f'{sys.argv[1]}/{out}.jpg',quality=88)
