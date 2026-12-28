import sys;sys.argv=['x','x','640'];sys.path.insert(0,'film')
from pic15 import *
from multiprocessing import Pool
def g(a):i,t=a;return frame(t).resize((320,180))
ts=[]
for i in range(len(SHOTS)):
    a,b=SHOTS[i][0],SHOTS[i+1][0] if i+1<len(SHOTS) else END;ts+=[a+min(1.3,(b-a)*.5),b-.05]
ts=ts[:-2]+[TITLE+x for x in (.2,.9,3.5,5.2,7,9.3,11.5,14.4)]
with Pool(4) as p:F=p.map(g,enumerate(ts))
for n,L,TS in(('a',F[:60],ts[:60]),('b',F[60:],ts[60:])):
    from PIL import ImageDraw
    S=Image.new('RGB',(320*6,180*((len(L)+5)//6)));D=ImageDraw.Draw(S)
    for i,f in enumerate(L):S.paste(f,((i%6)*320,(i//6)*180));D.text(((i%6)*320+4,(i//6)*180+2),f'{TS[i]:.1f}',fill='yellow')
    S.save(f'plan/sheet-{n}.jpg')
