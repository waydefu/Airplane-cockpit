from PIL import Image
def sheet(out,rows):
    o=Image.new('RGB',(4*500,281*len(rows)))
    for y,r in enumerate(rows):
        for x,f in enumerate(r):o.paste(Image.open(f+'.jpg').resize((500,281),1),(x*500,y*281))
    o.save(out,quality=92)
sheet('sheet3.jpg',[[f'{p}-scattered-{t}-{c}' for t in (21,13) for p in ('rb','rn')] for c in ('aft','behind','front','head')]+[[f'{p}-fog-{t}-level' for t in (21,13) for p in ('rb','rn')]])
