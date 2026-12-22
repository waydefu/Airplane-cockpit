// SPDX-License-Identifier: GPL-2.0-only
// The long loops that are made from short recordings, and the tones of the LEAP-1A.
import test from "node:test";
import assert from "node:assert/strict";
import {crossFade,longLoop,longLoopSteps,random,strokes} from "../src/audio-texture.mjs";
import {FAN_IDLE_HZ,SHAFT_IDLE_HZ} from "../src/audio-beds.mjs";
const RATE=8000;

function alike(x,lag){let xy=0,xx=0,yy=0;for(let i=0;i+lag<x.length;i++){xy+=x[i]*x[i+lag];xx+=x[i]**2;yy+=x[i+lag]**2;}return xy/Math.sqrt(xx*yy);}
function softNoise(period){
  const rnd=random(4),short=Float32Array.from({length:period},()=>rnd()-.5);
  for(let k=0;k<4;k++){let last=short[period-1];for(let i=0;i<period;i++)last=short[i]=last*.6+short[i]*.4;}
  return short;
}
test("a long loop does not repeat the short one and has no seam",()=>{
  const period=RATE*3,short=softNoise(period),long=longLoop(short,0,period,RATE*15,RATE,{seed:2});
  assert.ok(Math.abs(long.length/RATE-15)<.05);
  for(let lag=RATE;lag<RATE*7;lag+=1)if(lag%period===0)assert.ok(alike(long,lag)<.5,"repeats after "+lag/RATE);
  const steps=[...long].map((v,i)=>Math.abs(v-long[(i+1)%long.length])),sorted=[...steps].sort((a,b)=>a-b);
  assert.ok(steps.at(-1)<=sorted[Math.floor(sorted.length*.999)],"jump at the seam");
  assert.deepEqual(longLoop(short,0,period,RATE*15,RATE,{seed:2}),long,"the same seed gives the same sound");
});
test("the work on a long loop can be spread over many small pieces",()=>{
  const steps=longLoopSteps(softNoise(RATE*3),0,RATE*3,RATE*15,RATE,{seed:2});let pauses=0;while(!steps.next().done)pauses++;
  assert.ok(pauses>=10,"only "+pauses);
});
test("a piece of the recording comes again as late as the recording allows",()=>{
  const R=2000,rnd=random(9),period=R*5,short=Float32Array.from({length:period},()=>rnd()-.5),w=R*.3;
  for(const seed of [1,2]){
    const x=longLoop(short,0,period,R*20,R,{seed}),n=x.length,at=i=>x[i%n];let soonest=Infinity;
    for(let s=0;s<n;s+=R*1.1)for(const back of [false,true])for(let lag=w;lag<n-w;lag++){
      let xy=0,xx=0,yy=0;
      for(let i=0;i<w;i++){const a=at(s+i),b=at(s+lag+(back?w-1-i:i));xy+=a*b;xx+=a*a;yy+=b*b;if(i===40&&xy<.3*Math.sqrt(xx*yy))break;}
      if(xy>.85*Math.sqrt(xx*yy)&&xx>w*.03)soonest=Math.min(soonest,lag/R,(n-lag)/R);
    }
    assert.ok(soonest>1.2,"seed "+seed+": the same piece again after "+soonest+" s");
  }
});
test("the cross-fade keeps the level for equal and for unrelated sounds",()=>{
  for(const r of [0,.5,1])for(let p=0;p<=1;p+=.1){const [a,b]=crossFade(p,r);assert.ok(Math.abs(a*a+b*b+2*r*a*b-1)<1e-9);}
});
test("the strokes of the power transfer unit are unevenly spaced and never too close",()=>{
  const data=new Float32Array(RATE*2);for(const at of [0,.5,1])data[Math.round((at+.1)*RATE)]=1;data[Math.round(1.6*RATE)]=1;
  const {data:x,loopStart,loopEnd}=strokes(data,RATE,[[0,.4],[.5,.4],[1,.4],[1.5,.5]],8),hits=[];
  for(let i=Math.round(loopStart*RATE);i<loopEnd*RATE;i++)if(x[i]>.35&&(!hits.length||i-hits.at(-1)>40))hits.push(i);
  const gaps=hits.slice(1).map((h,i)=>(h-hits[i])/RATE);
  assert.ok(gaps.length>18&&Math.min(...gaps)>.24&&Math.max(...gaps)<.46,gaps.join(" "));assert.ok(new Set(gaps.map(g=>g.toFixed(2))).size>5);
});
test("LEAP-1A tones: 232.5 Hz fan and 194.7 Hz shaft at idle",()=>{
  assert.ok(Math.abs(FAN_IDLE_HZ-232.5)<.1);assert.ok(Math.abs(SHAFT_IDLE_HZ-194.7)<.1);
});
