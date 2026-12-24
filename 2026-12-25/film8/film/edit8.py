"""Trailer, version 8. Seconds of the film are seconds of the piece "Titan" (Scott Buckley, CC BY 4.0), which plays whole and without a cut.
After 13.7 quiet seconds a slow stroke comes every 6 seconds; a beat is .375 s. Pictures change on beats, and what is pressed or happens lies on beats too."""
FPS=30;S0=13.69
S=lambda k,x=0:round(S0+6*k+x,4)      # stroke k, and x seconds after it
HIT=S(16);LOGO=S(25);CARD=S(25,4.7);CRED=S(25,10.6);END=S(25,15.9)
# start, clip, second of the clip at the start, speed, seconds of the dissolve out of the shot before (0: a cut)
SHOTS=[(0,"logo:dead",.25,1,0),
 # the first call over the sleeping aircraft; the camera goes to its dark windows and is inside; the second call; battery 1 on the first stroke
 (1.6,"sleep",0,1,1.4),(7.6-.5,"wake",-.5+0,1,1.1),
 (S(0,3),"ext",.375,1,0),(S(1),"screens",0,1,0),(S(1,1.5),"pfdon",0,1,0),(S(1,3),"irs",0,1,0),
 (S(2),"pfd","ATT",1,0),(S(2,3),"navsw",0,1,0),(S(2,4.5),"nav",.25,1,0),
 (S(3),"apusw",0,1,0),(S(3,3),"apuA",0,1,0),(S(4),"apuB",0,1,0),(S(4,3.75),"apuC",0,1,0),
 (S(5),"pumps",0,1,0),(S(5,3),"extoff",0,1,0),(S(5,4.5),"cable",0,1,0),
 (S(6),"door",0,1,0),(S(6,3),"beaconsw",0,1,0),(S(6,4.5),"beacon",.25,1,0),
 (S(7),"couple",0,1,0),(S(7,3.75),"pushB",0,1,0),
 (S(8),"pushA",0,1,0),(S(8,3),"mode",0,1,0),(S(8,4.5),"master2",0,1,0),
 (S(9),"n2",0,1,0),(S(9,2.25),"fan",.2,1,0),(S(10),"pylon",0,1,0),(S(10,2.25),"hot",0,1,0),(S(10,4.5),"master1",0,1,0),
 (S(11),"n21",0,1,0),(S(11,1.5),"pushC",0,1,0),(S(11,3.75),"leave",.6,1,0),
 (S(12),"flapsw",0,1,0),(S(12,1.5),"flaps",0,1,0),(S(12,4.5),"taxisw",0,1,0),
 (S(13),"go",0,1,0),(S(13,2.25),"taxi",0,1,0),(S(14),"captaxi",0,1,0),(S(14,3),"hold",0,1,0),
 (S(15),"capline",0,1,0),(S(15,3),"lampsw",0,1,0),(S(15,4.5),"line",4.5,1,0),
 (HIT,"line",6.0,1,0),(S(16,2.25),"behind",0,1,0),(S(16,3.75),"caplit",0,1,0),
 (S(17),"ewd",0,1,0),(S(17,1.5),"engine",0,1,0),(S(17,3),"cap",0,1,0),(S(17,4.5),"wheel",0,1,0),
 (S(18),"nose",.1,1,0),(S(18,.75),"skim",0,1,0),(S(18,1.5),"fin",0,1,0),(S(18,2.25),"engine",1.4,1,0),(S(18,3),"top",0,1,0),(S(18,3.75),"tail",0,1,0),(S(18,4.5),"pfd100","H100",1,0),
 (S(19),"cap",1.5,1,0),(S(19,.75),"nose",1.0,1,0),(S(19,1.5),"skim",.8,1,0),(S(19,1.875),"tail",.9,1,0),(S(19,2.25),"wheel",1.5,1,0),(S(19,2.625),"fin",.9,1,0),
 (S(19,3),"v1","V1",1,0),(S(19,4.5),"engine",.3,1,0),(S(19,4.6875),"skim",1.3,1,0),(S(19,4.875),"top",.9,1,0),(S(19,5.0625),"wheel",.2,1,0),(S(19,5.25),"caproll",0,1,0),
 (S(20),"noseup",0,1,0),(S(20,3),"capup",0,1,0),(S(21),"lift",2.6,1,0),(S(21,3),"retract",.2,1,0),
 (S(22),"climb",0,1,0),(S(22,3),"dawn",0,1,0),(S(23,3),"face",0,1,.75),
 (LOGO,"logo:alive",0,1,0),(CARD,"logo:last",0,1,0),(CRED,"logo:credits",0,1,0)]
ALIAS={"pfd100":"pfdroll","caproll":"cap2"}
MARK={"ATT":0.1,"H100":0.0,"V1":0.15}   # measured on the clips: attitude at frame 48, 100 knots at 0, V1 at 14
# who speaks: start, line, loudness in dB against the usual
VOICE=[(2.9,"call1",0),(9.5,"call2",0),(S(0,4.1),"awake",2),(S(5,4.6),"request",3),(S(6,2.2),"approved",3),(S(7,-.45),"ready",4),
 (S(8,3.1),"start2",4),(S(10,4.45),"start1",5),(S(11,3.9),"both",3),(S(12,.15),"taxi",3.5),(S(12,4.45),"taxirb",3),(S(14,.6),"lineup",3),(S(14,4.75),"cleared",2),(S(15,3.75),"roger",3),
 (S(18,4.6),"hundred",8),(S(19,3.15),"v1",7),(S(19,5.3),"rotate",9),(S(21,.6),"positive",8),(S(21,2.1),"gear",8),(S(22,.9),"bye",2)]
STAMP=[(2.9,7.0,"台北松山 88 號停機位．全機斷電","04:48"),(S(15,.1),S(15,2.9),"台北松山．跑道 10","05:15")]
B=lambda t:t-.02
CLICKS=[("master",.53,.8),("switch",1.35,.7),("button",B(S0),1.3),("button",B(S(0,1.5)),1.1),("button",B(S(0,3.375)),1.2)]+[("rotary",B(S(1,3.75+.75*i)),1.) for i in range(3)]+[("switch",B(S(2,3.75)),1.1),
 ("button",B(S(3,.75)),1.1),("button",B(S(3,2.25)),1.1)]+[("button",B(S(5,.375*i)),.85) for i in range(1,7)]+[("button",B(S(5,3.75)),1.1),("switch",B(S(6,3.75)),1.1),
 ("rotary",B(S(8,3.75)),1.),("master",B(S(8,5.25)),1.2),("master",B(S(10,5.25)),1.2),("switch",B(S(12,.75)),1.2),("switch",B(S(12,4.875)),1.),("switch",B(S(12,5.25)),1.),
 ("switch",B(S(15,3.375)),1.),("switch",B(S(15,3.75)),1.),("switch",B(S(15,3.8)),1.),("switch",B(S(15,4.125)),1.1),("master",LOGO+.02,1.)]
def src(name):return ALIAS.get(name,name)
def start(a):return MARK[a] if isinstance(a,str) else a
if __name__=="__main__":
    import os
    bad=0
    for i,(t,s,a,v,d) in enumerate(SHOTS):
        e=(SHOTS[i+1][0]+SHOTS[i+1][4]) if i+1<len(SHOTS) else END;assert e>t,(t,e)
        if ":" in s:continue
        p="hd/"+src(s);have=len(os.listdir(p))/FPS if os.path.isdir(p) else 0;need=start(a)+(e-t)*v
        if need>have+.034:bad+=1;print("SHORT",s,round(t,2),"needs",round(need,2),"has",round(have,2))
    L=[b[0]-a[0] for a,b in zip(SHOTS,SHOTS[1:])];print(len(SHOTS),"shots, shortest",round(min(L),3),"HIT",HIT,"LOGO",LOGO,"END",END,"short:",bad)
