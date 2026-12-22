// SPDX-License-Identifier: GPL-2.0-only
// Browser regression for the sound, as numbers: nobody can listen here. With the browser's own compressor and decoder it checks that
// the loudest possible moment does not overdrive, that quiet sound passes unchanged, how far speech lowers the background, that doors
// and views are heard, and that preparing the long loops never stops the page for long.
import assert from "node:assert/strict";
import {browser,errors,open,url} from "./browser-kit.mjs";
const page=await open({viewport:{width:393,height:851}}),db=v=>20*Math.log10(v);
const cdp=await page.context().newCDPSession(page);
/** Runs f(modules, value) in a page without the program itself. */
async function inPage(f,value){
  return page.evaluate(async([body,value])=>{
    const from=f=>import(new URL(f,document.baseURI).href);
    const [bench,{createAudio},samples,mix,sim]=await Promise.all(["tests/sound-bench.mjs","src/audio.mjs","src/audio-samples.mjs","src/mix-logic.mjs","src/sim.mjs"].map(from));
    const baseUrl=new URL("public/audio/",document.baseURI).href,db=v=>20*Math.log10(v);
    const rms=(data,a,b)=>{let s=0;for(let i=a;i<b;i++)s+=data[i]**2;return Math.sqrt(s/(b-a));};
    return (0,eval)("("+body+")")({bench,createAudio,samples,mix,sim,baseUrl,db,rms},value);
  },[f.toString(),value]);
}
try{
  await page.goto(new URL("public/assets/a320/LICENSE.txt",url).href);
  await page.evaluate(base=>{const b=document.createElement("base");b.href=base;document.head.append(b);},url);

  // ---- preparing: no stutter while the cockpit opens ----
  // Six times slower than this machine, about a simple phone. Measured by the program itself and by the browser's list of long tasks.
  await cdp.send("Emulation.setCPUThrottlingRate",{rate:6});
  const prepared=await inPage(async({bench,createAudio,samples,baseUrl,sim})=>{
    const names=[...new Set([...Object.keys(samples.SAMPLES),...Object.values(samples.LOOPS).map(l=>l.sample)])],tasks=[];
    const watch=new PerformanceObserver(list=>tasks.push(...list.getEntries().map(e=>e.duration)));watch.observe({type:"longtask"});
    let took=0;
    const {costs,failures}=await bench.record({createAudio,baseUrl,seconds:.1,begin:a=>a.sync(sim.initialState()),ready:async a=>{
      const start=performance.now();for(const name of Object.keys(samples.LOOPS))a.setLoop(name,true);
      await bench.allReady(a,names);took=performance.now()-start;
    }});
    watch.disconnect();return {costs,failures,took,tasks};
  });
  await cdp.send("Emulation.setCPUThrottlingRate",{rate:1});
  assert.deepEqual(prepared.failures,[]);
  const costs=Object.entries(prepared.costs),sum=k=>costs.reduce((s,[,c])=>s+c[k],0);
  const long=costs.filter(([,c])=>c.ms>5).sort((a,b)=>b[1].ms-a[1].ms).map(([n,c])=>n+" "+c.ms.toFixed(0)+"/"+c.longest.toFixed(0));
  console.log("prepared, six times slowed: "+sum("ms").toFixed(0)+" ms of work, longest piece "+Math.max(...costs.map(([,c])=>c.longest)).toFixed(0)+" ms, "+(sum("bytes")/1e6).toFixed(1)+" MB decoded; ms in all/longest: "+long.join(", ")
    +"; long tasks of the page: "+(prepared.tasks.map(t=>Math.round(t)).join(" ")||"none"));
  // 8 recordings of 11-22 s at 22,050 Hz are 13 MB, 12 synthesised loops at 24,000 Hz are 11 MB. Nobody needs all of them at once.
  assert.ok(sum("bytes")<26e6,"decoded sounds take too much memory");
  assert.ok(Math.max(...costs.map(([,c])=>c.longest))<200,"preparing a sound stops the page");

  // ---- the loudest moment: every system, both engines, an alarm, two voices and presses all at once ----
  for(const where of ["inside","at the engine"]){
    const [loud,without]=await inPage(async({bench,createAudio,samples,sim,baseUrl},where)=>{
      const state=sim.initialState();state.doors.L1=1;Object.assign(state,{apuN:100,apuRunning:true});
      const ear=[8.5,-1.5,-7.5,9,-2,-5],kinds=Object.keys(samples.CLICKS);
      const tone=(ctx,bus,hz)=>{const o=ctx.createOscillator();o.type="square";o.frequency.value=hz;o.connect(bus);o.start();}; // full scale, as loud as a file can be
      const run=direct=>bench.record({createAudio,baseUrl,seconds:6,every:.1,direct,
        begin:a=>{if(where!=="inside")a.setPlace("outside",ear);a.setWeather("rain");a.sync(state);},
        ready:async(a,ctx)=>{
          for(const name of Object.keys(samples.LOOPS))a.setLoop(name,true,{gain:Math.max(1,...(samples.LOOPS[name].place||[]))*1.4,fade:.05});
          await bench.allReady(a,[...new Set(Object.values(samples.LOOPS).map(l=>l.sample))]);
          tone(ctx,a.bus("cockpit"),800);tone(ctx,a.bus("atc"),210);tone(ctx,a.bus("chatter"),173);
        },
        step:(t,a)=>{if(t>1)for(const kind of kinds)a.play(kind);}});
      return [await run(false),await run(true)].map(({peak,failures})=>({peak,failures}));
    },where);
    console.log("loudest moment "+where+": "+db(loud.peak).toFixed(2)+" dBFS, without the limiter "+db(without.peak).toFixed(2));
    assert.deepEqual(loud.failures,[]);assert.ok(without.peak>1.5,"this is not loud enough to try the limiter");assert.ok(loud.peak<.96,where+": "+loud.peak);
  }

  // ---- ordinary sound passes unchanged ----
  const same=await inPage(async({bench,createAudio,sim,baseUrl})=>{
    const run=direct=>{
      const s=sim.initialState();for(const id of ["BatteryBtn1","ExtPwrBtn"])sim.operate(s,id);
      return bench.record({createAudio,baseUrl,seconds:6,direct,begin:a=>{a.setWeather("rain");a.sync(s);},step:(t,a)=>{if(Math.abs(t-3)<.01)a.press("SeatBeltSwtch");}});
    };
    const plain=await run(true),limited=await run(false);
    return {peak:plain.peak,...bench.difference(plain.channels[0],limited.channels[0])};
  });
  console.log("ordinary sound, peak "+db(same.peak).toFixed(1)+" dBFS: the limiter changes the level by "+[same.gain,same.quietest,same.loudest].map(v=>db(v).toFixed(3)).join(", ")+" dB (all, quietest, loudest part), no sample by more than "+(100*same.worst/same.peak).toFixed(1)+" % of the peak, "+(same.lag/48).toFixed(1)+" ms later");
  assert.ok(same.peak>.03&&same.peak<.4);
  for(const part of ["gain","quietest","loudest"])assert.ok(Math.abs(db(same[part]))<.1,"the limiter changes ordinary sound: "+part+" "+db(same[part])); // nobody hears a tenth of a decibel
  assert.ok(same.worst<same.peak*.012);

  // ---- speech lowers the background, then it comes back ----
  const duck=await inPage(async({bench,createAudio,sim,baseUrl,db,rms})=>{
    const run=speak=>{
      const s=sim.initialState();for(const id of ["BatteryBtn1","ExtPwrBtn"])sim.operate(s,id);
      return bench.record({createAudio,baseUrl,seconds:12,begin:a=>a.sync(s),step:(t,a)=>{if(speak&&t===4)a.speech(3);}});
    };
    const [a,b]=[(await run(false)).channels[0],(await run(true)).channels[0]];
    return [3,3.8,5,7.5,8.4,9.5].map(t=>db(rms(b,t*48000,(t+.2)*48000)/rms(a,t*48000,(t+.2)*48000)));
  });
  console.log("speech from 4 to 7 s changes the background at 3, 3.8, 5, 7.5, 8.4, 9.5 s by "+duck.map(v=>v.toFixed(1)).join(", ")+" dB");
  for(const i of [0,1,5])assert.ok(Math.abs(duck[i])<.1,"at "+i);
  assert.ok(Math.abs(duck[2]+6)<.2&&Math.abs(duck[3]+6)<.2);assert.ok(duck[4]>-6&&duck[4]<-1);

  // ---- a door, and the six views ----
  const places=await inPage(async({bench,createAudio,sim,baseUrl,db,rms})=>{
    const {outsideViews,writeOutsidePose}=await import(new URL("src/views-outside.mjs",document.baseURI).href),out={};
    const run=async(name,door,ear)=>{
      const s=sim.initialState();Object.assign(s.engines[0],{phase:"idle",n1:20.1,n2:70.2,running:true});s.doors.L1=door;s.externalConnected=false;
      const {channels:[l,r]}=await bench.record({createAudio,baseUrl,seconds:4,begin:a=>{a.setVolume("ambient",0);if(ear)a.setPlace("outside",ear);a.sync(s);}}); // the engine alone
      out[name]=[l,r].map(d=>db(rms(d,96000,192000)));
    };
    await run("closed",0);await run("open",1);
    for(const id of Object.keys(outsideViews)){const ear=[];writeOutsidePose(ear,id,.46);await run(id,0,ear.slice(0,6));}
    return out;
  });
  console.log("engine 1 at idle, left/right dBFS: "+Object.entries(places).map(([n,v])=>n+" "+v.map(x=>x.toFixed(1)).join("/")).join(", "));
  assert.ok(places.open[0]>places.closed[0]+1,"an open door lets the engine in");
  const views=Object.entries(places).filter(([n])=>n.startsWith("out"));
  assert.equal(views.toSorted((a,b)=>b[1][0]+b[1][1]-a[1][0]-a[1][1])[0][0],"outEngine");
  assert.ok(places.outFront[1]>places.outFront[0]+1,"seen from the front, engine 1 is on the right");
  assert.ok(new Set(views.map(([,v])=>v.map(x=>Math.round(x)).join())).size>=5,"the views sound alike");
  assert.deepEqual(errors,[]);
  console.log("sound: all checks passed");
}finally{await browser.close();}
