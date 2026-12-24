"""Trailer, version 7. The story is told by the radio and by the procedure in its real order; no card explains anything. Seconds of the film."""
Z=(1,.5,.5)
O=-1.0        # the piece "Titan" would have begun here; its slow strokes come at 13.7, 19.7 ... of the piece
S0=12.7       # its first stroke: the first battery
HIT=S0+43.75  # all lamps
LOGO=HIT+25.9;END=LOGO+23.6
T=lambda x:round(S0+x,4);G=lambda k:round(HIT+k*.1875,4);N=lambda x:round(LOGO+x,4)
SHOTS=[(0,"logo:dead",.25,1,Z,Z),
 (2.3,"sleep",0,1,Z,(1.03,.5,.5)),(6.9,"dark",.4,.8,Z,Z),(9.3,"sleep2",1.0,1,Z,Z),(11.8,None,0,1,Z,Z),
 # battery, external power, inertial systems, the attitude comes, navigation lights
 (T(0),"five:a",14.0,1,(1.5,.5,.5),(1.6,.5,.5)),(T(1.2),"five:a",16.5,1,Z,Z),(T(2.6),"five:a",20.8,1,Z,Z),
 (T(3.8),"five:a",24.55,1,Z,Z),(T(4.3),"five:a",25.45,1,Z,Z),(T(4.8),"five:a",26.35,1,Z,Z),(T(5.3),"five:a",27.5,.83,Z,(1.06,.5,.5)),
 (T(7.0),"five:n",29.9,1,(1.35,.4,.35),(1.4,.4,.35)),(T(7.8),"five:n",31.12,1,Z,Z),
 # APU, fuel pumps
 (T(9.1),"five:a",33.88,.59,(1.25,.18,.5),(1.3,.18,.5)),(T(12.0),"apu",0,1,Z,Z),(T(16.5),"five:p",38.3,1,Z,Z),
 # the ground crew, beacon, push-back
 (T(18.0),"five:p",40.2,1,Z,(1.05,.55,.5)),(T(19.5),"five:p",41.95,1,(1.3,.4,.35),(1.35,.4,.35)),(T(20.3),"five:p",42.9,1,Z,Z),(T(21.5),"pushup",0,1,Z,Z),
 # engine 2, engine 1
 (T(24.0),"five:b",45.95,1,Z,Z),(T(24.9),"five:b",47.65,1,(1.3,.5,.4),(1.35,.5,.4)),(T(25.8),"five:b",49.6,1,Z,(1.05,.5,.5)),(T(26.8),"five:b",51.35,1,Z,Z),
 (T(30.0),"five:b",54.55,1,Z,Z),(T(32.6),"five:m",58.45,1,(1.3,.5,.78),(1.35,.5,.78)),
 # taxi, runway 10
 (T(33.6),"taxi",0,1,Z,Z),(T(37.5),"capline",0,1,Z,Z),(T(39.4),"line7",0,1,Z,Z),
 (T(42.0),"hit7",0,1,Z,Z),
 (HIT,"hit7",1.8,1,Z,Z),(G(8),"behind",0,1,Z,Z),(G(16),"ewd",0,1,Z,Z),(G(20),"engine",0,1,Z,Z),(G(24),"cap7",0,1,Z,Z),
 (G(32),"pfd7",0,1,(1.25,.3,.6),(1.3,.3,.6)),(G(38),"fin",0,1,Z,Z),(G(42),"skim",0,1,Z,Z),(G(46),"top",0,1,Z,Z),(G(50),"nose",.2,1,Z,Z),(G(52),"tail",0,1,Z,Z),(G(54),"wheel",.3,1,Z,Z),
 (G(56),"v17",.1,1,(1.35,.27,.6),(1.4,.27,.6)),(G(59),"skim",.8,1,Z,Z),(G(60),"engine",1.2,1,Z,Z),(G(61),"top",.9,1,(1.6,.4,.5),(1.6,.4,.5)),(G(62),"fin",.8,1,(1.3,.5,.7),(1.3,.5,.7)),(G(63),"wheel",1.4,1,Z,Z),
 (G(64),"capup7",0,1,Z,Z),(G(72),"noseup",.1,1,Z,Z),(G(80),"retract",.2,1,Z,Z),(G(90),"lift",2.8,1,Z,Z),
 (G(96),"dawn",0,.95,Z,Z),(HIT+24.0,None,0,1,Z,Z),
 (LOGO,"logo:alive",0,1,Z,Z),(N(4.7),None,0,1,Z,Z),(N(5.2),"five:c",80.2,1.15,Z,Z),(N(13.4),None,0,1,Z,Z),
 (N(13.8),"logo:last",0,1,Z,Z),(N(19.6),"logo:credits",0,1,Z,Z)]
# who speaks: start, line, loudness in dB against the usual
VOICE=[(3.1,"call1",0),(9.7,"call2",0),(T(6.15),"awake",3),(T(14.75),"request",6),(T(18.05),"approved",3),(T(33.65),"taxi",1),(T(37.65),"cleared",1),(T(42.4),"roger",1),
 (G(33),"hundred",6),(G(56),"v1",6),(G(64),"rotate",7),(G(76),"positive",6),(G(81.5),"gear",7),(HIT+20.3,"bye",2)]
STAMP=[(2.8,6.5,"台北松山 88 號停機位．全機斷電","04:48"),(T(37.8),T(41.0),"跑道 10．兩具引擎運轉","05:15")]
CLICKS=[("master",.53,.8),("switch",1.35,.7),("button",S0-.02,1.1),("button",T(.9),1.),("button",T(1.4),1.),("rotary",T(4.05),1.),("rotary",T(4.55),1.),("rotary",T(5.05),1.),("switch",T(7.3),1.1),
 ("button",T(9.73),1.1),("button",T(11.25),1.1)]+[("button",T(16.75+.25*k),.8) for k in range(5)]+[("switch",T(19.9),1.1),("rotary",T(24.45),1.),("master",T(25.33),1.2),("master",T(33.03),1.2),
 ("switch",HIT-.62,1.),("switch",HIT-.42,1.),("switch",HIT-.22,1.),("master",LOGO+.02,1.2),("button",N(17.25),1.1)]
if __name__=="__main__":
    import os,json
    LEN={"a":(13,36),"b":(45,65),"c":(78.5,91.7),"n":(28.9,32.4),"p":(38.3,44.2),"m":(58.0,59.95)}
    CUTS=[(23,24),(32.45,33.8),(35.6,36.1),(44.1,45.5)]
    for i,(t,s,a,v,*_) in enumerate(SHOTS):
        e=SHOTS[i+1][0] if i+1<len(SHOTS) else END;assert e>t,(t,e)
        if s and s.startswith("five"):
            lo,hi=LEN[s[-1]];b=a+(e-t)*v;assert lo<=a and b<=hi+.02,(s,a,b);assert not any(a<q-.01 and b>p+.01 for p,q in CUTS),("over a cut",s,a,b)
        elif s and ":" not in s:
            r=os.path.realpath("clips/"+s);fps=24 if "clips7" in r or "/new/" in r else 12;have=len(os.listdir(r))/fps;need=a+(e-t)*v
            if need>have+.06:print("SHORT",s,t,round(need,2),round(have,2))
    L=[b[0]-a[0] for a,b in zip(SHOTS,SHOTS[1:])];print(len(SHOTS),"shots; mean before the name",round(LOGO/sum(1 for s in SHOTS if s[0]<LOGO),2),"shortest",round(min(L),2),"HIT",HIT,"LOGO",LOGO,"END",END)
