// SPDX-License-Identifier: GPL-2.0-only
// Browser regression for the sound, as numbers: nobody can listen here. With the browser's own compressor and decoder it checks that
// the loudest possible moment does not overdrive, that ordinary sound and a voice pass unchanged, how far speech lowers the background, that
// doors and views are heard, that the APU is not lost in the wind outside, and that preparing the long loops never stops the page for long.
import assert from "node:assert/strict";
import {browser,errors,open,url} from "./browser-kit.mjs";
const page=await open({viewport:{width:393,height:851}}),db=v=>20*Math.log10(v);
const cdp=await page.context().newCDPSession(page);
/** Runs f(modules, value) in a page without the program itself. */
async function inPage(f,value){
  return page.evaluate(async([body,value])=>{
    const from=f=>import(new URL(f,document.baseURI).href);
    const [bench,{createAudio},samples,mix,sim,flight,kit]=await Promise.all(["tests/sound-bench.mjs","src/audio.mjs","src/audio-samples.mjs","src/mix-logic.mjs","src/sim.mjs","src/audio-flight.mjs","tests/aircraft-kit.mjs"].map(from));
    const baseUrl=new URL("public/audio/",document.baseURI).href,db=v=>20*Math.log10(v);
    const rms=(data,a,b)=>{let s=0;for(let i=a;i<b;i++)s+=data[i]**2;return Math.sqrt(s/(b-a));};
    return (0,eval)("("+body+")")({bench,createAudio,samples,mix,sim,flight,kit,baseUrl,db,rms},value);
  },[f.toString(),value]);
}
try{
  await page.goto(new URL("public/assets/a320/LICENSE.txt",url).href);
  await page.evaluate(base=>{const b=document.createElement("base");b.href=base;document.head.append(b);},url);

  // ---- preparing: no stutter while the cockpit opens ----
  // Six times slower than this machine, about a simple phone. Measured by the program itself and by the browser's list of long tasks.
  await cdp.send("Emulation.setCPUThrottlingRate",{rate:6});
  const prepared=await inPage(async({bench,createAudio,samples,baseUrl,sim,flight})=>{
    const names=[...new Set([...Object.keys(samples.SAMPLES),...flight.FLIGHT_SAMPLES,...Object.values(samples.LOOPS).map(l=>l.sample)])],tasks=[];
    const watch=new PerformanceObserver(list=>tasks.push(...list.getEntries().map(e=>e.duration)));watch.observe({type:"longtask"});
    let took=0;
    const {costs,failures}=await bench.record({createAudio,baseUrl,seconds:.1,begin:a=>{const s=sim.initialState();s.motion.phase="taxi";a.sync(s);},ready:async a=>{ // it has left the stand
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
  // 8 recordings of 11-22 s at 22,050 Hz are 13 MB, 12 synthesised loops at 24,000 Hz are 11 MB, the sounds of the moving aircraft 9 MB, which
  // are only made when it moves. Nobody needs all of them at once.
  assert.ok(sum("bytes")<36e6,"decoded sounds take too much memory");
  assert.ok(Math.max(...costs.map(([,c])=>c.longest))<200,"preparing a sound stops the page");

  // ---- the loudest moment: every system, both engines, an alarm, two voices and presses all at once ----
  for(const where of ["inside","at the engine"]){
    const [loud,without]=await inPage(async({bench,createAudio,samples,sim,kit,baseUrl},where)=>{
      const state=sim.initialState();state.doors.L1=1;kit.giveApu(state,kit.startedApu(80));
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

  // ---- the same for a take-off: the engines at full thrust next to the ear, and a voice during the roll on the flight deck ----
  const roll=await inPage(async({bench,createAudio,sim,flight,baseUrl,db,rms})=>{
    const run=(n1,v,ear,speak)=>{
      const s=sim.initialState();s.externalConnected=false;Object.assign(s.motion,{phase:"roll",groundSpeed:v,airspeed:v,u:300,v:0});
      for(const e of s.engines)Object.assign(e,{phase:"idle",n1,n2:70.2+(n1-20.1)*.57,ff:.1});
      return bench.record({createAudio,baseUrl,seconds:6,every:.1,begin:a=>{if(ear)a.setPlace("outside",ear);a.sync(s);},ready:a=>bench.allReady(a,n1>21||v?flight.FLIGHT_SAMPLES:[]),
        step:(t,a)=>{s.motion.u+=v*.1;a.move(s);if(speak&&Math.abs(t-2)<.01)a.speech(3);}});
    };
    const level=r=>Math.max(...r.channels.map(d=>db(rms(d,144000,216000))));
    const idle=await run(20.1,0),quick=await run(76,70),spoken=await run(76,70,null,true),near=await run(76,70,[8.5,-1.5,-7.5,9,-2,-5]);
    return {rise:level(quick)-level(idle),speech:level(spoken)-level(quick),deck:quick.peak,engine:near.peak,failures:[idle,quick,spoken,near].flatMap(r=>r.failures)};
  });
  console.log("take-off roll: "+roll.rise.toFixed(1)+" dB above idle on the flight deck, peak "+db(roll.deck).toFixed(1)+" dBFS, speech lowers it by "+(-roll.speech).toFixed(1)+" dB; peak at the engine "+db(roll.engine).toFixed(2)+" dBFS");
  assert.deepEqual(roll.failures,[]);assert.ok(roll.rise>2&&roll.rise<9);assert.ok(roll.speech<-7);assert.ok(db(roll.deck)<-3);assert.ok(roll.engine<.96);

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

  // ---- so does a voice, with every volume control at its highest ----
  const voices=await inPage(async({bench,createAudio,sim,baseUrl,rms})=>{
    const out={};
    for(const [file,bus,background] of [["chatter/r-jetpack-2.mp3","chatter"],["chatter/r-ufo-2.mp3","chatter"],["atc/clearance-2.mp3","atc"],["chatter/r-ufo-2.mp3","chatter",true]]){
      const bytes=await(await fetch(baseUrl+file)).arrayBuffer();let end=0;
      const [plain,limited]=await Promise.all([true,false].map(direct=>bench.record({createAudio,baseUrl,seconds:8,direct,
        begin:a=>{const s=sim.initialState();if(background)for(const e of s.engines)Object.assign(e,{phase:"idle",n1:20.1,n2:70.2});else for(const b of ["cockpit","ambient"])a.setVolume(b,0);a.sync(s);},
        ready:async(a,ctx)=>{const source=ctx.createBufferSource();source.buffer=await ctx.decodeAudioData(bytes.slice(0));source.connect(a.bus(bus));source.start(1);end=Math.min(7.9,1+source.buffer.duration)*48000;},
        step:(t,a)=>{if(t===.75)a.speech(end/48000-t,bus);}}))),a=plain.channels[0],b=limited.channels[0];let from=48000;
      for(let i=from;i+24000<end;i+=4800)if(rms(a,i,i+24000)>rms(a,from,from+24000))from=i;
      const {lag}=bench.difference(a,b,{from});let least=1;for(let i=48000;i+960<end;i+=960){const before=rms(a,i,i+960);if(before>.01)least=Math.min(least,rms(b,i+lag,i+lag+960)/before);}
      out[file+(background?" with both engines":"")]={peak:plain.peak,all:rms(b,48000+lag,end+lag)/rms(a,48000,end),least};
    }
    return out;
  });
  console.log("voices, peak dBFS and what the limiter takes away in dB (all, most in 20 ms): "+Object.entries(voices).map(([n,v])=>n+" "+[v.peak,v.all,v.least].map(x=>db(x).toFixed(1)).join("/")).join(", "));
  for(const [name,{peak,all,least}] of Object.entries(voices)){assert.ok(db(peak)>-4,name+" is not loud enough for this");assert.ok(db(all)>-.2&&db(least)>-1.5,"the limiter lowers a voice: "+name);}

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
  // Seen first, on an upright phone and in clear weather. Above 300 Hz: that is about what the speaker of a phone plays.
  const first=await inPage(async({bench,createAudio,sim,kit,baseUrl,db,rms})=>{
    const {writeOutsidePose}=await import(new URL("src/views-outside.mjs",document.baseURI).href),ear=[];writeOutsidePose(ear,"outFrontLeft",.46);
    const above=data=>{const k=Math.exp(-2*Math.PI*300/48000);let from=data;for(let n=0;n<4;n++){const to=new Float32Array(data.length);for(let i=1;i<data.length;i++)to[i]=k*(to[i-1]+from[i]-from[i-1]);from=to;}return from;};
    const run=async(change,inside)=>{
      const s=sim.initialState();s.externalConnected=false;change?.(s);
      const {channels}=await bench.record({createAudio,baseUrl,seconds:4,begin:a=>{if(change)a.setVolume("ambient",0);if(!inside)a.setPlace("outside",ear.slice(0,6));a.setWeather("clear");a.sync(s);}});
      return Math.max(...channels.map(d=>db(rms(above(d),96000,192000))));
    };
    return {weather:await run(),apu:await run(s=>kit.giveApu(s,kit.startedApu(80))),
      engines:await run(s=>{for(const e of s.engines)Object.assign(e,{phase:"idle",n1:20.1,n2:70.2,running:true});}),cold:await run(null,true)};
  });
  console.log("first outside view, upright phone, above 300 Hz: "+Object.entries(first).map(([n,v])=>n+" "+v.toFixed(1)).join(", ")+" dBFS (cold: weather inside)");
  assert.ok(first.apu>first.weather+4,"the APU is lost in the wind");assert.ok(first.engines>first.apu+4);assert.ok(first.cold>first.weather-12,"a cold flight deck is silent");

  assert.deepEqual(errors,[]);
  console.log("sound: all checks passed");
}finally{await browser.close();}
