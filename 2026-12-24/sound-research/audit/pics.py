from lib import *
from PIL import Image,ImageDraw,ImageFont
F=lambda s,b=False:ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf"%("-Bold" if b else ""),s)
SUR="#ffffff";INK="#0b0b0b";MUT="#6b6a66";GRID="#e4e3df";BLUE="#257de0";ORG="#f47230"
# 1 spectra of every sound
rows=json.load(open("raw/beds.json"));cols=5;W,H=330,190;n=len(rows);R=-(-n//cols)
im=Image.new("RGB",(cols*W+20,R*H+70),SUR);d=ImageDraw.Draw(im)
d.text((14,10),"Spectrum of every sound file and synthesised bed, as prepared for playback (1/6-octave level, dBFS)",font=F(18,True),fill=INK)
d.text((14,36),"grey zone: below 400 Hz, weak on a phone speaker. No playback gain applied. rms / level above 400 Hz in each title.",font=F(13),fill=MUT)
for k,r in enumerate(rows):
    x=load(("bed-" if r["kind"]=="bed" else "rec-")+r["name"],r["ch"]);a,b=int(r["loopStart"]*r["rate"]),int(r["loopEnd"]*r["rate"]);x=x[0][a:b] if b>a else x[0]
    f,P=whole(x,r["rate"]);X0=20+(k%cols)*W;Y0=70+(k//cols)*H;w,h=W-60,H-62;ox,oy=X0+30,Y0+26
    fx=lambda q:ox+w*np.log(q/30)/np.log(16000/30);fy=lambda v:oy+h*(-10-v)/70
    d.rectangle([ox,oy,fx(400),oy+h],fill="#efeeea")
    for v in (-20,-40,-60,-80): d.line([ox,fy(v),ox+w,fy(v)],fill=GRID);d.text((ox-28,fy(v)-7),str(v),font=F(10),fill=MUT)
    for q,t in ((100,"100"),(400,"400"),(1000,"1k"),(4000,"4k"),(10000,"10k")): d.text((fx(q)-8,oy+h+3),t,font=F(10),fill=MUT)
    pts=[]
    for c in 30*2**(np.arange(0,55)/6):
        m=(f>=c/2**(1/12))&(f<c*2**(1/12))
        if m.any() and c<min(16000,r["rate"]*.49): pts.append((fx(c),min(oy+h,max(oy,fy(float(db(P[m].sum())))))))
    d.line(pts,fill=BLUE,width=2);d.text((ox,Y0+6),f'{r["name"]}   {db(P[f>=20].sum()):.0f} / {db(P[f>=400].sum()):.0f} dB',font=F(12,True),fill=INK)
im.save("spectra-all-sounds.png")
# 2 levels at real moments
S=json.load(open("scenes-measured.json"));names=[("cold-clear","cold, clear day"),("cold-rain","cold, rain"),("external-power","external power"),("external-power-rain","external power, rain"),("yellow-pump","yellow pump + PTU"),("apu-start-10","APU start, 10 s"),("apu-running","APU running"),("packs","APU + packs"),("both-idle","both engines idle"),("both-idle-rain","both idle, rain"),("both-idle-door-L1","both idle, door L1 open"),("out-weather","OUT weather only"),("out-rain","OUT rain"),("out-gpu","OUT ground power unit"),("out-apu","OUT APU, first view"),("out-apu-tail","OUT APU, tail view"),("out-idle-outFrontLeft","OUT both idle, first view"),("out-idle-outTail","OUT both idle, tail view"),("out-idle-outEngine","OUT both idle, engine view")]
im=Image.new("RGB",(1100,len(names)*30+120),SUR);d=ImageDraw.Draw(im);fx=lambda v:270+(v+60)/50*790
d.text((14,10),"Level at real moments: everything, and only what lies above 400 Hz (dBFS, all volumes at 1)",font=F(17,True),fill=INK)
d.ellipse([270,42,282,54],fill=BLUE);d.text((288,40),"whole spectrum",font=F(13),fill=INK);d.ellipse([430,42,442,54],fill=ORG);d.text((448,40),"above 400 Hz (roughly what a phone speaker can play)",font=F(13),fill=INK)
for v in range(-60,-9,10): d.line([fx(v),66,fx(v),76+30*len(names)],fill=GRID);d.text((fx(v)-12,80+30*len(names)),str(v),font=F(12),fill=MUT)
for i,(k,t) in enumerate(names):
    y=82+30*i;a,b=S[k]["rms"],S[k]["a400"];d.text((14,y-8),t,font=F(13),fill=INK);d.line([fx(b),y,fx(a),y],fill="#c9c8c3",width=2)
    for v,c in ((b,ORG),(a,BLUE)): d.ellipse([fx(v)-6,y-6,fx(v)+6,y+6],fill=c,outline=SUR,width=1)
    d.text((fx(b)-44,y-7),f"{b:.0f}",font=F(11),fill=MUT);d.text((fx(a)+12,y-7),f"{a:.0f}",font=F(11),fill=MUT)
im.save("levels-at-moments.png")
# 3 spectrograms of the two time lines
def sg(name,events,title,out):
    x=load(name,2).mean(0);rate=24000;n=4096;w=1500;h=420;hop=(len(x)-n)//w;win=np.hanning(n);f=np.fft.rfftfreq(n,1/rate);fs=np.geomspace(40,11000,h+1);A=np.zeros((h,w))
    for i in range(w):
        p=np.abs(np.fft.rfft(x[i*hop:i*hop+n]*win))**2/(win**2).sum()/n*2
        A[:,i]=np.interp(np.sqrt(fs[1:]*fs[:-1]),f,p)
    v=np.clip((db(A)+105)/60,0,1)[::-1];lo,hi=np.array([252,252,251]),np.array([8,40,90]);mid=np.array([42,120,214]);t=v[...,None];rgb=np.where(t<.5,lo+(mid-lo)*t*2,mid+(hi-mid)*(t-.5)*2).astype(np.uint8)
    im=Image.new("RGB",(w+90,h+150),SUR);d=ImageDraw.Draw(im);im.paste(Image.fromarray(rgb),(70,90));d.text((14,8),title,font=F(17,True),fill=INK)
    fy=lambda q:90+h*(1-np.log(q/40)/np.log(11000/40))
    for q in (100,400,1000,4000,10000): d.text((14,fy(q)-7),f"{q} Hz",font=F(11),fill=MUT);d.line([64,fy(q),70,fy(q)],fill=MUT)
    d.line([70,fy(400),70+w,fy(400)],fill=ORG)
    L=len(x)/rate
    for j,(s,e) in enumerate(events): X=70+w*s/L;d.line([X,84,X,90+h],fill="#8a8984");d.text((X+3,38+15*(j%3)),e,font=F(11),fill=INK)
    for s in range(0,int(L),20): d.text((70+w*s/L-6,94+h),str(s),font=F(11),fill=MUT)
    d.text((70,115+h),"seconds. Darker = louder (60 dB range). Orange line: 400 Hz, below it a phone speaker is weak.",font=F(12),fill=MUT);im.save(out)
sg("line1",[(5,"BAT 1, 2"),(10,"EXT PWR"),(22,"APU START"),(42,"APU turns"),(88,"APU AVAIL"),(95,"APU BLEED, packs"),(112,"yellow pump, PTU"),(122,"flaps 1"),(140,"seat belts")],"Inside, clear day: cold aircraft to packs (rendered by the site's own player)","timeline-power-apu.png")
sg("line2",[(4,"ENG 2 on"),(19,"light-off 2"),(41,"packs back"),(60,"2 idle"),(75,"ENG 1 on, PTU"),(130,"1 idle"),(152,"flaps 1"),(175,"both off")],"Inside, clear day: engine start, idle, shutdown (APU runs throughout)","timeline-engines.png")
