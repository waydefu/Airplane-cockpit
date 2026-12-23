// SPDX-License-Identifier: GPL-2.0-only
// Wings, engines, struts, flight deck, spray and smoke: from the real rules of the way out, and from the course of a landing.
import test from "node:test";
import assert from "node:assert/strict";
import {BEND_GLSL,NOZZLE,bendPoint} from "../src/airframe-bend-logic.mjs";
import {CLOUD_NUMBERS,MOST_CLOUDS,cloudsOf,createAirframeMotion,createSwing,flightOf} from "../src/airframe-motion-logic.mjs";
import {SLAB,roadBetween} from "../src/road-logic.mjs";
import {STRUT_TRAVEL,WHEELBASE,groundPitch,parkedAirframe,writeAirframe} from "../src/airframe-logic.mjs";
import {skip} from "../src/clock-logic.mjs";
import {routeGoal,standingAt} from "../src/motion-logic.mjs";
import {initialState} from "../src/sim.mjs";
import {windAt} from "../src/wind-logic.mjs";
import {landing} from "./landing-kit.mjs";
import {STEP,landingCourse} from "./landing-course.mjs";
import {readyToLeave,rolling,stepsOf} from "./motion-kit.mjs";
import {startDeparture} from "../src/departure-logic.mjs";

const DEGREE=Math.PI/180,STILL={from:90,mean:0,speed:0,gust:0},near=(a,b,most,what)=>assert.ok(Math.abs(a-b)<=most,what+": "+a+" is not "+b);
const NONE=[0,0,0,0],moved=(p,tips,engines=NONE)=>bendPoint(p,tips,engines);
const length=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));

test("the wing bends from its root to its tip and takes along what hangs on it; body and tail stay",()=>{
  for(const p of [[14,-1.6,1.9],[20,1.5,0],[33,1.2,6.2],[33,7,0],[28,1.5,-3]])assert.deepEqual(moved(p,[.6,.6]),p);
  const tip=moved([18.6,.15,17.9],[.6,.4]);near(tip[1],.75,1e-9,"left tip");near(moved([18.6,.15,-17.9],[.6,.4])[1],.55,1e-9,"right tip");
  near(moved(NOZZLE,[.6,0])[1]-NOZZLE[1],.057,.003,"engine");near(moved([16,-.4,9.94],[.6,0])[1]+.4,.213,.01,"half way");
  // The sharklet leans inwards by the slope of the tip, the engine swings outwards.
  near(moved([19.4,2.4,17.9],[.6,0])[2],17.9-.05*2.2,.01,"top of the sharklet");assert.ok(moved(NOZZLE,[.6,0])[2]>NOZZLE[2]);
  near(moved([19.4,2.4,-17.9],[0,.6])[2],-17.9+.05*2.2,.01,"right sharklet");
});
test("an engine stays an engine: it turns with the wing and is not pulled apart",()=>{
  const ring=[...Array(8).keys()].map(i=>[10,-2.2+Math.cos(i)*1.1,5.76+Math.sin(i)*1.1]);
  for(const a of ring)for(const b of ring)near(length(moved(a,[.7,0]),moved(b,[.7,0])),length(a,b),.01,"distance");
  // On its pylon it moves as a whole, but nothing of the wing above it does.
  assert.deepEqual(moved([10,-2.2,5.76],[0,0],[.006,.003,0,0]).map(x=>+x.toFixed(6)),[10,-2.194,5.763]);
  assert.deepEqual(moved([10,-2.2,-5.76],[0,0],[.006,.003,0,0]),[10,-2.2,-5.76]);
  assert.deepEqual(moved([15,-.9,5.76],[0,0],[.006,.003,0,0]),[15,-.9,5.76]);
});

test("the graphics card bends by the same numbers as the rules",()=>{
  // The shader uses single numbers only, so with a few words exchanged it is JavaScript.
  const body=BEND_GLSL.slice(BEND_GLSL.indexOf("{")).replace(/\b(float|bool) /g,"let ");
  const smoothstep=(a,b,x)=>{const k=Math.min(1,Math.max(0,(x-a)/(b-a)));return k*k*(3-2*k);},mix=(a,b,k)=>a+(b-a)*k;
  const bend=Function("place","normal","tips","engines","abs","min","smoothstep","mix",body),tips=[.61,.43],engines=[.006,-.003,.002,.005];
  let count=0;
  for(let x=6;x<36;x+=.37)for(let y=-3.5;y<2.6;y+=.41)for(let z=-18;z<=18;z+=.31){
    const place={x,y,z},normal={x:0,y:1,z:0};
    bend(place,normal,{x:tips[0],y:tips[1]},{x:engines[0],y:engines[1],z:engines[2],w:engines[3]},Math.abs,Math.min,smoothstep,mix);
    const p=bendPoint([x,y,z],tips,engines);assert.ok(Math.abs(p[1]-place.y)<2e-5&&Math.abs(p[2]-place.z)<2e-5,[x,y,z].join()+": "+p+" and "+place.y+","+place.z);
    // The normal of a flat wing leans against the slope: inwards, on both sides.
    if(place.y>y+.01)assert.ok(normal.z*z<=0);count++;
  }
  assert.ok(count>50000);
});
test("a swing is the same whatever was asked in between, and a blow inside a picture counts from its own moment",()=>{
  const a=createSwing(1.74,.03),b=createSwing(1.74,.03);
  a.kick(1,.1);a.kick(1.3,-.05,.01);b.kick(1,.1);for(let t=1;t<1.3;t+=.007)b.at(t);b.kick(1.3,-.05,.01);
  for(let t=1.3;t<5;t+=.1)near(a.at(t),b.at(t),1e-12,"at "+t);
  assert.equal(Math.abs(createSwing(1,.1).at(9)),0,"never kicked");
  const c=createSwing(1.74,.08);c.kick(0,1);near(c.at(1/1.74/4),1/(2*Math.PI*1.74)*Math.exp(-.08*Math.PI/2),1e-3,"first peak");
  c.damp(2,.03);const before=c.at(1.999);near(before,c.at(2.0),.002,"no jump at another damping");
});

/** Runs a flight for `seconds` of real time at this many pictures a second and calls look(shown, flight, t) after each. */
function film(flight,seconds,rate,{factor=1,wind=()=>STILL,calm=false,practice=false,wet=false,from=0}={},look=()=>{}){
  const motion=createAirframeMotion({calm}),steps=stepsOf(flight),now={},{s}=flight;
  for(let i=0;i<=seconds*rate;i++){
    const t=from+i/rate;if(i)skip(flight.clock,factor/rate,steps);
    look(motion.update(flightOf(s,now),t,wind(t),{practice,wet,hurry:factor}),now,t,i);
  }
  return motion;
}
const rainy=t=>windAt("rain",t);

test("parked in a light wind nothing moves at all; in the rain gusts the tips move by millimetres to a few centimetres",()=>{
  const s=initialState(),flight=flightOf(s),calmDay=createAirframeMotion(),gusty=createAirframeMotion();let most=0,least=0;
  for(let t=0;t<3600;t+=.05){
    const a=calmDay.update(flight,t,windAt("clear",t));assert.ok([...a.tips,...a.engines,a.events.length].every(x=>x===0),"at "+t);
    const b=gusty.update(flight,t,rainy(t),{wet:true});for(const tip of b.tips){most=Math.max(most,tip);least=Math.min(least,tip);}
    assert.ok(Math.abs(b.sway.roll)<=.05*DEGREE&&b.sway.up===0&&b.sway.pitch===0);
  }
  assert.ok(most>.01&&most<.03&&least>-.02,"from "+least+" to "+most);
});
test("the way out is the same at 30, 60 and 144 pictures a second",()=>{
  const seen=rate=>{const out=[];film(rolling(64000),60,rate,{wind:rainy},(a,f,t,i)=>{if(i%(rate/2)===0)out.push([...a.tips,a.sway.up,a.sway.pitch,a.sway.roll,f.height]);});return out;};
  const [slow,middle,fast]=[30,60,144].map(seen);assert.equal(slow.length,121);assert.ok(slow.at(-1)[5]>100,"flying at "+slow.at(-1)[5]);
  slow.forEach((row,i)=>row.forEach((x,k)=>{near(x,middle[i][k],.002,"30 and 60, "+i/2+" s, "+k);near(fast[i][k],middle[i][k],.002,"144 and 60, "+i/2+" s, "+k);}));
});
test("the tips rise with the lift: 5 cm to 25 cm in the roll, about 55 cm after lift-off, more while it is pulled up",()=>{
  let roll=0,most=0,late=0,jump=0,before=null;
  film(rolling(64000),60,60,{wind:t=>windAt("clear",t)},(a,f)=>{
    if(f.height===0&&f.pitch===0)roll=a.tips[0];most=Math.max(most,a.tips[0]);late=a.tips[0];
    if(before!==null)jump=Math.max(jump,Math.abs(a.tips[0]-before));before=a.tips[0];
  });
  assert.ok(roll>.05&&roll<.25,"end of the roll "+roll);near(late,.53,.06,"climb");assert.ok(most>late&&most<.72,"most "+most);assert.ok(jump<.02,"jump "+jump);
});
test("in rain gusts the climbing wing moves by some centimetres, never by more than 15",()=>{
  let most=0,sum=0,count=0;
  film(rolling(64000),80,30,{wind:rainy},(a,f)=>{if(f.height<30)return;const x=a.tips[0]-8.4e-7*f.lift;most=Math.max(most,Math.abs(x));sum+=x*x;count++;});
  assert.ok(most>.03&&most<.15,"most "+most);assert.ok(Math.sqrt(sum/count)>.008,"usual "+Math.sqrt(sum/count));
});

/** The aircraft leaves the stand and taxis: from the push-back to the stop in front of the runway. */
function taxiing(){const flight=readyToLeave();startDeparture(flight.s);while(flight.s.departure.stage!=="taxi")skip(flight.clock,.5,stepsOf(flight));return flight;}
test("each joint comes once, in its order, at every rate and every speed of time, and the wing stays within 5 cm",()=>{
  const seen=(rate,factor)=>{
    const joints=[];let most=0;
    film(taxiing(),160/factor,rate,{factor},(a,f)=>{
      for(const e of a.events)if(e.kind!=="creak")joints.push(e.wheels+" "+e.kind);
      most=Math.max(most,Math.abs(a.tips[0]));assert.ok(Math.abs(a.sway.up)<=.015&&Math.abs(a.sway.pitch)<.1*DEGREE);
    });return {joints,most};
  };
  const real=seen(60,1),quick=seen(60,16),slow=seen(30,4);
  assert.ok(real.joints.length>150,"joints "+real.joints.length);
  assert.ok(real.joints.every(x=>/joint$/.test(x)),"concrete all the way");
  const count=(list,who)=>list.filter(x=>x.startsWith(who)).length;
  for(const other of [quick,slow])for(const who of ["nose","main"])near(count(other.joints,who),count(real.joints,who),1,who);
  assert.ok(real.most>.004&&real.most<.05,"1 "+real.most);assert.ok(quick.most<.05,"16 "+quick.most);
});
test("joints and lamps lie where the metres say, and a joint in the middle of a picture has its own moment",()=>{
  const s=initialState(),motion=createAirframeMotion(),now=flightOf(s);Object.assign(now,{speed:8,pavement:"slabs",rolled:SLAB*10-1});
  motion.update(now,5,STILL);now.rolled+=2;const [main]=motion.update(now,5.25,STILL).events.filter(e=>e.wheels==="main");
  near(main.at,5.125,1e-9,"half way");
  now.pavement="runway";now.centred=true;now.lampsFrom=777;const [lamp]=roadBetween(now,1000,2000).filter(h=>h.kind==="lamp");
  const row=(lamp.at+WHEELBASE-777)/30;assert.ok(Math.abs(row-Math.round(row))<1e-6,"every 30 m along the runway, met by the nose wheel");
  now.rolled=lamp.at-.01;motion.jumped();motion.update(now,6,STILL);now.rolled+=.02;assert.deepEqual(motion.update(now,6.1,STILL).events.filter(e=>e.kind==="lamp").map(e=>e.wheels),["nose"]);
  now.centred=false;assert.ok(roadBetween(now,1000,2000).every(h=>h.kind!=="lamp"&&h.kind!=="joint"),"asphalt has no regular joints, and beside the centre line there are no lamps");
  now.pavement="";now.rolled+=50;assert.equal(motion.update(now,12,STILL).events.length,0);
});
/** Rolls straight on at a steady speed: the tip in m from 5 s on, and the events. */
function roll(v,{hurry=1,rate=60,seconds=240,calm=false,wind=STILL,pavement="slabs"}={}){
  const flight={...flightOf(initialState()),speed:v,airspeed:v,pavement,centred:true,lampsFrom:0},motion=createAirframeMotion({calm}),events=[];let most=0,sum=0,n=0;
  for(let i=0;i<=seconds*rate;i++){
    flight.rolled=v*hurry*i/rate;const a=motion.update(flight,i/rate,wind,{hurry});events.push(...a.events.map(e=>({...e})));
    if(i>5*rate){most=Math.max(most,Math.abs(a.tips[0]));sum+=a.tips[0]**2;n++;}
  }return {most,usual:Math.sqrt(sum/n),events};
}
test("taxiing at 8 m/s the tips move by one to three centimetres, slower by less, and time that runs faster does not shake them more",()=>{
  const by=Object.fromEntries([1,2,4,8].map(v=>[v,roll(v)]));
  assert.ok(by[8].most>.01&&by[8].most<.03,"8 m/s: "+by[8].most);assert.ok(by[8].usual>.004&&by[8].usual<.01,"usual "+by[8].usual);
  assert.ok(by[1].most<.003&&by[2].most<by[4].most&&by[4].most<by[8].most,JSON.stringify([1,2,4].map(v=>by[v].most)));
  for(const hurry of [4,16]){const {usual,most}=roll(8,{hurry,seconds:120});assert.ok(usual<1.6*by[8].usual&&most<.04,hurry+" times: "+usual+", "+most);}
  for(const v of [20,45,75])assert.ok(roll(v,{pavement:"runway",seconds:100}).most<=.05,"on the runway at "+v);
});
test("the trim creaks with the real wings: not at rest, not at a crawl, at most three times a second, the same at every rate and with less motion",()=>{
  const creaks=o=>o.events.filter(e=>e.kind==="creak"),times=o=>creaks(o).map(e=>+e.at.toFixed(6));
  assert.equal(creaks(roll(0)).length,0);assert.equal(creaks(roll(2)).length,0);
  const taxi=roll(8);assert.ok(creaks(taxi).length>=4&&creaks(taxi).length<=60,"in four minutes "+creaks(taxi).length);
  for(const rate of [30,144])assert.deepEqual(times(roll(8,{rate})),times(taxi));assert.deepEqual(times(roll(8,{calm:true})),times(taxi));
  for(const o of [roll(8,{hurry:16,seconds:60}),roll(10.6)]){const t=times(o);for(let i=1;i<t.length;i++)assert.ok(t[i]-t[i-1]>=.333,"too close");}
  const air={...flightOf(initialState()),height:300,speed:80,airspeed:80,lift:620000},heard=[];
  for(const wind of [STILL,windAt("rain",10)]){const m=createAirframeMotion();let n=0;for(let i=0;i<3600;i++){air.rolled=80*i/60;n+=m.update(air,i/60,wind).events.length;}heard.push(n);}
  assert.equal(heard[0],0,"still air");assert.ok(heard[1]>=1&&heard[1]<60,"gusts "+heard[1]);
});
test("a clock that is set back gives numbers, not nonsense",()=>{
  for(const back of [1,60,900,1800,1e6]){
    const flight={...flightOf(initialState()),speed:8,pavement:"slabs"},motion=createAirframeMotion();
    for(let i=0;i<600;i++){flight.rolled=8*i/60;motion.update(flight,2e6+i/60,windAt("rain",i/60));}
    for(const t of [0,.02,.04]){const a=motion.update(flight,2e6-back+t,STILL);assert.ok([...a.tips,a.sway.up,a.sway.pitch,a.sway.roll,a.wingSpeed].every(x=>Number.isFinite(x)&&Math.abs(x)<.05),back+" s back: "+a.tips);}
  }
});
test("put somewhere else, nothing swings on and no joint is made up",()=>{
  const s=initialState(),motion=createAirframeMotion();s.motion=standingAt(500,500);motion.update(flightOf(s),1,STILL);
  s.motion=standingAt(routeGoal("lineUp"),routeGoal("lineUp"));const a=motion.update(flightOf(s),1.02,STILL);assert.deepEqual([a.events,a.tips],[[],[0,0]]);
  s.motion=standingAt(500,500);assert.deepEqual(motion.update(flightOf(s),1.04,STILL).events,[]);
});
test("less motion: no swing, no shake, no sway, but the bend of the lift and the events stay; practice keeps the flight deck still only",()=>{
  const joints=[];let shaken=0;
  film(rolling(64000),50,30,{wind:rainy,calm:true},(a,f)=>{near(a.tips[0],8.4e-7*f.lift,1e-9,"tip");assert.ok([a.tips[0]-a.tips[1],...a.engines,a.sway.up,a.sway.pitch,a.sway.roll,a.wingSpeed].every(x=>x===0));joints.push(...a.events);});
  assert.ok(joints.some(e=>e.kind==="lamp")&&joints.some(e=>e.kind==="crack")&&joints.some(e=>e.kind==="liftOff"));
  film(rolling(64000),50,30,{wind:rainy,practice:true},(a,f)=>{assert.ok([a.sway.up,a.sway.pitch,a.sway.roll].every(x=>x===0));shaken=Math.max(shaken,Math.abs(a.tips[0]-8.4e-7*f.lift));});
  assert.ok(shaken>.02);
});
test("an engine shakes on its pylon only while it runs up or down through one band, not at idle and not at take-off",()=>{
  const flight=flightOf(initialState()),motion=createAirframeMotion(),most=n1=>{flight.n1=[n1,0];let x=0;for(let t=0;t<2;t+=.01)x=Math.max(x,...motion.update(flight,motion.t=(motion.t||0)+.01,STILL).engines.map(Math.abs));return x;};
  assert.equal(most(0),0);assert.ok(most(9)>.0055&&most(9)<=.006);for(const n1 of [2.9,15.1,19,40,88])assert.equal(most(n1),0,"N1 "+n1);
});
test("the flight deck sways by hundredths of a degree on the ground and by a few tenths at most in gusts",()=>{
  let pitch=0,roll=0,up=0;film(rolling(64000),90,30,{wind:rainy},a=>{pitch=Math.max(pitch,Math.abs(a.sway.pitch));roll=Math.max(roll,Math.abs(a.sway.roll));up=Math.max(up,Math.abs(a.sway.up));});
  assert.ok(pitch>.03*DEGREE&&pitch<.3*DEGREE,"pitch "+pitch/DEGREE);assert.ok(roll>.05*DEGREE&&roll<.35*DEGREE,"roll "+roll/DEGREE);assert.ok(up>.0005&&up<.015,"up "+up);
});
test("torn air beats on spoilers and flaps in fast air only",()=>{
  const flight=flightOf(initialState()),motion=createAirframeMotion(),of=more=>motion.update({...flight,...more},1,STILL).buffet;
  assert.equal(of({indicated:0,spoilers:1}),0);assert.ok(of({indicated:69,spoilers:1,flaps:1})>.9);assert.ok(of({indicated:69,flaps:1})>.3);assert.equal(of({indicated:69,flaps:.25}),0);
});

test("braking lowers the nose, speeding up lifts it, and the nose wheel stays on the ground all the time",()=>{
  // The height of the tyre of the nose wheel above the runway: body, pitch, and how far its strut is out.
  const gap=(m,a)=>m.height+(m.pitch+groundPitch(a))*WHEELBASE-STRUT_TRAVEL[0]*(1-a.compression[0]);
  const flight=rolling(64000),parts=parkedAirframe();let highest=0,off=0;
  for(let i=0;i<40*50;i++){
    skip(flight.clock,.02,stepsOf(flight));writeAirframe(parts,flight.s,.02);const {motion:m}=flight.s;
    if(m.height===0&&m.pitch<.018){highest=Math.max(highest,groundPitch(parts));off=Math.max(off,Math.abs(gap(m,parts)));}
  }
  near(highest/DEGREE,.17,.01,"nose up in the roll");assert.ok(off<.02,"the nose wheel is off by "+off);
  const at=landing(),s={...initialState(),flaps:40};let lowest=0;off=0;const air=parkedAirframe();
  for(let t=-3;t<25;t+=.02){
    const {motion}=at(t);s.motion=motion;writeAirframe(air,s,t===-3?Infinity:.02);
    if(t>5){lowest=Math.min(lowest,groundPitch(air));off=Math.max(off,Math.abs(gap(motion,air)));}
    // The main tyres are on the ground from the first contact on, and never in it.
    const main=motion.height-STRUT_TRAVEL[1]*(1-air.compression[1]);assert.ok(main>-.01,"at "+t+": "+main);if(t>0)assert.ok(main<.01);
  }
  near(lowest/DEGREE,-.36,.03,"nose down when braking");assert.ok(off<.002,"off "+off);
});

test("a landing: the wings sink on, swing by 5 to 15 cm, are straight after seconds; and the rates agree",()=>{
  const seen=(rate,sink)=>{
    const at=landing({sink}),motion=createAirframeMotion(),out=[],events=[];let before=null,jump=0,swing=0,late=0;
    for(let i=0;i<=30*rate;i++){
      const t=i/rate-6,{flight}=at(t),a=motion.update(flight,100+t,STILL);events.push(...a.events);
      if(before!==null)jump=Math.max(jump,Math.abs(a.tips[0]-before)*rate);before=a.tips[0];
      if(t>0)swing=Math.max(swing,8.4e-7*flight.lift-a.tips[0]);if(t>12&&t<15)late=Math.max(late,Math.abs(a.tips[0]-8.4e-7*flight.lift));
      if(i%(rate/2)===0)out.push(a.tips[0]);
    }
    return {out,events,jump,swing,late};
  };
  const soft=seen(60,.6),usual=seen(60,1),firm=seen(60,1.6);
  assert.ok(soft.swing>.04&&soft.swing<usual.swing&&usual.swing<firm.swing&&firm.swing<.16,[soft,usual,firm].map(x=>x.swing.toFixed(3)).join());
  assert.ok(usual.jump<2.2,"m/s "+usual.jump);assert.ok(usual.late<.012,"after twelve seconds "+usual.late);
  for(const rate of [30,144])seen(rate,1).out.forEach((x,i)=>near(x,usual.out[i],.003,rate+" at "+(i/2-6)));
  const [main,nose]=usual.events.filter(e=>e.kind==="touchdown");assert.deepEqual([main.wheels,nose.wheels],["main","nose"]);
  near(main.at,100,.002,"moment");near(main.size,1,.05,"sink rate");assert.ok(nose.at>102&&nose.at<104.6&&nose.size>0&&nose.size<1.5,"nose "+nose.size);
});

test("a hard blow stays within bounds, and lift that ends at once lets the wing swing down instead of jumping",()=>{
  const {flight}=landing()(-1),motion=createAirframeMotion(),lift=620000,now={...flight,sink:12,height:.3,pitch:.01,lift};
  let t=1,most=0;motion.update(now,t,STILL);now.height=.25;
  for(;t<3;t+=1/60){for(const tip of motion.update(now,t+1/60,STILL).tips)most=Math.max(most,Math.abs(tip-8.4e-7*lift));}
  assert.ok(most>.17&&most<=.2,"most "+most);
  const soft=createAirframeMotion();now.sink=0;now.height=.01;soft.update(now,1,STILL);const before=soft.update(now,1.02,STILL).tips[0];
  Object.assign(now,{height:0,lift:520000});near(soft.update(now,1.021,STILL).tips[0],before,.01,"the moment of the last centimetre");
  let least=1;for(t=1.021;t<4;t+=.01)least=Math.min(least,soft.update(now,t,STILL).tips[0]);
  assert.ok(least<8.4e-7*520000-.02,"it swings through");near(soft.update(now,30,STILL).tips[0],8.4e-7*520000,.001,"and rests there");
});

const clouds=(at,times,{wet,wind=STILL,rate=60}={})=>{
  const motion=createAirframeMotion(),out=new Float32Array(MOST_CLOUDS*CLOUD_NUMBERS),list=[];
  for(let i=0;i<=(times[1]-times[0])*rate;i++){
    const t=times[0]+i/rate,{flight}=at(t),shown=motion.update(flight,100+t,wind,{wet:wet>0}),n=cloudsOf(flight,shown,100+t,wind,wet,out);
    list.push({t,rolled:flight.rolled,clouds:Array.from({length:n},(_,k)=>[...out.subarray(k*CLOUD_NUMBERS,(k+1)*CLOUD_NUMBERS)])});
  }return list;
};
const dense=row=>row.clouds.reduce((sum,c)=>sum+c[4],0);
test("on a dry runway tyres smoke when they touch, behind the main wheels only, and it is gone after four seconds",()=>{
  const rows=clouds(landing(),[-2,6],{wet:0});
  for(const {t,clouds:list} of rows){
    if(t<=0||t>4.25)assert.equal(list.length,0,"at "+t);
    for(const [x,y,z,size,much,,smoke] of list){assert.equal(smoke,1);assert.ok(x>12&&Math.abs(z)>3&&Math.abs(z)<4.8&&y>.3&&y<3&&size>=1&&size<=3&&much>0&&much<=.5,[x,y,z].join());}
  }
  const peak=rows.reduce((a,b)=>dense(b)>dense(a)?b:a);assert.ok(peak.t>.1&&peak.t<.6&&dense(peak)>1.5,"at "+peak.t+": "+dense(peak));
  // It stays where it was made while the aircraft goes on.
  const early=rows.find(r=>r.t>1),later=rows.find(r=>r.t>2);near(later.clouds[0][0]-early.clouds[0][0],later.rolled-early.rolled,.3,"left behind");
});
test("smoke and spray stay behind the wheels in a landing that only gives the state of the program",()=>{
  for(const wet of [0,1]){
    const course=landingCourse({sink:1.2}),{s}=course,motion=createAirframeMotion(),flight={},out=new Float32Array(MOST_CLOUDS*CLOUD_NUMBERS);let seen=0,before=-Infinity;
    for(let k=0;course.stage!=="stand";k++){
      course.step();const t=k*STEP,shown=motion.update(flightOf(s,flight),t,STILL,{wet:wet>0});
      assert.ok(flight.rolled>=before,"the way only grows, "+course.stage);before=flight.rolled;
      if(course.stage==="rollout"&&s.motion.u>=0)assert.equal(flight.pavement,"runway");if(course.stage==="taxi"&&s.motion.v>30)assert.equal(flight.pavement,"slabs");
      const n=cloudsOf(flight,shown,t,STILL,wet,out);seen=Math.max(seen,n);
      // The main wheels are 15.34 m behind the origin of the aircraft, the nose wheel 12.64 m further ahead. While the tyre still slides, smoke is made below it.
      for(let i=0;i<n;i++)assert.ok(out[i*CLOUD_NUMBERS]>(wet?2.6:15.3),course.stage+": a cloud at "+out[i*CLOUD_NUMBERS]);
    }
    assert.ok(seen>=10,"clouds "+seen);
  }
});
test("a wet runway gives spray that grows with the speed, none in the air and none from a slow taxi, and no smoke",()=>{
  const rows=clouds(landing(),[-2,39],{wet:1});
  for(const {t,clouds:list} of rows){
    assert.ok(list.length<=MOST_CLOUDS);if(t<0)assert.equal(list.length,0);
    for(const [,y,,size,much,,smoke] of list){assert.equal(smoke,0);assert.ok(y>0&&y<3.6&&size<5.5&&much<=.55,[y,size,much].join());}
  }
  const at=t=>dense(rows.find(r=>r.t>=t));assert.ok(at(6)>at(1)&&at(6)>at(20)&&at(20)>0,[at(1),at(6),at(20)].join());assert.ok(at(38.5)<.15,"taxi "+at(38.5));
  for(let i=1;i<rows.length;i++)assert.ok(Math.abs(dense(rows[i])-dense(rows[i-1]))<.8,"jumps at "+rows[i].t);
  assert.equal(clouds(landing(),[5,6],{wet:0}).at(-1).clouds.filter(c=>c[6]===0).length,0);
});
test("after lift-off the last spray stays behind",()=>{
  const out=new Float32Array(MOST_CLOUDS*CLOUD_NUMBERS);let left=null,after=[];
  film(rolling(64000),55,60,{wet:true},(a,f,t)=>{if(left===null&&f.height>STRUT_TRAVEL[1])left=t;if(left!==null&&t>left+.02)after.push([t-left,cloudsOf(f,a,t,STILL,1,out),out[0]]);});
  assert.ok(after[0][1]>5&&after.find(x=>x[0]>.6)[1]===0,JSON.stringify(after.slice(0,60).map(x=>x[1])));
  for(const [age,n,x] of after)if(n)assert.ok(x>age*60,"beside the aircraft");
});
