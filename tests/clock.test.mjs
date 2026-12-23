// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {FACTORS,LONGEST_FRAME,MOTION_STEP,SYSTEM_STEP,clockSeconds,motionShare,newClock,passFrame,setGoal,skip} from "../src/clock-logic.mjs";

/** Writes down every step in order. */
function recorder(){const log=[];return {log,motion:t=>log.push("m"+t),system:t=>log.push("s"+t)};}

test("a second is fifty steps of movement and four of the systems, in a fixed order",()=>{
  const clock=newClock(),steps=recorder();skip(clock,1,steps);
  assert.equal(steps.log.filter(x=>x==="m"+MOTION_STEP).length,50);
  assert.equal(steps.log.filter(x=>x==="s"+SYSTEM_STEP).length,4);
  assert.ok(Math.abs(clockSeconds(clock)-1)<1e-9);
});
test("the steps are the same however the pictures come and however fast time runs",()=>{
  const wanted=recorder();skip(newClock(),30,wanted);
  assert.deepEqual(FACTORS,[1,2,4,8,16]);
  for(const factor of FACTORS)for(const frame of [1/144,1/60,1/59.94,1/30,.07])for(const ease of [false,true]){
    const clock=newClock(),steps=recorder();setGoal(clock,factor,false);
    while(steps.log.length<wanted.log.length)passFrame(clock,frame,steps,{ease});
    assert.deepEqual(steps.log.slice(0,wanted.log.length),wanted.log,factor+" times, "+frame);
  }
});
test("a hidden page or a stutter is not made up for",()=>{
  const clock=newClock(),steps=recorder();passFrame(clock,60,steps);
  assert.ok(Math.abs(clockSeconds(clock)-LONGEST_FRAME)<1e-9);
  for(const odd of [0,-1,NaN])passFrame(clock,odd,steps);
  assert.ok(Math.abs(clockSeconds(clock)-LONGEST_FRAME)<1e-9);
});
test("pause holds everything, also when a step asks for it",()=>{
  const clock=newClock(),steps=recorder();clock.paused=true;
  passFrame(clock,.1,steps);skip(clock,5,steps);assert.equal(steps.log.length,0);
  clock.paused=false;
  let n=0;skip(clock,5,{motion:()=>{if(++n===10)clock.paused=true;},system:()=>{}});
  assert.equal(n,10);
  clock.paused=false;passFrame(clock,.02,{motion:()=>n++,system:()=>{}});assert.equal(n,11,"no time was saved up");
});
test("a saved clock goes on where it was",()=>{
  const a=newClock(),one=recorder(),two=recorder();
  for(let i=0;i<37;i++)passFrame(a,1/60,recorder());
  const b=JSON.parse(JSON.stringify(a));
  for(let i=0;i<100;i++){passFrame(a,1/60,one);passFrame(b,1/60,two);}
  assert.deepEqual(one.log,two.log);assert.deepEqual(a,b);
});
test("no time gets lost or made up in an hour of fast time",()=>{
  for(const factor of FACTORS){
    const clock=newClock();setGoal(clock,factor,true);
    for(let i=0;i<60*3600/factor;i++)passFrame(clock,1/60,recorder());
    assert.ok(Math.abs(clockSeconds(clock)-3600)<.02,factor+" times: "+clockSeconds(clock));
  }
});
test("a speed that is changed inside a step holds from the next tick on",()=>{
  for(const [frame,most] of [[1/60,.02],[.25,.24]]){
    const clock=newClock();setGoal(clock,16,true);let warned=false,after=0;
    const steps={motion:t=>{if(warned)after+=t;},system:()=>{if(!warned){warned=true;setGoal(clock,1,true);}}};
    while(!warned)passFrame(clock,frame,steps);
    assert.ok(after<=most+1e-9,after+" s of movement in the rest of a picture of "+frame+" s");
  }
});
test("an eased speed needs .7 s for each doubling, in any picture rate, and a stop does not wait",()=>{
  for(const frame of [1/144,1/60,1/30]){
    const clock=newClock(),none=recorder(),pass=seconds=>{for(let t=0;t<seconds-1e-9;t+=frame)passFrame(clock,frame,none,{ease:true});};
    setGoal(clock,4,false);pass(.7);assert.ok(Math.abs(clock.speed-2)<.07,"after .7 s "+clock.speed);
    pass(.75);assert.equal(clock.speed,4);
    setGoal(clock,2,false);assert.equal(clock.speed,4);pass(.35);assert.ok(clock.speed<3&&clock.speed>2.6);pass(.4);assert.equal(clock.speed,2);
    setGoal(clock,1,true);assert.equal(clock.speed,1);
    setGoal(clock,16,false);passFrame(clock,frame,none);assert.equal(clock.speed,16,"not eased while standing");
  }
});
test("the share between two steps moves the picture evenly and never backwards",()=>{
  for(const factor of FACTORS)for(const rate of [60,120,144]){
    const clock=newClock();setGoal(clock,factor,true);let now=0,before=0,last=null,least=9,most=0;
    for(let i=0;i<600;i++){
      passFrame(clock,1/rate,{motion:t=>{before=now;now+=t;},system:()=>{}});
      const share=motionShare(clock);assert.ok(share>=0&&share<=1);
      const shown=before+(now-before)*share;if(i>10){least=Math.min(least,shown-last);most=Math.max(most,shown-last);}last=shown;
    }
    assert.ok(Math.abs(least-factor/rate)<1e-6&&Math.abs(most-factor/rate)<1e-6,factor+" times at "+rate+": "+least+" to "+most);
  }
});
test("a longer time is only passed on when it is asked for",()=>{
  const clock=newClock(),steps=recorder();passFrame(clock,500,steps,{longest:120});
  assert.equal(steps.log.filter(x=>x.startsWith("s")).length,480);assert.ok(Math.abs(clockSeconds(clock)-120)<1e-9);
});
