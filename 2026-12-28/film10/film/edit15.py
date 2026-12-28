"""Version 10, sixth cut, directed anew: fewer and longer takes, each with its own way to move, and short ones only where they pull; every switch and every change falls on a stroke of the music (6 s) or its half.
Music: music/titan-15.wav (Scott Buckley, "Titan", CC BY 4.0; strokes 4-7 and 19-22 twice), whole, from LEAD on."""
import os,sys
FPS=30;P0=24.0;T0=50.5;LEAD=T0-13.69;T=lambda k,x=0:round(T0+6*k+(.012 if k>=8 else 0)+x,4)
HIT=T(20);AIR=round(HIT+45,3);DAWN=round(HIT+63,3);MAN=T(32);TITLE=round(MAN+13.1,3);URL=TITLE+6.7;NOTE=TITLE+12;END=round(TITLE+19.4,1)
# start, clip, second of the clip there, seconds of the dissolve out of the shot before
SHOTS=[(0,"orbit",0,0),(22.9,"card:line",0,1.05),(29,"sleep",0,1.8),(35.3,"wake",5.5,1.5),(46,"extpress",.9,.5)]
SHOTS+=[(round(T0+t,4),n,a,d) for t,n,a,d in [(-2,"power",0,.5),(6.5,"irs",0,.3),(11.65,"align",.0,.25),(16.76,"navsw",.06,.3),(18.95,"navR",1.4,0),(21.9,"navG",1.9,0),
 (24,"n_walk",.4,.5),(38,"apusw",0,.4),(43,"n_apu",.1,.5),(49.6,"unplug",.5,.4),(52.7,"beaconsw",.2,.2),(54.6,"beacon",.8,0),(57.8,"chocks",1.8,.15),(61.75,"brk",.05,.2),
 (64.2,"n_push",0,.4),(71.3,"master2",.6,.2),(73.3,"n_fan",0,.3),(82.7,"master1",0,.2),(84.9,"pushT",.05,.3),(89.2,"n_thumb",0,.5),(94.72,"flapL",.02,.08),(96.8,"flapB",.05,.2),
 (100.98,"taxisw",.0,.2),(103.5,"n_wheel",.05,.2),(106.8,"n_tele",.05,.3)]];FLY0=len(SHOTS)
FLY=[(-7.8,"x_dark",0,.6),(-4.8,"x_line",.4,.8),(3,"x_spool",.1,.3),(6,"n_go",.05,0),(9.72,"x_wheel",.1,0),(12,"x_hundred",.1,0),(13.9,"n_side",.0,0),(18,"x_low",.1,0),(20.25,"x_v1",.1,0),(21.75,"x_cap",.1,0),
 (24,"x_rot",.1,0),(26.9,"n_flyby",0,0),(33.6,"n_gear",.05,.3),(39.6,"x_climb",0,.55),(45,"n_orbit",.05,1.0),(58.5,"n_dawn",.05,.8),(63,"n_away",0,.8)]
SHOTS+=[(round(HIT+t,4),n,a,d) for t,n,a,d in FLY]
SHOTS+=[(MAN,"man",.05,.3),(TITLE-.1,"card:title",0,0)]
TW,CR,AT="site/public/audio/tower/","site/public/audio/crew/","site/public/audio/atc/"
VOICE=[(2.6,AT+"radio-check-1.mp3",6,"松山地面，DEMOAIR 320，無線電測試。"),(10.6,AT+"radio-check-2.mp3",4,"DEMOAIR 320，松山地面，清晰度 5。"),
 (43.9,TW+"pushback-1.mp3",8,"松山地面，DEMOAIR 320，88 號停機位，請求後推與開車。"),(50.0,TW+"pushback-2.mp3",5,"DEMOAIR 320，松山地面，核准後推與開車。"),(58.6,CR+"chocks-2.mp3",5,"輪擋已移開，請確認煞車已放開。"),(63.5,CR+"brakesoff-1.mp3",5,"煞車已放開。"),
 (69.4,"voice/start2.flac",5,"啟動 2 號引擎。"),(80.7,"voice/start1.flac",11.5,"啟動 1 號引擎。"),(103.9,TW+"takeoff-1.mp3",5,"DEMOAIR 320，風向 090 度，風速 4 節，跑道 10，許可起飛。"),(112.1,TW+"takeoff-2.mp3",7,"跑道 10，許可起飛，DEMOAIR 320。")]
VOICE=[(round(T0+t,3),f,d,z) for t,f,d,z in VOICE]+[(round(HIT+t,3),f,d,"") for t,f,d in [(12.15,CR+"fly-hundred.mp3",9),(20.45,CR+"fly-v1.mp3",11),(21.9,CR+"fly-rotate.mp3",9),(26.7,CR+"fly-climb.mp3",12),(28.2,CR+"fly-gear.mp3",10)]]
START={n:(t,a) for t,n,a,d in SHOTS}
on=lambda n,s:round(START[n][0]-START[n][1]+s-.01,4)          # second s of clip n in the film
CLICKS=[("button",on("wake",12),1.3),("button",on("wake",15),1.2),("button",round(T(0)-.02,4),1.3)]+[("rotary",on("irs",k),1.) for k in(1,2,3)]+[("switch",on("navsw",1.3),1.2),("button",on("apusw",1),1.2),("button",on("apusw",4),1.2),("switch",on("beaconsw",1.5),1.2),("rotary",on("brk",1.3),1.2),
 ("master",on("master2",1.3),1.3),("master",on("master1",1.3),1.3),("rotary",on("flapL",1.3),1.3),("switch",on("taxisw",1),1.1),("switch",on("taxisw",2),1.2),("switch",TITLE,1.2)]
STAMP=(P0+7.0,P0+11.2)
def end(i):return SHOTS[i+1][0]+SHOTS[i+1][3] if i+1<len(SHOTS) else END
if __name__=="__main__":
    HD=os.environ.get("HD","clips15/");bad=0
    for i,(t,n,a,d) in enumerate(SHOTS):
        if n[:5]=="card:":continue
        have=len([f for f in os.listdir(HD+n) if "_" not in f])/FPS if os.path.isdir(HD+n) else 0;need=a+end(i)-t
        if need>have+.04:bad+=1;print("SHORT",n,round(t,2),"needs",round(need,2),"has",round(have,2))
    print(len(SHOTS),"shots, short:",bad,"HIT",HIT,"MAN",MAN,"END",END)
    print("clicks on the stroke grid (3 s):",[(k,round((c-T0)/3,2)) for k,c,_ in CLICKS])
