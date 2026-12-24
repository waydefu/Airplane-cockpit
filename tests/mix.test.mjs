// SPDX-License-Identifier: GPL-2.0-only
// The mix without Web Audio: limiter, background during speech, the airframe, distance and direction.
// The rendered result, with real nodes, is measured by tests/browser-sound.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import {CEILING,CROSSING,DUCK,FIRST_EAR,FIRST_HEAD,LIMITER,SOURCES,UNDER_SPEECH,VOICE,arrivalPlan,ceiling,duckPlan,hull,lateFade,leavingPlan,levelAt,makeUp,openness,riseOf,shade,speechLevel,wayTo} from "../src/mix-logic.mjs";
import {behind,loudness,weigh} from "../src/loudness-logic.mjs";
import {views} from "../src/views.mjs";
import {ENGINE,VEHICLES} from "../src/ground-layout.mjs";
import {outsideViews,writeOutsidePose} from "../src/views-outside.mjs";
import {initialState,advance,operateDoor} from "../src/sim.mjs";
const db=v=>20*Math.log10(v);

test("the ceiling leaves quiet sound alone, never bends back and never reaches full scale",()=>{
  for(const x of [0,1e-6,.1,-.4,CEILING.from])assert.equal(ceiling(x),x);
  let last=-Infinity;for(let x=-CEILING.range;x<=CEILING.range;x+=.01){const y=ceiling(x);assert.ok(y>=last);assert.ok(Math.abs(y)<=CEILING.to&&CEILING.to<1);last=y;}
  assert.equal(ceiling(-2),-ceiling(2));
});
test("the gain that the compressor adds by itself is known",()=>{
  assert.equal(LIMITER.knee,0,"with a knee the curve and its make-up gain would be others");
  assert.ok(Math.abs(db(makeUp({threshold:-8,ratio:12}))-4.4)<.01);assert.ok(Math.abs(db(makeUp())-1.1)<.01);assert.equal(makeUp({threshold:0,ratio:12}),1);
});
test("one voice at the peak of its file passes the limiter as it is",()=>{
  const loudest=10**(-1.4/20); // the highest peak of public/audio/atc and chatter; most are at -2 dBFS
  assert.ok(db(loudest)-LIMITER.threshold<=.6+1e-9);assert.ok(Math.abs(db(ceiling(loudest)/loudest))<.2);
});
test("the background steps back while somebody speaks and returns gently",()=>{
  assert.equal(levelAt([],5),1,"nobody speaks: nothing changes");assert.deepEqual(duckPlan([],5,5),[],"a stop without speech changes nothing");
  const plan=duckPlan([],10,14);
  assert.equal(levelAt(plan,10),1);assert.equal(levelAt(plan,10+DUCK.down),DUCK.level);assert.equal(levelAt(plan,14.7),DUCK.level);assert.equal(levelAt(plan,17),1);
  for(let t=9;t<17;t+=.05)assert.ok(levelAt(plan,t+.05)-levelAt(plan,t)<.03,"no jump up");
  // The next line begins in the pause: the level stays down.
  const next=duckPlan(plan,14.5,18);for(let t=14.5;t<18.7;t+=.1)assert.ok(Math.abs(levelAt(next,t)-DUCK.level)<1e-9);
  // Stopped in the middle, and while it was still going down.
  for(const at of [12,10.05]){const stop=duckPlan(plan,at,at);assert.equal(levelAt(stop,at),levelAt(plan,at));assert.equal(levelAt(stop,at+DUCK.hold+DUCK.up+.01),1);}
  // Again while it returns: goes on from where it is.
  assert.ok(Math.abs(levelAt(duckPlan(plan,15.4,20),15.4)-levelAt(plan,15.4))<1e-9);
  // The first line was beside the engines and the next one is not, whenever it begins and however short it is: never suddenly loud.
  const deep=duckPlan([],10,14,DUCK.least);
  for(const at of [10.05,12,14.5,14.9,15.3,16])for(const seconds of [.2,1,5]){
    const next=duckPlan(deep,at,at+seconds,DUCK.level);assert.ok(Math.abs(levelAt(next,at)-levelAt(deep,at))<1e-9);assert.equal(next.at(-1)[1],1);
    for(let i=1;i<next.length;i++)assert.ok(next[i][0]>next[i-1][0],"time goes on");
    for(let t=at;t<at+seconds;t+=.05){assert.ok(db(levelAt(next,t+.5)/levelAt(next,t))<(t+.5<at+seconds+DUCK.hold?4.1:6),"from "+at+" at "+t);assert.ok(levelAt(next,t)<=Math.max(DUCK.level,levelAt(deep,at))+1e-9);}
  }
});
test("the airframe muffles, and lets in as much as the doors are really open",()=>{
  const s=initialState();assert.equal(openness(s),0);assert.equal(openness(null),0);
  assert.ok(Math.abs(db(hull(0).gain)+14)<.01);assert.equal(hull(0).cutoff,900);
  operateDoor(s,"L1");let last=0,lastWay=hull(0);
  for(let i=0;i<30&&s.doors.L1<1;i++){
    advance(s,.25);const o=openness(s),way=hull(o);assert.equal(o,s.doors.L1);
    assert.ok(o>last&&way.gain>lastWay.gain&&way.cutoff>lastWay.cutoff);last=o;lastWay=way;
  }
  assert.equal(last,1);assert.ok(Math.abs(hull(1).cutoff-4000)<1e-6);assert.ok(hull(1).gain<1,"still quieter than outside");
  const far=initialState();far.doors.R4=1;assert.ok(openness(far)>.2&&openness(far)<.6,"the rear doors are far from the flight deck");
  const hold=initialState();hold.doors.cargoFwd=1;assert.equal(openness(hold),0);
  assert.equal(openness({...initialState(),cockpitWindows:[0,.7]}),.7,"a window counts as soon as somebody adds one");
});
test("inside, only what is outside goes through the airframe",()=>{
  for(const name of Object.keys(SOURCES)){
    const shut=wayTo(name,null,0),open=wayTo(name,null,1);
    if(SOURCES[name].hull)assert.ok(shut.gain<.25&&shut.cutoff<1000&&open.gain>shut.gain,name);
    else assert.deepEqual(shut,open,name);
  }
  assert.ok(wayTo("engine1",null).pan<0&&wayTo("engine2",null).pan>0,"engine 1 is on the left");
  assert.ok(wayTo("apu",null).cutoff<3000,"the APU is 35 m behind, at the other end of the cabin");
});
test("the sources are where the pictures show them",()=>{
  for(const i of [0,1]){
    const side=i?-1:1;assert.deepEqual([SOURCES["engine"+(i+1)].at[0],SOURCES["engine"+(i+1)].at[2]],[ENGINE.inletX,side*ENGINE.z]);
    assert.deepEqual([SOURCES["jet"+(i+1)].at[0],SOURCES["jet"+(i+1)].at[2]],[ENGINE.nozzleX,side*ENGINE.z]);
  }
  const [x,z]=VEHICLES.gpu.path[0];assert.deepEqual([SOURCES.gpu.at[0],SOURCES.gpu.at[2]],[x,z]);
  const {p,t}=outsideViews.outFrontLeft,seat=views.captain;assert.deepEqual(FIRST_EAR,[...p,...t]);assert.deepEqual(FIRST_HEAD,[...seat.p,...seat.t]);
});
test("in every inside view each machine is on the side where it really is, and equally loud",()=>{
  const heard=Object.fromEntries(Object.entries(views).map(([id,{p,t}])=>[id,Object.fromEntries(Object.keys(SOURCES).map(n=>[n,wayTo(n,null,0,[...p,...t])]))]));
  for(const [id,{p,t}] of Object.entries(views))for(const [name,{at}] of Object.entries(SOURCES)){
    if(!at)continue;
    const angle=(x,z)=>Math.atan2(z,x),turned=angle(at[0]-p[0],at[2]-p[2])-angle(t[0]-p[0],t[2]-p[2]),{pan,gain}=heard[id][name]; // to the right when seen from above, +x aft, +z left
    assert.ok(Math.abs(pan-.35*Math.sin(turned))<1e-9,id+" "+name);assert.equal(gain,heard.captain[name].gain,id+" "+name);
  }
  assert.ok(heard.tablet.engine2.pan<0,"looking at the left tablet, the right engine is behind the left shoulder");
  assert.ok(heard.tabletRight.engine1.pan>0,"and the other way round");
  assert.ok(Math.abs(heard.captain.engine1.pan+heard.firstOfficer.engine2.pan)<1e-9,"the two seats are mirror images");
});
test("the six outside views sound different, by distance and direction",()=>{
  const LEAST=1.5; // dB, more than the step of about 1 dB that one can just hear
  for(const aspect of [2,.46]){ // a phone on its side and upright
    const heard={};for(const id of Object.keys(outsideViews)){const ear=[];writeOutsidePose(ear,id,aspect);heard[id]=Object.fromEntries(Object.keys(SOURCES).map(n=>[n,wayTo(n,ear.slice(0,6))]));}
    const loudest=name=>Object.keys(heard).sort((a,b)=>heard[b][name].gain-heard[a][name].gain)[0];
    assert.equal(loudest("engine1"),"outEngine");assert.equal(loudest("gpu"),aspect>1?"outFront":"outEngine","upright, the first of them stands further back");
    // Upright the whole tail is to be seen, from 22 m instead of 17; the view at the wing is 18 m from the APU.
    assert.equal(loudest("apu"),aspect>1?"outTail":"outWing");assert.ok(db(heard.outTail.apu.gain/heard.outWing.apu.gain)>-1,"and still it is about as loud at the tail");
    assert.ok(heard.outTail.jet1.gain>heard.outTail.engine1.gain,"behind the aircraft the jet is louder than the fan");
    assert.ok(heard.outTail.jet1.cutoff>heard.outFront.jet1.cutoff,"and brighter than from the front");
    assert.ok(heard.outTerminal.engine2.gain>heard.outTerminal.engine1.gain,"the terminal is on the right");
    // Seen from the front, the left engine is on the right of the picture; from behind it is on the left.
    assert.ok(heard.outFront.engine1.pan>heard.outFront.engine2.pan);assert.ok(heard.outTail.jet1.pan<heard.outTail.jet2.pan);
    const ids=Object.keys(heard);
    for(const a of ids)for(const b of ids)if(a<b)
      assert.ok(Object.keys(SOURCES).some(n=>Math.abs(db(heard[a][n].gain/heard[b][n].gain))>LEAST||Math.abs(heard[a][n].pan-heard[b][n].pan)>.3),a+" and "+b);
    for(const ways of Object.values(heard))for(const {gain,cutoff,pan} of Object.values(ways)){assert.ok(gain>.05&&gain<4.5);assert.ok(cutoff>=2000&&cutoff<=20000);assert.ok(Math.abs(pan)<=.8);}
  }
});
test("in the first outside view of an upright phone the machines are not lost",()=>{
  const ear=[];writeOutsidePose(ear,"outFrontLeft",.46);
  for(const name of ["engine1","jet1"])assert.ok(db(wayTo(name,ear.slice(0,6)).gain)>-5,name);
  for(const name of ["engine2","jet2"])assert.ok(db(wayTo(name,ear.slice(0,6)).gain)>-9,name+" is behind the fuselage");
  const apu=wayTo("apu",ear.slice(0,6));assert.ok(apu.gain>1&&apu.cutoff>5000,"the APU is 72 m away and still louder than in the table");
});
test("a listener right at a source gets no infinite level",()=>{
  for(const name of Object.keys(SOURCES)){const at=SOURCES[name].at||[0,0,0],way=wayTo(name,[...at,...at]);for(const v of Object.values(way))assert.ok(Number.isFinite(v)&&Math.abs(v)<=20000);assert.ok(way.gain<8);}
});
test("the fuselage stands before the far engine, more when the ground path is shut off as well",()=>{
  const right=SOURCES.engine2.at;
  assert.equal(shade(right,[2,3,-27]),0,"nothing between");assert.equal(shade(right,[-40,-1.6,0]),0,"seen past the nose");
  assert.ok(shade(right,[8.8,0,20])<-2&&shade(right,[8.8,0,20])>=-7,"straight through");
  assert.ok(shade([8.8,-1,-3],[8.8,-1,3])<=shade(right,[8.8,0,20]),"right beside the skin there is no way round");
  let last=0;for(let y=6;y>0;y-=.01){const now=shade([8.8,0,-20],[8.8,2*y,20]);assert.ok(Math.abs(now-last)<.6,"no jump while the camera moves");last=now;}assert.ok(last<-2);
});
test("speech lowers the background as far as it needs",()=>{
  assert.equal(speechLevel(-40),DUCK.level);assert.equal(speechLevel(-Infinity),DUCK.level);assert.equal(speechLevel(0),DUCK.least);
  for(const bed of [-19,-17,-15])assert.ok(Math.abs(VOICE-(bed+db(speechLevel(bed)))+UNDER_SPEECH)<1e-9,"at "+bed);
  assert.ok(speechLevel(-18,VOICE-6)<speechLevel(-18),"a voice that is turned down needs more room");
  const plan=duckPlan([],0,4,DUCK.least);for(let t=4;t<8;t+=.05)assert.ok(db(levelAt(plan,t+.5)/levelAt(plan,t))<6,"it comes back gently");
});
test("between two places nothing is missing, and nothing gets suddenly loud",()=>{
  for(const seconds of [CROSSING.seconds,CROSSING.view])for(const [a,b] of [[-25,-17],[-17,-25],[-41,-27],[-30,-30],[-28,-18],[-50,-14]]){
    const leaves=leavingPlan(0,1,seconds),comes=arrivalPlan(0,b,[{loud:a,laid:[{since:-9,plan:[[-9,1]]},{since:0,plan:leaves}]}],seconds);
    const power=(a,b,t)=>10*Math.log10(10**(a/10)*levelAt(leaves,t)**2+10**(b/10)*levelAt(comes,t)**2);
    for(let t=0;t<8;t+=.02){
      const now=power(a,b,t);assert.ok(now>Math.min(a,b)-.3,a+" to "+b+": a hole at "+t);
      assert.ok(power(a,b,t+.5)-now<CROSSING.most+1.2,a+" to "+b+": sudden at "+t);
    }
    assert.ok(Math.abs(power(a,b,b-a>4?.55+(b-a)/8:seconds)-b)<.01,a+" to "+b+": it arrives");
  }
  assert.deepEqual([riseOf(-30,-20),riseOf(-Infinity,-20),riseOf(-20,-Infinity),riseOf(-Infinity,-Infinity)],[10,40,0,0]);
  assert.equal(levelAt(leavingPlan(0,.4),0),.4,"left again at once, it goes from where it is");
  assert.deepEqual(arrivalPlan(3,-Infinity,[]),[[3,1]],"where nothing is heard yet, what comes later is not held back");
  for(const rise of [-5,0,3])assert.equal(lateFade(rise),1.5);
  for(const rise of [14,20,40]){const share=.5/lateFade(rise);assert.ok(share<=1/3&&share>=1/8);if(rise<20)assert.ok(10*Math.log10(1+(10**(rise/10)-1)*share**2)<CROSSING.most+.01);}
});
test("the loudness of a sound is that of BS.1770, before and behind a filter",()=>{
  const rate=48000,tone=hz=>Float32Array.from({length:rate},(_,i)=>Math.sin(2*Math.PI*hz*i/rate)),is=(a,b,most=.15)=>assert.ok(Math.abs(a-b)<most,a+" for "+b);
  // The standard: a full-scale tone of 997 Hz in one channel is -3.01 LUFS; on both ears it is 3 dB more.
  const one=weigh([tone(997)],rate);is(loudness([{weight:one,gain:1}]),0);is(loudness([{weight:one,gain:.5}]),-6.02);
  is(loudness([{weight:one,gain:1,way:{gain:1,cutoff:20000}}]),-3.01);is(loudness([{weight:one,gain:1},{weight:one,gain:1}]),3.01);
  is(loudness([{weight:weigh([tone(997),tone(997)],rate),gain:1}]),0);is(loudness([{weight:weigh([tone(997).map(v=>v),new Float32Array(rate)],rate),gain:1,way:{gain:1,cutoff:20000}}]),-3.01);
  assert.equal(loudness([]),-Infinity);assert.equal(loudness([{weight:undefined,gain:1}]),-Infinity);assert.equal(loudness([{weight:one,gain:0}]),-Infinity);
  const high=weigh([tone(6000)],rate);assert.ok(behind(high,900)<behind(high,2000)&&behind(high,2000)<behind(high,8000)&&behind(high,8000)<behind(high));
  is(10*Math.log10(behind(high,900)/behind(high)),-33.6,1);
});
