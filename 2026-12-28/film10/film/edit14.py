"""Version 10, the whole film, fourth cut: the night before (day, dusk, rain and stars over the sleeping aircraft), then the ceremony, the flight in the first sun, and the man on the ground.
Music: music/titan-full.wav (Scott Buckley, "Titan", CC BY 4.0; its strokes 4-7, 11-14 and 19-22 twice), whole, from LEAD on: strokes T(k)=LEAD+13.69+6k. Before it only rain, wind and the room. The take-off is edit10.py, relative to the stroke on which the lamps come on."""
import os,sys
sys.path.insert(0,"film");import edit10
FPS=30;P0=44.1;LEAD=P0+24;T=lambda k,x=0:round(LEAD+13.69+6*k+(.012 if k>=8 else 0)+(.024 if k>=19 else 0)+x,4)
HIT=T(24);AIR=round(HIT+41.25,3);DAWN=round(HIT+65.65,3);MAN=T(37);TITLE=round(MAN+18.5,3);URL=TITLE+6.7;NOTE=TITLE+12;END=round(TITLE+19.4,1)
# start, clip, second of the clip there, seconds of the dissolve out of the shot before
NIGHT=[(0,"dayO",0,0),(6.8,"duskO",0,2.5),(18.4,"rainO",0,2.3),(27.2,"wetO",.1,1),(32.2,"dropO",.03,1),(37.4,"starO",0,1.5)]   # orbit.mjs: one full circle, t of the clips is t of the film
STORY=[(0,"card:line",0,1.2),(5.0,"sleep",0,1.8),(14.0,"wake",0,1.8),(31.6,"extpress",.07,.6),(35.7,"power",0,.6),(43.95,"irs",0,.5),(48.7,"align",0,.5),
 (54.39,"navsw",.06,.4),(57.39,"navR",.05,0),(61.69,"navG",.6,0),(65.69,"navW",.05,.5),(71.2,"arrive",.1,.6),(76.9,"bags",0,.4),(81.2,"boardtop",.1,.5),
 (84.7,"apusw",.06,.4),(90.1,"exhV",.05,.5),(93.4,"exhB",1.6,.7),(96.5,"unplug",.5,.5),(99.9,"beaconsw",.06,.3),(102.7,"beacon",.05,0),(106.45,"chocks",1.9,.4),(110.5,"brk",.06,.3),(113.5,"pushB",0,.4),
 (120.1,"master2",.05,.3),(123.0,"x_start",.1,.3),(130.2,"hotB",.05,.5),(135.7,"master1",.05,.3),(138.5,"pushT",.05,.4),(144.0,"thumb",.2,.5),(148.8,"flapL",.05,.4),(151.7,"flapB",.05,.3),(157.2,"glass",.05,.5),(161.7,"taxisw",.06,.3),(164.9,"taxi",.1,.4)]
SHOTS=NIGHT+[(round(P0+t,4),n,a,d) for t,n,a,d in STORY];FLY0=len(SHOTS)
SHOTS+=[(round(HIT+t,4),n,a,d if i else .9) for i,(t,n,a,d) in enumerate(edit10.SHOTS)]
SHOTS+=[(AIR,"x_airA",.05,1.2),(AIR+6.1,"x_airB",.05,1.2),(AIR+12.1,"x_airC",.05,1.2),(AIR+18.7,"x_airD",.05,1.0),(DAWN,"x_dawnB",0,1.2),(MAN,"man",.05,.3),(TITLE-.1,"card:title",0,0)]
TW,CR,AT="site/public/audio/tower/","site/public/audio/crew/","site/public/audio/atc/"
VOICE=[(40.3,AT+"radio-check-1.mp3",4,"松山地面，DEMOAIR 320，無線電測試。"),(48.6,AT+"radio-check-2.mp3",4,"DEMOAIR 320，松山地面，清晰度 5。"),
 (91.2,TW+"pushback-1.mp3",8,"松山地面，DEMOAIR 320，88 號停機位，請求後推與開車。"),(97.2,TW+"pushback-2.mp3",5,"DEMOAIR 320，松山地面，核准後推與開車。"),(107.2,CR+"chocks-2.mp3",5,"輪擋已移開，請確認煞車已放開。"),(112.3,CR+"brakesoff-1.mp3",5,"煞車已放開。"),
 (118.2,"voice/start2.flac",5,"啟動 2 號引擎。"),(133.6,"voice/start1.flac",8,"啟動 1 號引擎。")]
VOICE=[(round(P0+t,3),f,d,z) for t,f,d,z in VOICE]+[(round(HIT-15.9,3),TW+"takeoff-1.mp3",5,"DEMOAIR 320，風向 090 度，風速 4 節，跑道 10，許可起飛。")]
VOICE+=[(round(HIT+t,3),f,d+(3 if t>0 else 0),z) for t,f,d,z in edit10.VOICE]
START={n:(t,a) for t,n,a,d in SHOTS}
on=lambda n,s:round(START[n][0]-START[n][1]+s-.01,4)          # second s of clip n in the film
CLICKS=[("button",on("wake",12),1.3),("button",on("wake",15),1.2),("button",round(T(0)-.02,4),1.3)]+[("rotary",on("irs",k),1.) for k in(1,2,3)]+[("switch",on("navsw",1.3),1.2),("button",on("apusw",1),1.2),("button",on("apusw",4),1.2),("switch",on("beaconsw",1.5),1.2),("rotary",on("brk",1.3),1.2),
 ("master",on("master2",1.3),1.3),("master",on("master1",1.3),1.3),("rotary",on("flapL",1.3),1.3),("switch",on("taxisw",1),1.1),("switch",on("taxisw",2),1.2),("switch",TITLE,1.2)]
STAMP=(P0+7.4,P0+12.2)
def end(i):return SHOTS[i+1][0]+SHOTS[i+1][3] if i+1<len(SHOTS) else END
if __name__=="__main__":
    HD=os.environ.get("HD","clips13/");bad=0
    for i,(t,n,a,d) in enumerate(SHOTS):
        if n[:5]=="card:":continue
        have=len(os.listdir(HD+n))/FPS if os.path.isdir(HD+n) else 0;need=a+end(i)-t
        if need>have+.04:bad+=1;print("SHORT",n,round(t,2),"needs",round(need,2),"has",round(have,2))
    print(len(SHOTS),"shots, short:",bad,"HIT",HIT,"MAN",MAN,"END",END);print("last shot before HIT",[(s[1],s[0]) for s in SHOTS[FLY0-2:FLY0+3]])
