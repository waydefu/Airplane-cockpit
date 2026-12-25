// SPDX-License-Identifier: GPL-2.0-only
// Every moving part of the outside model over its whole travel: limits, continuity, pins that stay together, room.
import test from "node:test";
import assert from "node:assert/strict";
import {AIRCRAFT_PARTS,placesOf,writePartPose} from "../src/aircraft-parts.mjs";
import {MOVES,GEAR_DOOR,gearStage,moveOf,parkedAirframe,travelTo,valueAt,within} from "../src/aircraft-moves-logic.mjs";
import {actuator,knee,length,moved,sub,turnBetween,turned,unit} from "../src/aircraft-linkage-logic.mjs";
import {ROLLING_RADIUS,STRUTS,doorsShut} from "../src/aircraft-gear.mjs";
import {createMotion,lampLevels} from "../src/aircraft-logic.mjs";
import {LAMPS} from "../src/aircraft-lamps.mjs";
import {STAND} from "../src/environment-logic.mjs";
import * as sim from "../src/sim.mjs";

/** Parked with hydraulic pressure, so that nothing sags. */
const initialState=()=>Object.assign(sim.initialState(),{aileronDroop:0,elevatorDroop:0,externalConnected:false});
const STILL={fan:[0,0],disc:[0,0],blur:[1,1],wiper:[0,0],wheel:[0,0,0]},part=id=>AIRCRAFT_PARTS.find(p=>p.id===id);
const places=(moves={})=>{const s=initialState();for(const [id,k] of Object.entries(moves))travelTo(s,id,k);return placesOf(s,STILL);};
const goes=(map,id,p=part(id).pivot)=>moved(map.get(id),p),apart=(a,b)=>length(sub(a,b)),near=(a,b,by,what)=>assert.ok(Math.abs(a-b)<=by,what+": "+a+", not "+b);
const STEPS=Array.from({length:81},(_,i)=>i/80);

test("the table of travel says how sure each figure is, and the parked value lies within",()=>{
  assert.equal(new Set(MOVES.map(m=>m.id)).size,MOVES.length);
  for(const m of MOVES){
    assert.ok(["公布","單一來源","示意"].includes(m.basis),m.id);assert.ok(m.name&&m.source,m.id);
    assert.ok(m.from<m.to&&m.parked>=m.from&&m.parked<=m.to,m.id);
    assert.equal(valueAt(m,-1),m.from);assert.equal(valueAt(m,2),m.to);assert.equal(within(m.id,1e3),m.to);assert.equal(within(m.id,-1e3),m.from);
  }
});
test("the card of a part says which of its movements are 示意 or come from one source",()=>{
  for(const m of MOVES)if(m.basis!=="公布")assert.match(m.note,m.basis==="示意"?/示意/:/一個來源/,m.id);
  const pose=(p,id,k)=>JSON.stringify(writePartPose(p,id?travelTo(initialState(),id,k):initialState(),STILL,{}));
  const moves=(p,id)=>[0,.25,.5,.75,1].some(k=>pose(p,id,k)!==pose(p));let some=0;
  for(const p of AIRCRAFT_PARTS){
    const own=new Set(MOVES.filter(m=>m.note&&moves(p,m.id)).map(m=>m.note));if(own.size)some++;
    if(/^Fairing/.test(p.id)){assert.match(p.text,/下垂的角度為示意/);continue;}
    for(const note of new Set(MOVES.map(m=>m.note).filter(Boolean)))assert.equal(p.text.includes(note),own.has(note),p.id+": "+note);
  }
  assert.ok(some>60);
  for(const id of ["WindshildWiperL","ApuFlap","LightWingR","GPUServiceDoor"])assert.match(part(id).text,/示意/,id);
});
test("putting a state at a place of the travel leaves lists alone that it may share with others",()=>{
  const spoilers=Object.freeze([0,0,0,0,0]),s=travelTo({...initialState(),spoilers},"spoilers",1);
  assert.deepEqual(spoilers,[0,0,0,0,0]);assert.deepEqual(s.spoilers,[50,50,50,50,50]);
});
test("without state.airframe the aircraft is parked, and every part is where the model has it",()=>{
  const parked=placesOf(initialState(),STILL),written=places();
  // Unlike in the upstream model: the small doors that hang on the legs and the outflow valve are open on the ground, the ram air turbine is stowed.
  const open=/^(NLGAftDoor[LR]|MLGWingDoor[LR]2|OutflowValveDoor[12]|Rat)$/;
  for(const p of AIRCRAFT_PARTS){
    assert.deepEqual([...parked.get(p.id)],[...written.get(p.id)],p.id);
    const m=parked.get(p.id),turn=Math.acos(Math.min(1,(m[0]+m[5]+m[10]-1)/2))*180/Math.PI,shift=apart(goes(parked,p.id),p.pivot);
    if(open.test(p.id))assert.ok(turn>50,p.id);else assert.ok(turn<2.8&&shift<.01,p.id+" "+turn+" "+shift);
  }
});
test("parts turn and slide, are never bent, and stay in the picture over the whole travel",()=>{
  for(const {id} of MOVES)for(const k of [0,.13,.37,.5,.71,1])for(const [name,m] of places({[id]:k})){
    assert.ok(m.every(Number.isFinite),name);
    for(let a=0;a<3;a++)for(let b=0;b<3;b++)near(m[a]*m[b]+m[4+a]*m[4+b]+m[8+a]*m[8+b],a===b?1:0,1e-6,name+" at "+id+" "+k);
  }
});
// The short lock stays snap through their middle in a few hundredths of a second; everything else takes under 2° a step.
test("nothing jumps: small steps of a value are small steps of every part",()=>{
  for(const {id} of MOVES){
    let last=places({[id]:0});
    for(let i=1;i<=400;i++){
      const now=places({[id]:i/400});
      for(const p of AIRCRAFT_PARTS){
        const m=now.get(p.id),l=last.get(p.id);
        assert.ok(apart(goes(now,p.id),goes(last,p.id))<.05,p.id+" jumps at "+id+" "+i/400);
        const cos=(m[0]*l[0]+m[1]*l[1]+m[2]*l[2]+m[4]*l[4]+m[5]*l[5]+m[6]*l[6]+m[8]*l[8]+m[9]*l[9]+m[10]*l[10]-1)/2;
        assert.ok(cos>Math.cos(10*Math.PI/180),p.id+" flips at "+id+" "+i/400);
      }
      last=now;
    }
  }
});
test("stays, links and rods keep hold of what they are pinned to, wherever the gear, struts and panels are",()=>{
  const pinned=AIRCRAFT_PARTS.filter(p=>p.to);assert.ok(pinned.length>=30);
  const check=(map,at)=>{for(const p of pinned){const gap=apart(goes(map,p.id,p.to[1]),goes(map,p.to[0],p.to[1]));assert.ok(gap<.006,p.id+" is "+(gap*1000).toFixed(1)+" mm off "+p.to[0]+" at "+at);}};
  for(const k of STEPS){check(places({gear:k,compression:0}),"gear "+k);check(places({compression:k}),"compression "+k);check(places({spoilers:k}),"spoilers "+k);check(places({noseWheel:k}),"nose wheel "+k);}
});
test("the gear doors let the leg pass: open before it moves, closed after",()=>{
  assert.deepEqual(gearStage(1),{leg:1,door:0});assert.deepEqual(gearStage(0),{leg:0,door:0});
  for(const k of STEPS){const {leg,door}=gearStage(k);if(leg>0&&leg<1)near(door,1,1e-9,"door at "+k);assert.ok(leg>=0&&leg<=1&&door>=0&&door<=1);}
  near(gearStage(GEAR_DOOR/2).door,.5,1e-9,"half open");
});
test("wheels stand on the apron when parked, hang lower in the air and end inside the aircraft",()=>{
  const parked=places(),air=places({compression:0}),up=places({compression:0,gear:0}),floor=STAND.groundY;
  for(const [i,id] of ["NLGWheels","MLGWheelsL","MLGWheelsR"].entries()){
    near(goes(parked,id)[1]-ROLLING_RADIUS[i],floor,.012,id);
    near(goes(parked,id)[1]-goes(air,id)[1],STRUTS[(i+2)%3].shift[1],.004,id);
    assert.ok(goes(up,id)[1]>[-1.53,-1.45,-1.45][i],id+" "+goes(up,id)); // the skin is .38 m below the nose axle there
  }
  assert.ok(goes(up,"NLGWheels")[0]<goes(parked,"NLGWheels")[0]-1.5,"forward");
  assert.ok(Math.abs(goes(up,"MLGWheelsL")[2])<1.3&&goes(up,"MLGWheelsL")[2]>.4,"inboard, short of the middle");
  near(goes(up,"MLGWheelsL")[2],-goes(up,"MLGWheelsR")[2],.01,"both sides");
});
test("the tyres clear the open doors on the whole way of the leg",()=>{
  // Main tyres: 1.168 m across, the pair 1.35 m wide. The belly door hangs from its hinge near the middle, 84° open.
  for(const k of STEPS){
    const {leg}=gearStage(k);if(leg<=0||leg>=1)continue;
    const map=places({gear:k,compression:0}),[,y,z]=goes(map,"MLGWheelsL"),hinge=part("MLGGearDoorL").pivot;
    if(y<hinge[1])assert.ok(z-hinge[2]>.25,"main wheel "+z+" at "+k);
    // Nose tyres: the pair is 0.8 m wide between doors whose hinges are 1.04 m apart.
    const nose=goes(map,"NLGWheels");near(nose[2],0,.01,"nose wheels between the doors");
  }
});
test("directions: what goes up, down, left and right",()=>{
  const tip=(moves,id,d)=>sub(goes(places(moves),id,part(id).pivot.map((x,i)=>x+d[i])),part(id).pivot.map((x,i)=>x+d[i])),AFT=[1,0,0];
  assert.ok(tip({elevator:1,stabiliser:4/17.5},"ElevatorL",AFT)[1]>.4&&tip({elevator:1},"ElevatorR",AFT)[1]>.4,"positive elevator: trailing edge up");
  assert.ok(tip({stabiliser:1},"Hstabs",AFT)[1]>.2,"nose up trim: leading edge down");
  assert.ok(tip({rudder:1},"Rudder",AFT)[2]<-.3,"positive rudder: trailing edge to the right");
  assert.ok(tip({aileron:1},"AileronL",AFT)[1]>.3&&tip({aileron:1},"AileronR",AFT)[1]<-.3,"ailerons against each other");
  assert.ok(tip({noseWheel:1},"NLGWheels",[-1,0,0])[2]<-.8,"positive steering: to the right");
  assert.ok(tip({noseWheel:1},"NLGWheels",[0,0,0])[1]<.02,"steering keeps the height");
  near(tip({reverser:1},"ReverserLDoorLEAP",[0,0,0])[0],.5,1e-9,"sleeve");
});
test("one engine, one side, one leg at a time",()=>{
  const s=initialState();s.airframe=parkedAirframe();s.airframe.reverser[1]=1;s.airframe.gear[2]=0;s.airframe.elevator[0]=10;
  const map=placesOf(s,STILL),still=places(),same=id=>assert.deepEqual([...map.get(id)],[...still.get(id)],id),other=id=>assert.notDeepEqual([...map.get(id)],[...still.get(id)],id);
  ["ReverserLDoorLEAP","MLGWheelsL","SideStayL1","NLGWheels","ElevatorR"].forEach(same);["ReverserRDoorLEAP","MLGWheelsR","SideStayR1","ElevatorL"].forEach(other);
});
test("switches and levers alone move nothing outside",()=>{
  const s=initialState(),still=placesOf(s,STILL);
  Object.assign(s,{gearLever:0,gearSelected:0,speedBrakeLever:1,flapLever:4,targets:{pitch:9,roll:9}});
  for(const [id,m] of placesOf(s,STILL))assert.deepEqual([...m],[...still.get(id)],id);
});
test("a wheel turns by the way it has rolled, forwards over the top; calm mode shows none",()=>{
  const roll=calm=>{
    const m=createMotion({calm}),s=initialState();s.airframe=parkedAirframe();s.airframe.wheelSpeed=[0,2,-1];
    m.setState(s);for(let i=0;i<10;i++)m.update(.01);return id=>m.poses[m.parts.indexOf(part(id))].angle;
  },angle=roll(false);
  near(angle("MLGWheelsL"),2*.1/ROLLING_RADIUS[1]*180/Math.PI,1e-6,"left");near(angle("MLGWheelsR"),-1*.1/ROLLING_RADIUS[2]*180/Math.PI,1e-6,"right");assert.equal(angle("NLGWheels"),0);
  assert.ok(turned([0,1,0],part("MLGWheelsL").axis,10)[0]<0,"top of the wheel goes forward");
  assert.equal(roll(true)("MLGWheelsL"),0);
});
test("the shadow is not drawn anew for a wheel or a fan that changes its speed, but for everything else",()=>{
  const m=createMotion(),s=initialState();s.airframe=parkedAirframe();m.setState(s);m.update(.3);assert.equal(m.moving,false);
  for(let i=1;i<=40;i++){
    s.airframe.wheelSpeed=[i,i,i];s.engines[0].n1=i;m.setState(s);
    for(let k=0;k<15;k++){assert.equal(m.update(1/60),true,"pictures go on");assert.equal(m.moving,false,"at "+i);}
  }
  assert.ok(Math.abs(m.poses[m.parts.indexOf(part("MLGWheelsL"))].angle)>0);
  s.airframe.wheelSpeed=[50,50,50];s.airframe.rudder=5;m.setState(s);assert.equal(m.moving,true);
  let frames=0;while(m.moving&&frames<60){m.update(1/60);frames++;}assert.ok(frames>=14&&frames<=16,"for a quarter second");
  s.exteriorLights={...s.exteriorLights,landing:[1,0]};m.setState(s);m.update(.3);
  s.airframe.wheelSpeed=[51,51,51];m.setState(s);assert.equal(m.moving,true,"a lamp is still on its way");
});
test("doors on the legs count as shut only when they are nearly level with the skin, each gear for itself",()=>{
  const at=k=>{const s=initialState();travelTo(s,"gear",k);return [0,1,2].map(i=>doorsShut(s,i));};
  assert.deepEqual(at(0),[1,1,1]);assert.deepEqual(at(1),[0,0,0]);assert.deepEqual(at(.5),[0,0,0]);
  const s=initialState();s.airframe=parkedAirframe();s.airframe.gear=[1,0,1];assert.deepEqual([0,1,2].map(i=>doorsShut(s,i)),[0,1,0]);
  for(const k of STEPS)if(doorsShut({airframe:{...parkedAirframe(),gear:[k,k,k]}},0)>.5){
    const map=places({gear:k}),m=map.get("NLGAftDoorL"),turn=Math.acos(Math.min(1,(m[0]+m[5]+m[10]-1)/2))*180/Math.PI;assert.ok(turn<30,turn+" at "+k);
  }
  const m=createMotion(),up=initialState();travelTo(up,"gear",0);m.setState(up);m.update(.1);assert.deepEqual(m.shut,[1,1,1]);
});
test("motion follows state.airframe and comes to rest",()=>{
  const m=createMotion(),s=initialState();m.setState(s);m.update(.3);assert.equal(m.update(.016),false);
  const next=initialState();travelTo(next,"gear",0);travelTo(next,"rudder",1);m.setState(next);
  for(let i=0;i<30;i++)m.update(.016);
  near(m.poses[m.parts.indexOf(part("Rudder"))].angle,25,1e-9,"rudder");near(m.poses[m.parts.indexOf(part("NLGFitting"))].angle,-92,1e-9,"nose leg");
  assert.equal(m.update(.016),false);
});
test("lamps on the nose leg are dark when it is not down",()=>{
  const light={nav:true,landingLeft:true,landingRight:true,nose:2,turnoff:true},levels=noseGear=>lampLevels(light,{cabin:false,cockpit:false,noseGear},0,[]);
  for(const name of ["taxi","takeoff","turnoff"]){assert.equal(levels(true)[LAMPS.indexOf(name)],1);assert.equal(levels(false)[LAMPS.indexOf(name)],0);}
  assert.equal(levels(false)[LAMPS.indexOf("landingLeft")],1);
});
test("two links reach between their ends without changing length, an actuator says how much longer it is",()=>{
  const bend=knee({base:[0,0,0],elbow:[1,1,0],end:[2,0,0],normal:[0,0,1],side:1}),{upper,lower,elbow}=bend([0,0,0],[1,0,0]);
  near(length(elbow),Math.SQRT2,1e-9,"upper");near(apart(elbow,[1,0,0]),Math.SQRT2,1e-9,"lower");assert.ok(upper.angle>0&&lower.angle>0);
  assert.throws(()=>bend([0,0,0],[4,0,0]),RangeError);
  near(actuator({base:[0,0,0],end:[0,1,0],normal:[1,0,0]})([0,0,0],[0,0,1.5]).longer,.5,1e-9,"rod");
  const d=unit([1,2,0]),n=[0,0,1],{angle,axis}=turnBetween([1,0,0],[0,0,1],d,n);near(apart(turned([1,0,0],axis,angle),d),0,1e-9,"turn");
});
