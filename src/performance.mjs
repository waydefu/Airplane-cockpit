// SPDX-License-Identifier: GPL-2.0-only
// Frame pacing, quality tiers, adaptive resolution and benchmark maths. No three.js, no DOM: unit-tested in Node.
export const TARGET_FPS=60;
const TARGET_MS=1000/TARGET_FPS;
// dprCap and maxPixels bound the drawing buffer; minScale is how far the governor may shrink it.
// "medium" is the phone budget (Poco F6 Pro class); "high" is for desktops or a deliberate user choice.
// No tier uses shadow maps, post-processing or real-time reflections.
export const TIERS=Object.freeze({
  low:Object.freeze({name:"low",dprCap:1.25,maxPixels:0.9e6,minScale:.6,anisotropy:2,decodeWorkers:2}),
  medium:Object.freeze({name:"medium",dprCap:2,maxPixels:1.7e6,minScale:.6,anisotropy:4,decodeWorkers:3}),
  high:Object.freeze({name:"high",dprCap:2.5,maxPixels:4.2e6,minScale:.5,anisotropy:8,decodeWorkers:4})
});
export function detectTier({gpuString="",mobile=false,deviceMemory}={}){
  const gpu=String(gpuString||"");
  if(/swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu))return "low";
  if(!mobile){
    // Older integrated GPUs get the phone budget; an unknown desktop GPU can still be slowed down by the governor.
    if(/intel/i.test(gpu)&&/\b(u?hd)\b/i.test(gpu)&&!/\biris|\barc/i.test(gpu))return "medium";
    return Number(deviceMemory)<=2?"low":"high";
  }
  const adreno=/adreno\D*(\d{3})/i.exec(gpu);
  if(adreno)return Number(adreno[1])>=640?"medium":"low";
  if(/immortalis|xclipse|apple/i.test(gpu))return "medium";
  const mali=/mali-g(\d+)/i.exec(gpu);
  if(mali){const n=Number(mali[1]);return (n>=600||(n>=76&&n<100))?"medium":"low";}
  if(/powervr|mali|videocore|tegra/i.test(gpu))return "low";
  return Number(deviceMemory)>=6?"medium":"low";
}
export function pixelRatio({tier,devicePixelRatio=1,width,height,scale=1}){
  const t=TIERS[tier]||TIERS.medium;
  return Math.min(devicePixelRatio||1,t.dprCap,Math.sqrt(t.maxPixels/Math.max(1,width*height)))*scale;
}
// Decides which requestAnimationFrame ticks to use. Locks to the display when it divides evenly (60, 120 Hz)
// and averages the target otherwise (90, 144 Hz).
export function createFrameLimiter(targetFps=TARGET_FPS){
  const interval=1000/targetFps,slack=Math.min(2.5,interval*.15);
  let last=-Infinity;
  return {
    accept(now){
      const delta=now-last;
      if(delta<interval-slack)return false;
      last=(Math.abs(delta-interval)<1.2||delta>=interval*2)?now:last+interval;
      return true;
    },
    reset(){last=-Infinity;}
  };
}
// Resolution governor. Feed it intervals between consecutive rendered frames only (idle gaps are not slow frames).
// Drops quickly, climbs slowly, waits longer after every failed climb, and gives sharpness back when
// a lower resolution did not help (CPU-bound, or the browser itself is capped to 30 fps by a battery saver).
export function createGovernor({tier="medium",min=(TIERS[tier]||TIERS.medium).minScale,max=1,targetMs=TARGET_MS}={}){
  const steps=[max];
  while(steps[steps.length-1]*.87>min*1.02)steps.push(steps[steps.length-1]*.87);
  if(min<max)steps.push(min);
  const WINDOW=30,SETTLE=6,BASE_WAIT=4000,MAX_WAIT=64000,PROBATION=5000;
  let index=0,clock=0,n=0,sum=0,rawSum=0,slow=0,skip=0,goodMs=0,upWait=BASE_WAIT,raisedAt=-Infinity;
  let chainIndex=-1,chainAvg=0,lockedUntil=0,lockMs=30000;
  const clearWindow=()=>{n=0;sum=0;rawSum=0;slow=0;};
  const move=next=>{index=next;clearWindow();skip=SETTLE;goodMs=0;return steps[index];};
  return {
    get scale(){return steps[index];},
    steps,
    reset(){index=0;clearWindow();skip=SETTLE;goodMs=0;upWait=BASE_WAIT;raisedAt=-Infinity;chainIndex=-1;lockedUntil=clock;lockMs=30000;},
    sample(frameMs){
      if(!(frameMs>0)||frameMs>1000){clearWindow();return null;}
      clock+=frameMs;
      if(skip>0){skip--;return null;}
      // One hitch (texture upload, garbage collection) must not look like a slow GPU.
      const ms=Math.min(frameMs,targetMs*4);
      n++;sum+=ms;rawSum+=frameMs;if(ms>targetMs*1.25)slow++;
      if(n<WINDOW&&sum<600)return null;
      const avg=sum/n,raw=rawSum/n,bad=slow>=3&&avg>targetMs*1.06;
      const spent=sum;clearWindow();
      if(!bad){
        chainIndex=-1;goodMs+=spent;
        if(raisedAt>-Infinity&&clock-raisedAt>PROBATION){raisedAt=-Infinity;upWait=Math.max(BASE_WAIT,upWait/2);}
        if(index>0&&goodMs>=upWait){raisedAt=clock;return move(index-1);}
        return null;
      }
      goodMs=0;
      if(clock<lockedUntil)return null;
      if(raisedAt>-Infinity){
        if(clock-raisedAt<=PROBATION)upWait=Math.min(MAX_WAIT,upWait*2);
        raisedAt=-Infinity;
      }
      if(chainIndex<0){chainIndex=index;chainAvg=raw;}
      if(index===steps.length-1){
        if(chainIndex<index&&raw>chainAvg*.9){
          const back=chainIndex;chainIndex=-1;lockedUntil=clock+lockMs;lockMs=Math.min(lockMs*2,240000);
          return move(back);
        }
        return null;
      }
      return move(Math.min(steps.length-1,index+(avg>targetMs*1.6?2:1)));
    }
  };
}
export function createBenchmark({targetMs=TARGET_MS,capacity=7200}={}){
  const times=new Float32Array(capacity);let n=0;
  return {
    add(ms){if(ms>0&&Number.isFinite(ms)&&n<capacity)times[n++]=ms;},
    get samples(){return n;},
    result(){
      if(!n)return {avgFps:0,p1Fps:0,p95ms:0,droppedPct:0,samples:0};
      const sorted=times.slice(0,n).sort();
      let total=0,missed=0;
      for(const ms of sorted){total+=ms;missed+=Math.max(0,Math.round(ms/targetMs)-1);}
      const worst=Math.max(1,Math.round(n*.01));let slow=0;
      for(let i=n-worst;i<n;i++)slow+=sorted[i];
      const r=v=>Math.round(v*100)/100;
      return {avgFps:r(1000*n/total),p1Fps:r(1000*worst/slow),p95ms:r(sorted[Math.min(n-1,Math.ceil(n*.95)-1)]),
        droppedPct:r(100*missed/(n+missed)),samples:n};
    }
  };
}
/**
 * One frame-rate test. home: pose (views.mjs) to sweep around. In the cockpit the captain's head turns left and right;
 * outside the camera walks to and fro around the aircraft, looking at the same point.
 * seconds: how long, or for a long test {seconds, part, onPart(result), stopped()}: what was measured is handed over after
 * every `part` seconds, and at the end, which comes early once stopped() is true. The governor goes on all the while.
 * The seconds of a part are those that were drawn, without the time in which the page was hidden.
 */
export function createBenchmarkRun({seconds:plan,home,outside=false}){
  const {seconds,part=Infinity,onPart,stopped}=typeof plan==="number"?{seconds:plan}:plan;
  const from=outside?3:0,to=3-from; // turn the camera around the target, or the target around the camera
  const dx=home[to]-home[from],dz=home[to+2]-home[from+2];
  let started=0,begun=0,meter,js,frames,minScale,drawn;
  const clear=()=>{meter=createBenchmark();js=frames=drawn=0;minScale=1;};clear();
  const result=span=>({...meter.result(),jsMs:Math.round(js/Math.max(1,frames)*100)/100,seconds:span,minScale});
  function handOver(t){if(onPart&&meter.samples){onPart(result(drawn/1000));clear();}begun=t;}
  return {
    /** Writes the pose for this moment; false once the time is over. */
    move(now,pose){
      started||=now;
      const t=(now-started)/1000,over=t>=seconds||!!stopped?.();
      if(over||t-begun>=part)handOver(t);
      if(over)return false;
      const a=Math.sin(t*.7)*(outside?.6:.9),c=Math.cos(a),s=Math.sin(a);
      pose.set(home);pose[to]=home[from]+dx*c-dz*s;pose[to+2]=home[from+2]+dx*s+dz*c;
      return true;
    },
    addGap(ms){meter.add(ms);drawn+=ms;},
    addWork(ms,scale){js+=ms;frames++;minScale=Math.min(minScale,scale);},
    result:()=>result(seconds)
  };
}
