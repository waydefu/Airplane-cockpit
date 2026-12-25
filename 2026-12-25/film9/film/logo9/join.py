"""python3 film/logo9/join.py W IN OUT: brings the stage, the words and the card together as the clips dead, alive, last and credits, 16:9 as the film wants them."""
import os,sys
from PIL import Image,ImageFilter
W=int(sys.argv[1]);IN,OUT=sys.argv[2:4];H=W*9//16
def full(im):
    b=Image.new("RGB",(W,H));b.paste(im,(0,(H-im.height)//2));return b
for n in("dead","alive"):
    os.makedirs(f"{OUT}/{n}",exist_ok=True)
    for f in sorted(os.listdir(f"{IN}/{n}")):full(Image.open(f"{IN}/{n}/{f}").convert("RGB")).save(f"{OUT}/{n}/{f}",compress_level=1)
P=sorted(os.listdir(f"{IN}/plate"))
def plate(i):return full(Image.open(f"{IN}/plate/{P[min(i,len(P)-1)]}").convert("RGB").resize((W,round(W*.41875/2)*2),Image.BICUBIC).filter(ImageFilter.GaussianBlur(W*.022)).point(lambda q:int(q*.5)))
at=0
for n,count in(("last",139),("credits",165)):
    os.makedirs(f"{OUT}/{n}",exist_ok=True);T=sorted(os.listdir(f"{IN}/text/{n}"))
    for i in range(count):
        b=plate(at+i);t=Image.open(f"{IN}/text/{n}/{T[min(i,len(T)-1)]}").convert("RGBA");b.paste(t.convert("RGB"),(0,0),t.getchannel("A"));b.save(f"{OUT}/{n}/{i:04d}.png",compress_level=1)
    at+=count
