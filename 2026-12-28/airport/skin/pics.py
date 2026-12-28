from PIL import Image,ImageDraw
def sheet(names,out,w=640,h=273):
    s=Image.new('RGB',(w*2+4,len(names)*(h+4)),(255,0,255))
    for i,n in enumerate(names):
        for j,t in enumerate(['hb-base','hn-new']):
            im=Image.open(f'{t}-{n}.png').convert('RGB').resize((w,h));ImageDraw.Draw(im).text((5,5),n+' '+t,fill=(255,0,0));s.paste(im,(j*(w+4),i*(h+4)))
    s.save(out)
sheet(['topL','topR','underL','underR','hsL','hsR','rivb','rivw'],'l1.png')
sheet(['cargoF','cargoA','inlet','inletR','lip','belly','sideB','fair'],'l2.png')
