"""Trailer, version 9: with the whole work of the ground crew and every lamp in its turn. Seconds of the film are seconds of music/titan-long.wav: "Titan"
(Scott Buckley, CC BY 4.0) with its strokes 4 to 7 played twice. After 13.7 quiet seconds a slow stroke comes every 6 seconds; a beat is .375 s."""
import os
FPS=30;S0=13.69;MORE=.012              # the second half comes that much later than the grid
S=lambda k,x=0:round(S0+6*k+(MORE if k>=8 else 0)+x,4)      # stroke k, and x seconds after it
HIT=S(20);POWER=S(1);LOGO=S(29);CARD=S(30);TITLE=.5;DARK=3.5;CRED=S(29,10.6);END=S(29,15.9)
# start, clip, second of the clip at the start, speed, seconds of the dissolve out of the shot before (0: a cut)
SHOTS=[(0,"logo:dead",0,1,0),      # black; at TITLE a breaker falls and the lamps strike the name; at DARK they go out
 # the first call over the sleeping aircraft; the camera goes to its dark windows and is inside; the second call; battery 1 on the first stroke
 (3.4,"sleep",1.0,1,1.0),(7.6-.5,"wake",-.5+0,1,1.1),
 # ground power: the cabin lights up behind its windows, then the displays
 (S(0,3),"extpress",0,1,0),(POWER-.75,"power",.05,1,0),(S(1,3),"pfdark",.15,1,0),(S(1,4.5),"irs",0,1,0),
 # the captain's display from all red to all there
 (S(2,1.5),"align",0,1,0),(S(3),"navsw",0,1,0),
 # dark, then the red one; dark, then the green one
 (S(3,1.125),"navR",.0,1,0),(S(3,2.625),"navG",.225,1,0),
 # the stand: stairs, meals, bags, fuel; then it empties
 (S(3,4.125),"arrive",0,1,0),(S(4),"cater",0,1,0),(S(4,1.5),"bags",0,1,0),(S(4,3),"belt",0,1,0),(S(4,4.5),"fuel",0,1,0),
 (S(5),"board",.2,1,0),(S(5,2.25),"boardtop",.3,1,0),(S(5,3.75),"door",.9,1,0),(S(5,4.875),"away",0,1,0),
 (S(6,.75),"apusw",0,1,0),(S(6,3.75),"apuA",0,1,0),(S(7),"apuB",0,1,0),(S(7,3),"pumps",0,1,0),
 # in the order of the site since #101: the tractor is on the aircraft, then the clearance; all clear, then the beacon; the chocks, then the brake, then the push
 (S(8),"extoff",0,1,0),(S(8,1.5),"cable",0,1,0),(S(8,3),"signs",0,1,0),(S(8,4.5),"bar",.9,1,0),
 (S(9),"tractor",0,1,0),(S(9,1.5),"pin",.55,1,0),(S(9,3),"wands",0,1,0),
 (S(10),"clear",.1,1,0),(S(10,3),"beaconsw",0,1,0),(S(10,4.5),"beacon",.9,1,0),
 (S(11),"chocks",2.6,1,0),(S(11,3),"brk",0,1,0),(S(11,4.875),"pushB",0,1,0),
 (S(12),"pushA",0,1,0),(S(12,1.5),"tip",0,1,0),(S(12,3),"mode",0,1,0),(S(12,4.5),"master2",0,1,0),
 (S(13),"n2",0,1,0),(S(13,2.25),"fan",.2,1,0),(S(14),"pylon",0,1,0),(S(14,2.25),"hot",0,1,0),(S(14,4.5),"master1",0,1,0),
 (S(15),"n21",0,1,0),(S(15,1.5),"pushC",0,1,0),(S(15,3.75),"unhook",.3,1,0),
 # off the bar; he shows the pin and that all is clear, and leaves; only then the lamps in front come on
 (S(16),"thumb",.3,1,0),(S(16,3),"flapsw",0,1,0),(S(16,4.5),"flaps",0,1,0),
 (S(17),"walkoff",1.2,1,0),(S(17,2.25),"taxisw",0,1,0),(S(17,3.75),"litgo",0,1,0),
 (S(18),"taxi",0,1,0),(S(18,2.25),"hold",0,1,0),(S(18,4.5),"strobesw",0,1,0),
 (S(19),"capline",0,1,0),(S(19,3),"line",3.4,1,0),(S(19,4.5),"lampsw",0,1,0),
 # half a second of darkness, the stroke, and then nothing but the lamps for four and a half
 (HIT-.5,"line",5.5,1,0),(S(20,4.5),"n1up",0,1,0),
 (S(21,1.5),"engine",0,1,0),(S(21,3),"cap",0,1,0),(S(21,4.5),"wheel",0,1,0),
 (S(22),"nose",.1,1,0),(S(22,.75),"skim",0,1,0),(S(22,1.5),"fin",0,1,0),(S(22,2.25),"engine",1.4,1,0),(S(22,3),"top",0,1,0),(S(22,3.75),"tail",0,1,0),(S(22,4.5),"pfd100","H100",1,0),
 (S(23),"cap",1.5,1,0),(S(23,.75),"nose",1.0,1,0),(S(23,1.5),"skim",.8,1,0),(S(23,1.875),"tail",.9,1,0),(S(23,2.25),"wheel",1.5,1,0),(S(23,2.625),"fin",.9,1,0),
 (S(23,3),"v1","V1",1,0),(S(23,4.5),"engine",.3,1,0),(S(23,4.6875),"skim",1.3,1,0),(S(23,4.875),"top",.9,1,0),(S(23,5.0625),"wheel",.2,1,0),(S(23,5.25),"caproll",0,1,0),
 (S(24),"noseup",0,1,0),(S(24,3),"capup",0,1,0),(S(25),"lift",2.6,1,0),(S(25,3),"retract",.2,1,0),
 (S(26),"climb",0,1,0),(S(26,3),"dawn",0,1,0),(S(27,3),"face",0,1,.75),
 (LOGO-.45,"logo:alive",0,1,0),(CARD,"logo:last",0,1,.5),(CRED,"logo:credits",0,1,.35)]
ALIAS={"pfd100":"pfdroll","caproll":"cap2"}
MARK={"ATT":1.65,"H100":0.0,"V1":0.15}   # measured on the clips: attitude at frame 48 (before it the screen is red, as on the aircraft; the film shows it only when it works), 100 knots at 0, V1 at 14
# who speaks: start, line, loudness in dB against the usual
VOICE=[(2.9,"call1",0),(S(0,1.72),"call2",0),(S(1,1.5),"awake",8),(S(9,1.6),"request",4),(S(9,4.9),"approved",3),(S(10,1.85),"allclear",4),(S(11,.85),"chocksoff",4),(S(11,3.98),"released",3),
 (S(12,3.1),"start2",4),(S(14,4.45),"start1",6),(S(15,3.9),"both",6),(S(17,.15),"taxi",7),(S(17,3.95),"taxirb",6),(S(18,3.2),"cleared",5),(S(19,1.4),"roger",3),
 (S(22,4.6),"hundred",11),(S(23,3.15),"v1",10),(S(23,5.3),"rotate",12),(S(25,.6),"positive",13),(S(25,2.1),"gear",13),(S(26,.9),"bye",7)]
EN=os.environ.get("FILM")=="en"             # the English film: FILM=en
STAMP=[(4.3,7.4,"Taipei Songshan, stand 88. All power off." if EN else "台北松山 88 號停機位．全機斷電","04:27"),(S(19,.1),S(19,2.9),"Taipei Songshan, runway 10" if EN else "台北松山．跑道 10","")]
B=lambda t:t-.02
CLICKS=[("button",B(S0),1.3),("button",B(S(0,1.5)),1.1),("button",B(S(0,5.7)),1.2),("master",S(1,3.45),1.2)]+[("rotary",B(S(1,5.25+.75*i)),1.) for i in range(3)]+[("switch",B(S(3,.75)),1.1),
 ("button",B(S(6,1.5)),1.1),("button",B(S(6,3)),1.1)]+[("button",B(S(7,3+.375*i)),.85) for i in range(1,7)]+[("button",B(S(8,.75)),1.1),("switch",B(S(8,3.375)),1.),("switch",B(S(8,3.75)),1.),("switch",B(S(8,4.125)),1.),("switch",B(S(10,3.75)),1.1),("rotary",B(S(11,3.75)),1.1),
 ("rotary",B(S(12,3.75)),1.),("master",B(S(12,5.25)),1.2),("master",B(S(14,5.25)),1.2),("switch",B(S(16,3.75)),1.2),("switch",B(S(17,2.625)),1.),("switch",B(S(17,3)),1.),
 ("switch",B(S(18,5.25)),1.),("switch",B(S(19,4.875)),1.),("switch",B(S(19,5.25)),1.),("switch",B(S(19,5.625)),1.1),("switch",LOGO-.07,1.2),("button",B(LOGO+3),1.1),("button",B(LOGO+3.375),1.1),("button",B(LOGO+3.75),1.)]
def src(name):return ALIAS.get(name,name)
def start(a):return MARK[a] if isinstance(a,str) else a
if __name__=="__main__":
    bad=0
    for i,(t,s,a,v,d) in enumerate(SHOTS):
        e=(SHOTS[i+1][0]+SHOTS[i+1][4]) if i+1<len(SHOTS) else END;assert e>t,(t,e)
        if ":" in s:continue
        p=os.environ.get("HD","hd/")+src(s);have=len(os.listdir(p))/FPS if os.path.isdir(p) else 0;need=start(a)+(e-t)*v
        if need>have+.034:bad+=1;print("SHORT",s,round(t,2),"needs",round(need,2),"has",round(have,2))
    L=[b[0]-a[0] for a,b in zip(SHOTS,SHOTS[1:])];print(len(SHOTS),"shots, shortest",round(min(L),3),"HIT",HIT,"LOGO",LOGO,"END",END,"short:",bad)
