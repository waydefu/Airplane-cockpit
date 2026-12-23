// SPDX-License-Identifier: GPL-2.0-only
// The sound of the moving aircraft as numbers. Nobody listens here: levels are compared with the published ones, changes are bounded, single
// sounds are counted. The landing is a written course (landing-course.mjs), because the program has none yet.
import test from "node:test";
import assert from "node:assert/strict";
import {createFlight,flightNear,FLIGHT_LOOPS,FLIGHT_SAMPLES} from "../src/audio-flight.mjs";
import {EARS,HITS,LAYERS,LAYER_KEYS,aroundLevels,compressed,createLimit,flightEvents,flightMix,impactOf,readFlight,realTotal,roadHits,sourceOf,speechLevel,windLevels} from "../src/flight-sounds-logic.mjs";
import {FLIGHT_SOUNDS,FLIGHT_SHOT_NAMES,LOUDNESS,flightSoundSteps} from "../src/flight-tones-logic.mjs";
import {engineLayers} from "../src/audio-items.mjs";
import {LOOPS,clickAt,loudnessAt} from "../src/audio-samples.mjs";
import {DUCK,SOURCES,duckPlan,seenBySound,wayTo} from "../src/mix-logic.mjs";
import {advanceMotion,stopTakeoff} from "../src/motion-logic.mjs";
import {KNOT} from "../src/air-logic.mjs";
import {advance,initialState} from "../src/sim.mjs";
import {rolling} from "./motion-kit.mjs";
import {withBothEngines} from "./aircraft-kit.mjs";
import {STRUT_TRAVEL} from "../src/airframe-logic.mjs";
import {STEP,landingCourse} from "./landing-course.mjs";

const db=v=>20*Math.log10(v);
/** The aircraft as it is in one row of the table of stages; v: speed over the runway in m/s. */
function at({n1=20.1,v=0,kt=v/KNOT+4,h=0,gear=1,flaps=0,spoilers=0,reverser=0,brakes=0,steer=0,runway=true}={}){
  const s=withBothEngines();for(const e of s.engines){e.n1=n1;e.n2=70.2+Math.max(0,n1-20.1)*.5723;}
  Object.assign(s.motion,{phase:runway?"roll":"taxiing",airspeed:kt*KNOT,groundSpeed:v,height:h,gear,brakes,noseWheel:steer,verticalSpeed:0,u:runway?500:-1,v:runway?0:300,way:200});
  s.flaps=flaps;s.spoilers=[1,1,1,1,1].map(()=>50*spoilers);
  Object.assign(s.airframe,{compression:h?[0,0,0]:[1,1,1],wheelSpeed:[v,v,v],reverser:[reverser,reverser]});return s;
}
const STAGES=[ // flight deck and cabin in dB(A), from the published levels or fitted between them
  ["idle",{},62,64],["taxi",{v:8,n1:22,runway:false},62,64],["thrust set",{n1:76,v:10,flaps:10},68,78],["100 kt",{n1:76,v:50,kt:100,flaps:10},69,80],
  ["140 kt",{n1:76,v:71,kt:140,flaps:10},71,82],["stopping",{n1:30,v:50,kt:100,flaps:10,spoilers:1,brakes:1},66,74],["just off",{n1:76,v:78,kt:157,h:20,flaps:10},73,81],
  ["gear up",{n1:76,v:82,kt:160,h:120,gear:0,flaps:10},70,79],["climb",{n1:75,v:103,kt:200,h:900,gear:0},71,78],["290 kt",{n1:80,v:220,kt:290,h:3000,gear:0},76,78.5],
  ["approach",{n1:50,v:69,kt:135,h:200,flaps:40},70,76],["flare",{n1:32,v:67,kt:130,h:4,flaps:40},69,75],["touched down",{n1:22,v:60,kt:120,flaps:40,spoilers:1},69,80],
  ["reverse",{n1:70,reverser:1,v:57,kt:110,flaps:40,spoilers:1,brakes:.5},73,82],["60 kt",{n1:21,v:31,kt:60,flaps:40,spoilers:1,brakes:.6},66,72]];

test("the levels of the stages are those of the table, on the flight deck and over the wing",()=>{
  for(const [name,state,deck,cabin] of STAGES){
    const f=readFlight(at(state));
    assert.ok(Math.abs(realTotal(f,EARS.inside)-deck)<=2,name+", flight deck "+realTotal(f,0).toFixed(1));
    assert.ok(Math.abs(realTotal(f,EARS.cabin)-cabin)<=2.7,name+", cabin "+realTotal(f,2).toFixed(1));
  }
});
test("at idle and below nothing is added: the sound of the parked aircraft stays as it was",()=>{
  for(const s of [initialState(),withBothEngines(),at()])for(const ear of [0,1,2]){
    const {levels}=flightMix(readFlight(s),ear);assert.ok(LAYER_KEYS.every(k=>levels[k]===0),"ear "+ear);
  }
  for(let n=.05;n<=1.001;n+=.05){ // the layers of an engine up to idle, as they were before
    const l=engineLayers({n1:20.1*n,n2:70.2*n,phase:"idle"});
    assert.ok(Math.abs(l.core.rate-(.3+.7*n))<1e-9&&Math.abs(l.core.level-n**1.6)<1e-9&&Math.abs(l.fan.level-n**1.5)<1e-9);
  }
  const more=engineLayers({n1:76,n2:102,phase:"idle"});assert.ok(more.fan.rate>3.7&&more.core.rate>1.3&&more.fan.level<2);
  assert.equal(speechLevel(-22),DUCK.level);assert.deepEqual(duckPlan([],0,4),duckPlan([],0,4,speechLevel(-22)));
});
test("the background gets louder in the right order, but never too loud",()=>{
  const bed=(state,ear=0)=>flightMix(readFlight(at(state)),ear).bed,by=Object.fromEntries(STAGES.map(([n,s])=>[n,bed(s)]));
  assert.ok(by.idle<by.taxi&&by.taxi<by["thrust set"]&&by["thrust set"]<by["140 kt"]&&by["gear up"]<by["just off"]&&by.flare<by.approach&&by.approach<by.reverse&&by["60 kt"]<by["touched down"]);
  for(const [name,state] of STAGES)for(const ear of [0,2])assert.ok(bed(state,ear)<=-15.4,name);
  assert.ok(by["140 kt"]-by.idle>3.5);
  // Over the wing the idling aircraft is recorded at -21.1 LUFS, and 0.1 dB may be lost: so -16 is never passed.
  for(const [name,state] of STAGES)assert.ok(bed(state,EARS.cabin)<=-16.2,name+" in the cabin");
  for(let r=0,last=-22;r<60;r+=.5){const l=compressed(r,-22,.45,-15.5);assert.ok(l>=last&&l-last<.25&&l<=-15.5);last=l;}
  for(const [name,state] of STAGES){const now=bed(state);assert.ok(now+20*Math.log10(speechLevel(now))<=-27.9,name+": a voice has 7 dB more than the rest");}
});
test("every layer has its sound, its place and its loop for inside and outside",()=>{
  assert.deepEqual(new Set(FLIGHT_SAMPLES),new Set(Object.keys(FLIGHT_SOUNDS)));
  for(const [name,row] of Object.entries(FLIGHT_LOOPS)){
    assert.equal(LOOPS[name],row);assert.ok(row.sample in FLIGHT_SOUNDS&&LAYER_KEYS.includes(row.flight),name);
    assert.ok(!row.from||row.from in SOURCES,name);assert.equal(row.from||"",sourceOf(row.flight,row.place[1]));
    if(row.place[1])assert.ok(name==="rushOutside"||SOURCES[row.from].at,name+" comes from somewhere");
  }
  for(const [name,{parts,main=[],from}] of Object.entries(HITS)){
    if(from)assert.ok(from in SOURCES,name);
    for(const [sample,peaks,rate,delay] of [...parts,...main])assert.ok(FLIGHT_SHOT_NAMES.includes(sample)&&peaks.length===3&&peaks.every(p=>p<=-5)&&rate>.5&&rate<2&&delay>=0&&delay<1,name);
  }
  assert.equal(clickAt("chime",EARS.cabin),1);assert.ok(clickAt("button",EARS.cabin)<.2);assert.ok(loudnessAt("avionics",LOOPS.avionics,EARS.cabin)<.5*LOOPS.avionics.place[0]);
});
test("a phone can play the blows: between 300 and 800 Hz they are as strong as what goes on around them, or stronger",()=>{
  // The background there, dB of full scale in 40 ms, as recorded from the program: taxi, flare and gear.
  for(const [name,strength,around] of [["joint",1,-30.4],["touchMain",impactOf(1.2),-28.4],["touchNose",impactOf(1),-27.6],["lock0",1,-25.6],["doors",1,-25.6],["unlock",1,-25.6]]){
    const rate=48000,out=new Float64Array(rate*.3);
    for(const [sample,[deck],speed,late] of HITS[name].parts){
      if(deck<-90)continue;const steps=flightSoundSteps(sample);let r;do r=steps.next();while(!r.done);const {data}=r.value;
      for(let i=0;i<out.length;i++){const at=(i/rate-late)*24000*speed;if(at>=0&&at<data.length-1)out[i]+=strength*10**(deck/20)*data[Math.floor(at)];}
    }
    let most=0;for(let from=0;from<rate*.08;from+=240){let sum=0;
      for(let hertz=300;hertz<=800;hertz+=25){let c=0,q=0;for(let i=0;i<1920;i++){const w=2*Math.PI*hertz*i/rate,v=out[from+i];c+=v*Math.cos(w);q+=v*Math.sin(w);}sum+=2*(c*c+q*q)/1920**2;}
      most=Math.max(most,sum);}
    assert.ok(10*Math.log10(most)>=around-.5,name+": "+(10*Math.log10(most)).toFixed(1)+" dB in "+around);
  }
});
test("the calculated sounds have one loudness, no clip and no seam",()=>{
  for(const name of Object.keys(FLIGHT_SOUNDS)){
    const steps=flightSoundSteps(name);let r;do r=steps.next();while(!r.done);
    const {data,loopStart,loopEnd}=r.value,rate=24000;let peak=0,sum=0,step=0;
    for(let i=0;i<data.length;i++){assert.ok(Number.isFinite(data[i]),name);peak=Math.max(peak,Math.abs(data[i]));sum+=data[i]**2;if(i)step=Math.max(step,Math.abs(data[i]-data[i-1]));}
    assert.ok(peak<=1.02,name+" "+peak);
    if(FLIGHT_SHOT_NAMES.includes(name)){assert.ok(peak>.9&&Math.abs(data.at(-1))<.01,name);continue;}
    const a=Math.round(loopStart*rate),b=Math.min(data.length,Math.round(loopEnd*rate));
    assert.ok(Math.abs(data[b-1]-data[a])<=step,name+" clicks where it begins again");
    assert.ok(Math.abs(10*Math.log10(sum/data.length)-LOUDNESS)<9,name); // plain power; the weighting of the ear explains the rest
  }
});

// ---- single sounds ----
/** Plays a ride through createFlight() with so many pictures a second. ride: {s, step()} with steps of STEP. */
function hear(ride,{fps=60,hurry=1,seconds=60,ear=0}={}){
  let clock=0,name="";const heard=[],flight=createFlight({now:()=>clock,strike:([sample],strength,delay)=>heard.push({sample,strength,at:clock+delay})});
  const mixes=[],place=ear===1?[10,-2,31,13,-2,5]:null;let due=0,on=true;
  for(let k=0;on&&clock<seconds;k++){
    for(const to=k/fps*hurry;due<=to&&on;due+=STEP)on=ride.step()!==false;
    clock=k/fps;
    if(flight.read(ride.s,{weather:"clear",ear,at:place,open:0,hurry})){let sum=0;for(const v of Object.values(flight.mix.levels))sum+=v*v;mixes.push({t:clock,bed:flight.bed,levels:{...flight.mix.levels},down:ride.s.motion.height<STRUT_TRAVEL[1]});}
  }
  return {heard,mixes,name};
}
/** An aircraft that rolls at a steady speed. */
const steady=(v,runway=false)=>{const s=at({v,runway});return {s,step(){s.motion[runway?"u":"way"]+=v*STEP;}};};
const count=(list,sample)=>list.filter(h=>h.sample===sample).length;

test("joints are heard once for every slab, at any number of pictures a second",()=>{
  const runs=[30,60,144].map(fps=>hear(steady(7),{fps,seconds:30}).heard);
  for(const run of runs){
    assert.ok(Math.abs(count(run,"joint")-2*7*30/6.1)<=3,"nose and main wheels: "+count(run,"joint"));
    const times=run.filter(h=>h.sample==="joint").map(h=>h.at).sort((a,b)=>a-b),first=runs[0].filter(h=>h.sample==="joint").map(h=>h.at).sort((a,b)=>a-b);
    for(let i=5;i<60;i++)assert.ok(Math.abs(times[i]-first[i])<.045,"each in its place");
  }
});
test("when time runs faster some are left out, but never more than a few a second and none that is not there",()=>{
  for(const [v,runway] of [[7,false],[70,true]])for(const hurry of [1,2,4,16]){
    const {heard}=hear(steady(v,runway),{hurry,seconds:Math.min(10,1600/v/hurry),fps:60}),seconds=Math.min(10,1600/v/hurry);
    const blows=heard.filter(h=>h.sample!=="thump").length/seconds;assert.ok(blows<=9,v+" m/s, "+hurry+" times: "+blows);
  }
  const f=readFlight(at({v:8,runway:false})),all=new Set(roadHits(f,0,300).map(h=>h.sound+h.wheel+h.at.toFixed(3)));
  for(const hurry of [2,8,16])for(const h of roadHits(f,0,300,hurry))assert.ok(all.has(h.sound+h.wheel+h.at.toFixed(3)));
  assert.deepEqual(roadHits(readFlight(at({v:8,h:5})),0,100),[],"in the air there is no road");
  assert.deepEqual(roadHits(f,0,5000),[],"a jump is not a road");
});
test("after a pause, a reset or a picture that took long nothing is made up for",()=>{
  const heard=[],s=at({v:8,runway:false});let clock=0;
  const flight=createFlight({now:()=>clock,strike:(_,__,delay)=>heard.push(delay)}),read=o=>flight.read(s,{weather:"clear",ear:0,open:0,...o});
  read();read();const before=heard.length;
  clock+=4;s.motion.way+=32;read();assert.ok(heard.length-before<=5,"only what lies ahead");
  s.motion.way+=5000;const jump=heard.length;read();assert.ok(heard.length-jump<=4);
  flight.forget();s.motion.height=100;s.airframe.compression=[0,0,0];const reset=heard.length;read();assert.equal(heard.length,reset,"a restored flight is no lift-off");
  assert.ok(heard.every(d=>d>=0));
});
/** The most hits of the road in any second, and how many there are. */
const crowd=heard=>{const t=heard.filter(h=>h.sample==="joint").map(h=>h.at).sort((a,b)=>a-b);let most=0;t.forEach((from,i)=>{let k=i;while(t[k]<from+1-1e-9)k++;most=Math.max(most,k-i);});return {most,all:t.length};};
test("never more than five joints, cracks and lamps in any second, in every phase and at every speed of time",()=>{
  for(const hurry of [1,2,4,8,16]){
    for(const [name,ride,seconds] of [["taxi",steady(8),60],["slow",steady(3),60],["runway",steady(30,true),60],["take-off",takeoff(),75],["landing",landingCourse({sink:1}),160]]){
      const {most,all}=crowd(hear(ride,{hurry,seconds:seconds/hurry}).heard);assert.ok(most<=5,name+", "+hurry+" times: "+most);assert.ok(all>0,name+", "+hurry+" times: none");
    }
  }
  const yes=createLimit(2);assert.deepEqual([0,.5,.9,1,1.4,1.5,2].map(yes),[true,true,false,true,false,true,true]);
});
test("a reset that nobody announces is noticed: nothing locks, touches down or settles",()=>{
  const from={climb:at({v:80,kt:160,h:400,gear:0}),"just off":at({v:78,kt:157,h:20}),"gear moving":at({v:80,kt:160,h:60,gear:.5}),roll:at({v:60}),taxi:at({v:8,runway:false}),braking:at({v:30,brakes:1})};
  for(const [name,state] of Object.entries(from))for(const [seconds,hurry] of [[.016,1],[.25,1],[.016,16]]){
    let clock=0;const heard=[],flight=createFlight({now:()=>clock,strike:([n])=>heard.push(n)}),read=s=>flight.read(s,{weather:"clear",ear:0,open:0,hurry});
    if(name==="roll"||name==="braking")state.motion.way=2000;read(state);clock+=seconds;read(state);heard.length=0;
    clock+=seconds;const stand=initialState();read(stand);clock+=seconds;read(stand);assert.deepEqual(heard,[],name+", "+seconds+" s, "+hurry+" times");
  }
});
test("while time stands still nothing rolls and no wind blows; the engines run on, quieter; going on, no joint comes twice",()=>{
  let clock=0;const heard=[],flight=createFlight({now:()=>clock,strike:([n],s,delay)=>heard.push({n,at:clock+delay})}),r=steady(8),through=hear(steady(8),{fps:50,seconds:20}).heard;
  const read=still=>flight.read(r.s,{weather:"clear",ear:0,open:0,still,force:true});
  for(const e of r.s.engines)e.n1=60;const run=seconds=>{for(const to=clock+seconds;clock<to;clock+=STEP){r.step();read(false);}};
  run(10);const loud={...flight.mix.levels},bed=flight.bed,n=heard.length;
  for(const to=clock+30;clock<to;clock+=.1)read(true);
  assert.equal(heard.length,n);assert.ok(flight.bed<bed&&flight.bed>-22);
  for(const key of LAYER_KEYS){const engine=LAYERS[key.replace(/\d$/,"")].engines,now=flight.mix.levels[key];if(engine)assert.ok(Math.abs(now-loud[key]/2)<1e-9,key);else assert.equal(now,0,key);}
  run(10);assert.equal(heard.filter(h=>h.n==="joint").length,count(through,"joint"),"as many as without a pause");
  // The end of the demonstration in the air is the same.
  const s=at({v:103,kt:200,h:900,gear:0,n1:75}),mix=o=>({...flightMix(readFlight(s,"rain",{},o),0).levels}),on=mix(false),still=mix(true);s.motion.phase="ended";const over=mix(false);
  assert.ok(on.rush>.1&&on.glass>0);assert.deepEqual(over,still);assert.ok(over.rush===0&&over.glass===0&&over.roar1>0);
});
test("the trim creaks with the wings: in a taxi over concrete, never while the aircraft is parked, whatever the wind",()=>{
  const creaks=(ride,seconds,wind)=>{let clock=0,n=0;const f=createFlight({now:()=>clock,strike:([k],s,delay)=>{if(k==="creak"){n++;assert.ok(delay>=0&&delay<=.1&&s>.3&&s<=1.2);}}});
    for(;clock<seconds;clock+=STEP){ride.step();f.read(ride.s,{weather:"rain",ear:2,open:0,wind});}return n;};
  const storm={speed:25,mean:14,gust:1};assert.equal(creaks(steady(0),300,storm),0);assert.equal(creaks(steady(1.5),120),0);
  const n=creaks(steady(8),240);assert.ok(n>=4&&n<60,"in four minutes "+n);
});
/** The take-off of the program; reject: stops at 120 kt. */
function takeoff({reject=false}={}){
  const {s}=rolling(64000);s.parkingBrake=false;let k=0;
  return {s,step(){advanceMotion(s,STEP);if(++k%12===0)advance(s,.24);if(reject&&s.motion.airspeed>120*KNOT)stopTakeoff(s);return s.motion.phase!=="ended"&&s.motion.phase!=="stopped";}};
}
const steadyChange=(mixes,most)=>{for(let i=1;i<mixes.length;i++)assert.ok(Math.abs(mixes[i].bed-mixes[i-1].bed)<=most*Math.max(1,(mixes[i].t-mixes[i-1].t)/.1),"at "+mixes[i].t.toFixed(1)+" s: "+(mixes[i].bed-mixes[i-1].bed).toFixed(2));};
test("a take-off: louder with the thrust and the speed, the wheels fall silent, the gear locks three times",()=>{
  const {heard,mixes}=hear(takeoff(),{seconds:75});
  steadyChange(mixes,1.3);
  const off=mixes.findIndex((m,i)=>i>5&&!m.down&&mixes[i-1].down),before=mixes[off-1],after=mixes[off];
  assert.ok(before.levels.tread>.2&&after.levels.tread===0&&after.levels.rumble===0,"no wheel is heard in the air");
  assert.ok(FLIGHT_LOOPS.tread.follow<=.1&&after.t-before.t<=.11,"and that at once");
  assert.ok(mixes[10].levels.roar1<before.levels.roar1);
  assert.equal(count(heard,"lock"),4,"unlocked, then three legs");assert.equal(count(heard,"impact"),0);
  assert.ok(count(heard,"knock")>=4,"both struts, the uplock, the doors");
});
test("a rejected take-off gets quieter down to idle and nothing touches down",()=>{
  const {heard,mixes}=hear(takeoff({reject:true}),{seconds:90});
  steadyChange(mixes,1.3);assert.ok(Math.max(...mixes.map(m=>m.bed))>-18.5&&mixes.at(-1).bed<-21.8);
  for(const s of ["impact","screech","lock"])assert.equal(count(heard,s),0,s);assert.ok(count(heard,"knock")>=1,"it comes to rest");
});
test("a landing: gear down, touchdown by its sink rate, nose wheel later, reversers, the stand",()=>{
  const one=hear(landingCourse({sink:1}),{seconds:400}),three=hear(landingCourse({sink:3}),{seconds:400});
  steadyChange(one.mixes,1.6);steadyChange(three.mixes,1.6);
  for(const {heard} of [one,three]){assert.equal(count(heard,"lock"),4);assert.equal(count(heard,"impact"),2,"main gear and nose gear");assert.equal(count(heard,"screech"),1);}
  const [soft,hard]=[one,three].map(r=>r.heard.filter(h=>h.sample==="impact"));
  assert.ok(Math.abs(db(hard[0].strength/soft[0].strength)-6)<1,"three times the sink rate is 6 dB");
  assert.ok(soft[1].at-soft[0].at>1&&soft[1].at-soft[0].at<8,"the nose follows");
  assert.ok(Math.max(...one.mixes.map(m=>m.levels.reverse1))>.4);assert.ok(one.mixes.at(-1).bed<-21.9);
  assert.equal(count(hear(landingCourse({sink:1}),{fps:30,seconds:400}).heard,"impact"),2);
});
test("a touchdown grows with the sink rate and has an end",()=>{
  assert.equal(impactOf(0),0);assert.equal(impactOf(3),1);assert.ok(impactOf(50)<=1.25);
  for(let v=.1;v<6;v+=.1)assert.ok(impactOf(v+.1)>=impactOf(v));
  const a=readFlight(at({h:1,v:60})),b=readFlight(at({v:60})),list=[];a.sink=1;a.wheel=[0,0,0];flightEvents(a,b,n=>list.push(n));assert.ok(list.includes("touchMain")&&list.includes("screech"));
  list.length=0;flightEvents(b,b,n=>list.push(n));assert.deepEqual(list,[]);
});
test("practice has no creaking panels",()=>{
  const play=calm=>{const heard=[],r=steady(8);let clock=0;const f=createFlight({now:()=>clock,strike:([n])=>heard.push(n)});f.setCalm(calm);for(;clock<40;clock+=.02){r.step();f.read(r.s,{weather:"clear",ear:0,open:0});}return heard;};
  assert.ok(play(false).includes("creak"));const calm=play(true);assert.ok(!calm.includes("creak")&&calm.includes("joint"));
});

// ---- around it ----
test("wind and apron stay behind on the ground, and a gust is heard when it blows",()=>{
  assert.deepEqual(aroundLevels(readFlight(withBothEngines())),{apron:1,wind:1,gust:1,rain:1});
  const high=aroundLevels(readFlight(at({v:80,kt:160,h:400})));assert.equal(high.apron,0);assert.equal(high.wind,0);
  assert.deepEqual(windLevels(null),{wind:1,gust:1});assert.deepEqual(windLevels({speed:14,mean:14,gust:0}),{wind:1,gust:1});
  const gust=windLevels({speed:25,mean:14,gust:1});assert.ok(gust.gust>gust.wind&&gust.wind>1.5&&gust.gust<=2.6);assert.ok(windLevels({speed:0,mean:14,gust:0}).wind>=.5);
});
test("who stands still hears the aircraft late: higher before it passes, lower after it",()=>{
  const at=[0,0,0],ear=x=>[x,0,30],info={};
  seenBySound(at,ear(-300),[-75,0,0],info);const before={...info};seenBySound(at,ear(300),[-75,0,0],info);
  assert.ok(info.pitch!==before.pitch);const [low,high]=[info.pitch,before.pitch].sort((a,b)=>a-b);
  assert.ok(Math.abs(high-1/(1-75/340))<.02&&Math.abs(low-1/(1+75/340))<.02);assert.ok(info.late>0&&before.late>0);
  assert.equal(wayTo("jet1",[0,0,40,0,0,0]).pitch,1);
  // Flying forwards the air moves backwards past the aircraft: an ear ahead is one that the aircraft comes to.
  assert.ok(wayTo("jet1",[-200,0,40,0,0,0],0,[-75,0,0]).pitch>1&&wayTo("jet1",[260,0,40,0,0,0],0,[-75,0,0]).pitch<1);
});
test("the sounds are made ready when the aircraft begins to move, not before",()=>{
  assert.equal(flightNear(initialState()),false);assert.equal(flightNear(withBothEngines()),false);
  assert.equal(flightNear(at({v:1})),true);const s=withBothEngines();s.engines[0].n1=30;assert.equal(flightNear(s),true);
});
