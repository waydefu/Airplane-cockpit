"""python3 film/pick.py OUT GLOB-or-clip... : a sheet of stills, or of four moments of a clip"""
from PIL import Image,ImageDraw
import sys,glob,os
L=[]
for a in sys.argv[2:]:
  if '*' in a or '?' in a:L+=sorted(glob.glob(a))
  else:
    k=sorted(glob.glob(f'clips13/{a}/*.jpg'));new=[x for x in k if os.path.getmtime(x)>os.path.getmtime('plan/mark13')] or k
    L+=[new[int((len(new)-1)*u)] for u in(.05,.35,.65,.97)]
S=Image.new('RGB',(1920,201*max(1,(len(L)+3)//4)))
for i,p in enumerate(L):
  im=Image.open(p).convert('RGB').resize((480,201));ImageDraw.Draw(im).text((4,2),p.split('/',1)[1],fill=(255,255,0));S.paste(im,((i%4)*480,(i//4)*201))
S.save(sys.argv[1]);print(len(L))
