// SPDX-License-Identifier: GPL-2.0-only
// The moving parts outside and the figures of the instruments, from the motion alone.
import test from "node:test";
import assert from "node:assert/strict";
import {FOOT,KNOT} from "../src/air-logic.mjs";
import {groundPitch,parkedAirframe,writeAirframe} from "../src/airframe-logic.mjs";
import {flightData,flightModes} from "../src/flight-data-logic.mjs";
import {initialMotion,stopTakeoff} from "../src/motion-logic.mjs";
import {initialState} from "../src/sim.mjs";
import {takeoffPlan} from "../src/takeoff-speeds-logic.mjs";
import {rolling,until} from "./motion-kit.mjs";

const DEGREE=Math.PI/180,near=(a,b,most,what)=>assert.ok(Math.abs(a-b)<=most,what+": "+a+" is not "+b);
const parkedParts=parkedAirframe;
/** A state with this motion and both engines running, or those of `engines`. */
function state(motion,engines=[true,true]){
  const s={...initialState(),motion:{...initialMotion(),...motion}};
  s.engines.forEach((engine,i)=>Object.assign(engine,engines[i]?{phase:"idle",n1:20,n2:60}:{phase:"off"}));
  return s;
}
const written=(s,seconds=Infinity,parts=parkedParts())=>writeAirframe(parts,s,seconds);
const flying=more=>({phase:"climb",plan:takeoffPlan(64000),seconds:60,airspeed:80,groundSpeed:78,height:100,...more});

test("a parked aircraft keeps its parked parts",()=>{
  assert.deepEqual(written(state({})),parkedParts());
});
test("pushed back the wheels turn backwards and the nose wheel is in degrees",()=>{
  const a=written(state({phase:"pushback",groundSpeed:1.2,noseWheel:.4,accel:-.2}));
  assert.deepEqual(a.wheelSpeed,[-1.2,-1.2,-1.2]);near(a.noseWheel,.4/DEGREE,1e-9,"nose wheel");
  near(a.nod,.0053,1e-9,"pushed off backwards the nose dips by half a centimetre");near(a.compression[0],1.0212,1e-9,"its strut");assert.deepEqual(a.compression.slice(1),[1,1]);
  near(written(state({phase:"pushback",groundSpeed:1,accel:.3})).nod,-.00795,1e-9,"braking while pushed");
});
test("speeding up lightens the nose strut, gently",()=>{
  const s=state({phase:"roll",groundSpeed:30,airspeed:30,accel:2,plan:takeoffPlan(64000)}),a=parkedParts();
  written(s,.02,a);near(a.compression[0],.9885,1e-4,"first step");
  written(s,9,a);assert.deepEqual(a.compression,[.85,1,1]);near(groundPitch(a)/DEGREE,.17,.001,"the nose is up by what the strut is out");
  s.motion.accel=-3.05;written(s,9,a);near(groundPitch(a)/DEGREE,-.366,.001,"steady braking");near(a.compression[0],1.323,.001,"deeper than parked");
  s.motion.accel=-9;written(s,9,a);assert.ok(a.compression[0]<=1.35);
  s.motion.noseWheel=.1;s.motion.groundSpeed=41;assert.equal(written(s).noseWheel,0,"fast");
});
test("in the rotation the nose strut comes out, after lift-off all of them, and the wheels run down",()=>{
  const s=state({phase:"rotate",groundSpeed:75,airspeed:77,pitch:5*DEGREE,pitchRate:3*DEGREE,plan:takeoffPlan(64000)}),a=parkedParts();
  written(s,Infinity,a);
  assert.deepEqual(a.compression,[0,1,1]);assert.deepEqual(a.wheelSpeed,[0,75,75]);near(a.elevator[0],12,1e-9,"elevator");
  assert.equal(a.elevator[0],a.elevator[1]);
  Object.assign(s.motion,{phase:"climb",height:.145});written(s,1,a);assert.deepEqual(a.compression,[0,.5,.5]);
  s.motion.height=2;written(s,2.5,a);assert.deepEqual(a.compression,[0,0,0]);near(a.wheelSpeed[1],37.5,.1,"half way down");
  written(s,2.6,a);assert.deepEqual(a.wheelSpeed,[0,0,0]);assert.equal(a.noseWheel,0);
  s.motion.gear=.3;assert.deepEqual(written(s).gear,[.3,.3,.3]);
  s.motion.pitchRate=20*DEGREE;assert.equal(written(s).elevator[0],30);
  s.motion.pitchRate=-20*DEGREE;assert.equal(written(s).elevator[0],-17);
});
test("both ailerons hang a little with the flaps out, once there is pressure to hold them",()=>{
  const s=state({});s.flaps=10;s.aileronDroop=0;assert.deepEqual(written(s).aileron,[-5,-5]);s.flaps=40;assert.deepEqual(written(s).aileron,[-5,-5]);
  s.flaps=5;assert.deepEqual(written(s).aileron,[-2.5,-2.5]);s.aileronDroop=1;assert.ok(written(s).aileron.every(x=>x===0),"without pressure they sag by themselves");
});
test("a tyre that touches the runway needs a moment to turn",()=>{
  const s=state(flying({height:2,groundSpeed:70})),a=parkedParts();written(s,60,a);assert.deepEqual(a.wheelSpeed,[0,0,0]);
  s.motion.height=.1;written(s,.1,a);near(a.wheelSpeed[1],40,1e-9,"after a tenth");written(s,.1,a);assert.equal(a.wheelSpeed[1],70);
});
test("the rudder holds against a lost engine above 80 kt, and nothing unsimulated moves",()=>{
  const lost=(engines,more)=>written(state(flying(more),engines)).rudder;
  assert.equal(lost([false,true]),10,"left engine gone: right rudder");
  assert.equal(lost([true,false]),-10);
  assert.equal(lost([true,true]),0);assert.equal(lost([false,false]),0);
  assert.equal(lost([false,true],{phase:"roll",height:0,airspeed:70*KNOT}),0,"slow");
  assert.equal(lost([false,true],{phase:"stopped",height:0}),0);
  const a=written(state({phase:"stopping",groundSpeed:60,pitchRate:-.05}),Infinity);
  assert.deepEqual([a.stabiliser,a.aileron,a.reverser,a.elevator],[0,[0,0],[0,0],[0,0]]);
});

test("the rudder is pushed over within half a second and does not jump",()=>{
  const s=state(flying({}),[true,false]),a=parkedParts();
  written(s,.02,a);near(a.rudder,-.4,1e-9,"first step");
  for(let i=0;i<24;i++)written(s,.02,a);near(a.rudder,-10,1e-9,"after half a second");
  s.motion.phase="stopped";s.motion.height=0;written(s,.1,a);near(a.rudder,-8,1e-9,"and back");
  assert.equal(written(s,Infinity,a).rudder,0,"after a jump at once");
  assert.equal(written(state(flying({airspeed:85*KNOT}),[false,true])).rudder,10,"just above 80 kt");
});

test("the figures are those of the motion, in the units of the instruments",()=>{
  const parked=flightData(state({}));
  near(parked.headingMag,187.22,.01,"stand 88");near(parked.alt,13,1e-9,"elevation");
  assert.deepEqual([parked.ias,parked.gs,parked.ralt,parked.vs,parked.onGround,parked.plan],[0,0,0,0,true,null]);
  near(parked.wind.kt,4,1e-9,"wind");near(parked.wind.from,97.22,.01,"along the runway");
  const s=state(flying({heading:2*Math.PI,verticalSpeed:10,pitch:.2,roll:-.1,accel:KNOT,height:1000*FOOT})),d=flightData(s);
  near(d.headingMag,97.22,.01,"runway");assert.equal(d.trackMag,d.headingMag);
  near(d.tas,80/KNOT,1e-9,"tas");assert.ok(d.ias<d.tas&&d.ias>d.tas-4);near(d.gs,78/KNOT,1e-9,"gs");
  near(d.ralt,1000,1e-9,"radio");near(d.alt,1013,1e-9,"altitude");near(d.vs,10/FOOT*60,1e-9,"vs");
  near(d.pitch,.2/DEGREE,1e-9,"pitch");near(d.roll,-.1/DEGREE,1e-9,"left wing down is negative");near(d.accel,1,1e-9,"trend");assert.equal(d.plan,s.motion.plan);
  near(flightData(state({phase:"pushback",groundSpeed:1})).trackMag,7.22,.01,"backwards");
});
test("nothing selected on the FCU gets into the figures",()=>{
  const s=state(flying({})),want=JSON.stringify(flightData(s));
  Object.assign(s,{speed:340,heading:12,altitude:39000});
  assert.equal(JSON.stringify(flightData(s)),want);
});

const modes=(motion,engines,fd=[false,false])=>flightModes({...state(motion,engines),fd});
const columns=m=>[m.thrust,m.vertical,m.lateral,m.ap,m.athr];
test("the flight directors are named only when they are on",()=>{
  for(const [fd,text] of [[[false,false],""],[[true,false],"1 FD -"],[[false,true],"- FD 2"],[[true,true],"1 FD 2"]])
    assert.equal(modes({},[true,true],fd).fd,text);
});
test("modes from the roll into the climb",()=>{
  assert.deepEqual(columns(modes({})),["","","","",""]);
  const roll={phase:"roll",height:0,liftOff:null};
  assert.deepEqual(columns(modes(flying(roll))),["MAN FLX","SRS","RWY","","armed"]);
  assert.equal(modes(flying({...roll,plan:takeoffPlan(77000)})).thrust,"MAN TOGA");
  assert.equal(modes(flying({height:29*FOOT,liftOff:50})).lateral,"RWY");
  assert.equal(modes(flying({height:31*FOOT,liftOff:50})).lateral,"RWY TRK");
  assert.equal(modes(flying({height:99*FOOT,liftOff:40})).ap,"","below 100 ft");
  assert.equal(modes(flying({height:101*FOOT,liftOff:40})).ap,"AP1","above 100 ft");
  assert.equal(modes(flying({height:200*FOOT,liftOff:55.1})).ap,"","not 5 s yet");
  assert.equal(modes(flying({height:200*FOOT,liftOff:55})).ap,"AP1");
  assert.equal(modes(flying({height:200*FOOT})).ap,"","no AP without the time of lift-off");
  const high={height:1600*FOOT,liftOff:20,phase:"accelerate"};
  assert.deepEqual(columns(modes(flying(high))),["THR CLB","OP CLB","RWY TRK","AP1","active"]);
  assert.deepEqual(columns(modes(flying({...high,phase:"ended"}))),columns(modes(flying(high))));
  assert.equal(modes(flying({phase:"ended",height:200*FOOT})).vertical,"SRS","ended in the cloud");
  assert.deepEqual(columns(modes(flying(high),[false,true])),["MAN TOGA","OP CLB","RWY TRK","AP1","armed"]);
  assert.deepEqual(columns(modes(flying(high),[false,false])),["","","","",""]);
  for(const phase of ["stopping","stopped"])assert.deepEqual(columns(modes(flying({phase,height:0}))),["","","","",""]);
});
test("through a whole take-off no mode is named before the motion does it",()=>{
  const flight=rolling(64000),{s}=flight,parts=parkedParts(),seen=[];
  s.fd=[true,true];
  until(flight,x=>x.motion.phase==="ended",240,()=>{
    const m=s.motion;
    assert.equal(m.liftOff!==null,m.height>0||m.phase==="ended","noted at lift-off");
    writeAirframe(parts,s,.02);
    const d=flightData(s),line=columns(d.modes).join("|");
    if(seen.at(-1)?.line!==line)seen.push({line,ft:d.ralt,after:m.seconds-m.liftOff});
    assert.ok(parts.compression.every(c=>c>=0&&c<=1));
  });
  assert.deepEqual(seen.map(x=>x.line),["MAN FLX|SRS|RWY||armed","MAN FLX|SRS|RWY TRK||armed","MAN FLX|SRS|RWY TRK|AP1|armed","THR CLB|OP CLB|RWY TRK|AP1|active"]);
  assert.ok(seen[2].ft>=100&&seen[2].after>=5,JSON.stringify(seen[2]));
  assert.deepEqual([parts.gear,parts.compression,parts.wheelSpeed],[[0,0,0],[0,0,0],[0,0,0]]);
});
test("a rejected take-off leaves only the flight directors",()=>{
  const flight=rolling(64000),{s}=flight;s.fd=[true,false];
  until(flight,x=>x.motion.airspeed>50,60);
  assert.ok(stopTakeoff(s));
  assert.deepEqual(flightModes(s),{fd:"1 FD -",thrust:"",vertical:"",lateral:"",ap:"",athr:""});
});
