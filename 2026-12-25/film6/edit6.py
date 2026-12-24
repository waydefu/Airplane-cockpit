"""The moving storyboard of version 6, without a narrator: what is seen, written and pressed, and when. Seconds of the film."""
Z=(1,.5,.5)
SHOTS=[(0,None,0,1,Z,Z),(.8,"sleep2",.3,1,Z,Z),(4.8,"dark",.4,.8,Z,Z),(9.0,"card:sleep",0,1,Z,Z),(10.6,"sleep",.3,1,Z,Z),
 (14.2,"card:wake",0,1,Z,Z),(15.7,"five:a",13.35,1,(2.2,.5,.5),(2.35,.5,.5)),(17.9,"five:a",16.5,1,Z,Z),
 (20.0,"five:a",24.55,1,Z,Z),(20.8,"five:a",25.45,1,Z,Z),(21.6,"five:a",26.35,1,Z,Z),(22.5,"five:a",27.35,1,Z,Z),
 (24.5,"five:a",33.95,1,(1.25,.18,.5),(1.3,.18,.5)),(26.2,"apu",0,1,Z,Z),
 (33.0,"card:fire",0,1,Z,Z),(34.5,"five:b",45.95,1,Z,Z),(35.9,"five:b",47.65,1,(1.3,.5,.4),(1.35,.5,.4)),(37.3,"five:b",50.95,1,Z,Z),(40.8,"five:b",54.55,1,Z,Z),
 (44.3,"push",0,1,Z,Z),(48.3,"pushup",0,1,Z,Z),(51.8,"taxi",0,1,Z,Z),(55.2,"line",0,1,Z,Z),
 (57.8,"five:b",61.7,1,(1.3,.35,.5),(1.3,.35,.5)),(58.7,"five:b",62.6,1,(1.6,.5,.75),(1.6,.5,.75)),(59.15,"five:b",63.0,1,Z,Z),
 (60.2,"hitb",0,1,Z,Z),(63.2,"hit",2.0,1,Z,Z),(64.9,"behind",0,1,Z,Z),(67.0,"engine",0,1,Z,Z),(68.9,"wheel",0,1,Z,Z),(70.4,"nose",0,1,Z,Z),(71.8,"tail",0,1,Z,Z),(73.3,"lift2",0,1,Z,Z),
 (76.4,"lift",3.0,1,Z,Z),(78.3,"climb",0,1,Z,Z),(82.0,"dawn",0,.95,Z,Z),
 (91.4,None,0,1,Z,Z),(94.0,"page",0,1,Z,Z),(101.0,"five:c",80.2,1,Z,Z),(111.4,"card1",0,1,Z,Z),(115.2,"card2",0,1,Z,Z)]
HIT=61.5;END=119.5
CARDS=[("seen",91.9,93.9),("web",96.0,100.6),("serious",107.6,110.6)]
CLICKS=[("button",16.35,1.),("button",17.25,1.),("button",18.1,1.),("rotary",20.25,1.),("rotary",21.05,1.),("rotary",21.85,1.),("button",24.8,1.),("button",25.7,1.),
 ("rotary",34.95,1.),("master",36.33,1.),("switch",58.05,1.),("switch",58.45,1.),("switch",58.85,1.),("switch",59.25,1.),("switch",59.65,1.),("button",98.7,1.)]
if __name__=="__main__":
    import os
    for i,(t,s,a,v,*_) in enumerate(SHOTS):
        e=SHOTS[i+1][0] if i+1<len(SHOTS) else END;assert e>t
        if s and os.path.isdir("clips/"+s):
            have=len(os.listdir("clips/"+s))/12;need=a+(e-t)*v
            if need>have+.09:print("SHORT",s,round(need,2),have)
    print(len(SHOTS),"shots, mean before the web page",round(91.4/sum(1 for s in SHOTS if s[0]<91.4),2))
