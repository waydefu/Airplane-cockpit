"""The machines before the take-off: for every place what is heard there, from the recordings of the site -> plan/sfx.json, plan/levels.json"""
import sys,json;sys.path.insert(0,"film");from edit15 import *
IN,OUT=.15,.25
air=dict(aircond=(.18,.18));apuIn=dict(aircond=(.18,.18),shaft=(.12,.12),burner=(.14,.14),deep=(.08,.08));stand=dict(wind=(.3,.3),gpu=(.55,.55));beside=dict(wind=(.27,.27),shaft=(.33,.33),burner=(.38,.38),deep=(.1,.1))
engIn=lambda a,b:dict(aircond=(.14,.14),shaft=(.07,.07),burner=(.08,.08),deep=(.07,.08),startAir=(a,b))
idle=lambda k:dict(wind=(.2,.2),shaft=(.35*k,.35*k),burner=(.65*k,.65*k),deep=(.55*k,.55*k),fan=(.38*k,.38*k),engineOutside=(.32*k,.32*k),road=(.1,.1))
P=dict(sleep=(-31,dict(wind=(.25,.35))),wake=(-35,dict(wind=(.14,.06))),extpress=(-37,dict(wind=(.07,.07))),power=(-28,dict(aircond=(.05,.22))),pfdark=(-32,air),irs=(-32,air),align=(-32,air),navsw=(-31,air),
 navR=(-25,stand),navG=(-25,stand),arrive=(-24,stand),cater=(-24,stand),bags=(-24,stand),fuel=(-24,stand),boardtop=(-25,stand),apusw=(-29,dict(aircond=(.17,.17),apuMotor=(.0,.14))),
 apuA=(-14,dict(apuMotor=(.65,.7),shaft=(.12,.8),burner=(.2,1.2),deep=(.1,.3),wind=(.2,.2))),apuB=(-10,dict(apuMotor=(.5,.02),shaft=(.9,1.25),burner=(1.4,2.),deep=(.4,.5))),
 bar=(-22,beside),orbit=(-31,dict(wind=(.2,.3))),orbitR=(-24,dict(wind=(.25,.25),rain=(.3,.8))),orbitR2=(-27,dict(wind=(.26,.22),rain=(.2,.45))),orbitR3=(-30.5,dict(wind=(.28,.18),rain=(.1,.2))),orbitN=(-33,dict(wind=(.3,.15))),n_walk=(-22,stand),
 n_apu=(-10,dict(apuMotor=(.4,.05),shaft=(.3,1.2),burner=(.5,2.),deep=(.2,.5),wind=(.2,.1))),n_push=(-20,{**beside,"road":(.15,.15)}),
 n_fan=(-9.5,dict(shaft=(.3,.6),burner=(.2,.95),deep=(.2,1.),startAir=(.7,.8),growl=(.15,.9),fan=(.05,.65),engineOutside=(.02,.15))),n_thumb=(-15,idle(1)),n_wheel=(-14,{**idle(1.05),"road":(.35,.35)}),n_tele=(-17,idle(.9)),unplug=(-21,beside),exhV=(-12,dict(apuMotor=(.3,.25),shaft=(.15,.8),burner=(.2,1.4),deep=(.1,.35),wind=(.2,.1))),exhB=(-9.5,dict(apuMotor=(.2,.02),shaft=(.8,1.2),burner=(1.4,2.),deep=(.35,.5),wind=(.1,.1))),pin=(-23,beside),clear=(-23,beside),beacon=(-23,beside),chocks=(-23,beside),brk=(-28,apuIn),pushB=(-22,{**beside,"road":(.1,.1)}),
 beaconsw=(-28,apuIn),man=(-33,dict(wind=(.3,.4))),
 **{"card:line":(-36,dict(wind=(.15,.15)))},dayO=(-31,dict(wind=(.2,.3))),duskO=(-32,dict(wind=(.3,.25))),rainO=(-24,dict(wind=(.25,.25),rain=(.3,.8))),wetO=(-22,dict(wind=(.2,.2),rain=(.8,.8))),dropO=(-24,dict(wind=(.05,.05),rain=(.8,.6))),starO=(-34,dict(wind=(.2,.15),rain=(.05,.0))),
 hotB=(-13,dict(burner=(1.5,1.3),deep=(1.4,1.2),shaft=(.5,.5),fan=(.25,.3),engineOutside=(.3,.3))),pushT=(-16,idle(.9)),flapL=(-25,dict(aircond=(.12,.12),shaft=(.06,.06),burner=(.07,.07),deep=(.08,.08))),flapB=(-14.5,idle(1.05)),glass=(-17,idle(.9)),
 navW=(-25,stand),apuL=(-12,dict(apuMotor=(.3,.3),shaft=(.15,1.1),burner=(.2,1.8),deep=(.1,.45),wind=(.2,.1))),
 master2=(-28,engIn(.0,.1)),n2=(-25,engIn(.12,.25)),x_start=(-10,dict(shaft=(.3,.6),burner=(.2,.95),deep=(.2,1.),startAir=(.7,.8),growl=(.15,.9),fan=(.05,.65),engineOutside=(.02,.15))),pushA=(-13,dict(burner=(1.2,1.),deep=(1.2,1.),shaft=(.5,.5),fan=(.5,.5),engineOutside=(.3,.3),startAir=(.3,.05))),
 master1=(-26,engIn(.0,.12)),n21=(-25,engIn(.15,.15)),thumb=(-15,idle(1)),taxisw=(-25,dict(aircond=(.12,.12),shaft=(.06,.06),burner=(.07,.07),deep=(.08,.08))),litgo=(-15.5,idle(1)),taxi=(-15,idle(1.1)),hold=(-17,idle(.9)))
APU=on("apusw",4);X=START["n_fan"][0]+.6;X1=START["master1"][0]
RATE=dict(apuMotor=[(APU,.5),(APU+5,1.1)],shaft=[(APU,.3),(APU+4,1.),(APU+6,1.9),(X-.03,1.9),(X,.3),(X+5,.75),(X+7.5,1)],burner=[(APU,.7),(APU+5,1.05),(X-.03,1.05),(X,.62),(X+5,.9),(X+7.5,1)],
 deep=[(APU,.9),(START["beacon"][0],.7),(X+4,1)],startAir=[(on("master2",1.3),.7),(X+3,1),(X1+1.2,1),(X1+1.3,.7),(X1+4,1)],fan=[(X,.3),(X+5,.9),(X+7.5,1)],engineOutside=[(X,.75),(X+5,1)])
WIDE=dict(gpu=.2,apuMotor=.2,shaft=.3,burner=.45,deep=.3,startAir=.25,growl=.2,fan=.3,engineOutside=.2)
seg=[(SHOTS[i][0],SHOTS[i+1][0],SHOTS[i][1]) for i in range(FLY0)]+[(MAN,TITLE,'man')];tracks={}
seg[0:1]=[(.3,11.0,"orbit"),(11.0,14.4,"orbitR"),(14.4,15.6,"orbitR2"),(15.6,16.9,"orbitR3"),(16.9,24,"orbitN")]
for a,b,n in seg:
    for s,(x,y) in P[n][1].items():tracks.setdefault(s,[]).append((a if s!="apuMotor" or n!="apusw" else APU,b,x,y))
loops=[]
for s,places in tracks.items():
    p=[[0,0]];last=None
    for a,b,x,y in places:
        if last is not None and a-last>IN+OUT+.05:p+=[[last+OUT,0],[a-IN,0]]
        elif last is None:p.append([a-IN,0])
        p+=[[max(p[-1][0]+.001,a+OUT),x],[max(a+OUT+.01,b-IN),y]];last=b
    p.append([last+OUT,0]);assert all(q[0]<=r[0]+1e-6 for q,r in zip(p,p[1:])),(s,p);o={}
    if s in RATE:o["rates"]=[list(r) for r in RATE[s]]
    if s in WIDE:o["wide"]=WIDE[s]
    loops.append([s,p,o])
json.dump(dict(end=END,loops=loops,clicks=[list(c) for c in CLICKS]),open("plan/sfx.json","w"));json.dump([(a,b,P[n][0]) for a,b,n in seg],open("plan/levels.json","w"));print("sounds",[l[0] for l in loops])
