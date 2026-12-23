import glob,subprocess
from PIL import Image,ImageDraw,ImageFont
from multiprocessing import Pool
W="WORK/takeoff/film2/";F="/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc"
def label(im,text,at,size,anchor="lt"):
    d=ImageDraw.Draw(im,"RGBA");f=ImageFont.truetype(F,size);b=d.textbbox(at,text,font=f,anchor=anchor);p=size//3
    d.rectangle((b[0]-p,b[1]-p,b[2]+p,b[3]+p),fill=(8,18,28,190));d.text(at,text,font=f,anchor=anchor,fill=(255,255,255))
def one(a):
    n,f,t=a;im=Image.open(f).convert("RGB");w,h=im.size
    label(im,"開發中畫面，不是手機錄影",(w-14,14),19,"rt");label(im,t,(14,14),19);label(im,"機場與航廈是另一批工作的試作資料；推機車、人員、聲音與空中的地面還沒有",(14,h-14),15,"lb");im.save(W+f"cut/{n:05d}.jpg",quality=95)
if __name__=="__main__":
    import os;os.makedirs(W+"cut",exist_ok=True);jobs=[];marks=[]
    for d,t in [("push","後推與轉向（16 倍速）"),("taxi","滑行到跑道 10 並對正（16 倍速）"),("roll","起飛滾行 100 節起、抬頭、離地（原速）"),("climb","爬升（8 倍速）")]:
        marks.append((d,len(jobs)/30))
        for f in sorted(glob.glob(W+f"film/{d}/*.jpg")):jobs.append((len(jobs),f,t))
    with Pool(3) as p:p.map(one,jobs,20)
    print(marks,len(jobs)/30)
    subprocess.run(["ffmpeg","-y","-loglevel","error","-framerate","30","-i",W+"cut/%05d.jpg","-c:v","libx264","-preset","medium","-vf","crop=trunc(iw/2)*2:trunc(ih/2)*2","-crf","24","-pix_fmt","yuv420p","-movflags","+faststart","-an",W+"first-move-2.mp4"],check=True)
