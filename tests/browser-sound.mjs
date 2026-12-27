// SPDX-License-Identifier: GPL-2.0-only
// Browser regression for the sound, as numbers: nobody can listen here. With the browser's own compressor and decoder it checks that
// the loudest possible moment does not overdrive, that ordinary sound and a voice pass unchanged, that rain is not dull, how far speech lowers the background, that a
// voice is understood beside a running engine, that no change of view is sudden or has a hole in it, that an engine start and the PTU
// are heard and startle nobody, that a take-off swells without a jump, that doors and views are heard, that the APU is not lost in the wind outside, and that preparing the long loops never stops the page for long.
// SMOKE_LAYOUT=desktop|phone|landscape: the page of the last part, a phone if left out.
import assert from "node:assert/strict";
import {browser,controlIn,errors,expectReady,LAYOUTS,open,press,system,url} from "./browser-kit.mjs";
import {LOUDER,PLACES,REAL,THRUST,target} from "./real-levels.mjs";
const page=await open({viewport:{width:393,height:851}}),db=v=>20*Math.log10(v);
const cdp=await page.context().newCDPSession(page);
/** Runs f(modules, value) in a page without the program itself. */
async function inPage(f,value){
  return page.evaluate(async([body,value])=>{
    const from=f=>import(new URL(f,document.baseURI).href);
    const [bench,{createAudio},samples,mix,sim,loud]=await Promise.all(["tests/sound-bench.mjs","src/audio.mjs","src/audio-samples.mjs","src/mix-logic.mjs","src/sim.mjs","src/loudness-logic.mjs"].map(from));
    const baseUrl=new URL("public/audio/",document.baseURI).href,db=v=>20*Math.log10(v);
    const rms=(data,a,b)=>{let s=0;for(let i=a;i<b;i++)s+=data[i]**2;return Math.sqrt(s/(b-a));};
    /** Loudness of a part of a recording, seconds, in LUFS. */
    const lufs=(channels,a,b)=>{
      const parts=[],from=Math.round(a*48000),to=Math.round(b*48000),size=Math.min(32768,to-from); // weigh() hears all of so many samples
      for(let i=from;i+size<=to;i+=size)parts.push(loud.loudness([{weight:loud.weigh(channels.map(c=>c.subarray(i,i+size)),48000),gain:1}]));
      return 10*Math.log10(parts.reduce((sum,v)=>sum+10**(v/10),0)/parts.length);
    };
    const bothEngines=()=>{const s=sim.initialState();s.externalConnected=false;for(const e of s.engines)Object.assign(e,{phase:"idle",n1:20.1,n2:70.2,running:true});return s;};
    return (0,eval)("("+body+")")({bench,createAudio,samples,mix,sim,loud,baseUrl,db,rms,lufs,bothEngines},value);
  },[f.toString(),value]);
}
try{
  await page.goto(new URL("public/assets/a320/LICENSE.txt",url).href);
  await page.evaluate(base=>{const b=document.createElement("base");b.href=base;document.head.append(b);},url);

  // ---- preparing: no stutter while the cockpit opens ----
  // Six times slower than this machine, about a simple phone. Measured by the program itself and by the browser's list of long tasks.
  // Now and then the whole machine stands still for a moment, and the slowing makes that six times as long. So all is
  // prepared three times: what a sound itself needs, it needs every time, and its shortest time counts.
  await cdp.send("Emulation.setCPUThrottlingRate",{rate:6});
  const prepareAll=()=>inPage(async({bench,createAudio,samples,baseUrl,sim})=>{
    const names=[...new Set([...Object.keys(samples.SAMPLES),...Object.values(samples.LOOPS).map(l=>l.sample)])],tasks=[];
    const watch=new PerformanceObserver(list=>tasks.push(...list.getEntries().map(e=>e.duration)));watch.observe({type:"longtask"});
    let took=0;
    const {costs,failures}=await bench.record({createAudio,baseUrl,seconds:.1,begin:a=>a.sync(sim.initialState()),ready:async a=>{
      const start=performance.now();for(const name of Object.keys(samples.LOOPS))a.setLoop(name,true);
      await bench.allReady(a,names);took=performance.now()-start;
    }});
    watch.disconnect();return {costs,failures,took,tasks};
  });
  const rounds=[];for(let i=0;i<3;i++)rounds.push(await prepareAll());
  await cdp.send("Emulation.setCPUThrottlingRate",{rate:1});
  assert.deepEqual(rounds.flatMap(r=>r.failures),[]);
  const least=(name,k)=>Math.min(...rounds.map(r=>r.costs[name][k])),longestOf=r=>Math.max(...Object.values(r.costs).map(c=>c.longest)).toFixed(0);
  const costs=Object.entries(rounds[0].costs).map(([n,{bytes}])=>[n,{bytes,ms:least(n,"ms"),longest:least(n,"longest")}]),sum=k=>costs.reduce((s,[,c])=>s+c[k],0);
  const long=costs.filter(([,c])=>c.ms>5).sort((a,b)=>b[1].ms-a[1].ms).map(([n,c])=>n+" "+c.ms.toFixed(0)+"/"+c.longest.toFixed(0));
  console.log("prepared, six times slowed: "+sum("ms").toFixed(0)+" ms of work, longest piece "+Math.max(...costs.map(([,c])=>c.longest)).toFixed(0)+" ms, "+(sum("bytes")/1e6).toFixed(1)+" MB decoded; ms in all/longest: "+long.join(", ")
    +"; longest piece and long tasks of the page, each time: "+rounds.map(r=>longestOf(r)+" ("+(r.tasks.map(t=>Math.round(t)).join(" ")||"none")+")").join(", "));
  // 8 recordings of 11-22 s at 22,050 Hz are 13 MB, 12 synthesised loops at 24,000 Hz are 11 MB. Nobody needs all of them at once.
  assert.ok(sum("bytes")<26e6,"decoded sounds take too much memory");
  assert.ok(Math.max(...costs.map(([,c])=>c.longest))<200,"preparing a sound stops the page");

  // ---- the loudest moment: every system, both engines, an alarm, two voices and presses all at once ----
  for(const where of ["inside","at the engine"]){
    const [loud,without]=await inPage(async({bench,createAudio,samples,sim,baseUrl},where)=>{
      const state=sim.initialState();state.doors.L1=1;for(const id of ["BatteryBtn1","APUMasterBtn","APUStartBtn"])sim.operate(state,id);sim.advance(state,67);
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

  // ---- rain is drops, not a rumble ----
  // The middle of its power, from how fast the wave changes, with everything else silent. The version that users heard as dull had 1262 Hz.
  const rain=await inPage(async({bench,createAudio,samples,sim,baseUrl,rms})=>{
    const {channels:[d]}=await bench.record({createAudio,baseUrl,seconds:8,begin:a=>{a.setVolume("cockpit",0);a.setWeather("rain");a.sync(sim.initialState());},
      ready:a=>{for(const name of Object.keys(samples.LOOPS))if(name!=="rain")a.setLoop(name,false);}});
    const from=96000,change=d.slice(from,-1).map((v,i)=>d[from+i+1]-v);
    return Math.asin(rms(change,0,change.length)/rms(d,from,d.length)/2)*48000/Math.PI;
  });
  console.log("rain in the flight deck: the middle of its power is at "+rain.toFixed(0)+" Hz");assert.ok(rain>2500&&rain<5000,"rain is dull or hisses: "+rain);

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

  // What plays from the beginning takes up to four seconds to come in, see lateFade(): below, everything is measured after that.
  // ---- every place is as loud as reality, with smaller differences ----
  // Calculated from the weight of each sound as the program does it, and recorded at two places to see that the calculation is right.
  const levels=await inPage(async({bench,createAudio,samples,mix,sim,loud,baseUrl,db,lufs},[places,states])=>{
    const from=f=>import(new URL(f,document.baseURI).href),[{createPreparer},{outsideViews,writeOutsidePose},{DEFAULTS}]=await Promise.all(["src/audio-prepare.mjs","src/views-outside.mjs","src/ui.mjs"].map(from));
    const volume=DEFAULTS.volume,ctx=new OfflineAudioContext(1,1,48000),preparer=createPreparer({getContext:()=>ctx,Offline:OfflineAudioContext,isOver:()=>false,fetchFile:async f=>new Uint8Array(await(await fetch(baseUrl+"a320/"+f)).arrayBuffer())}),weights={};
    for(const name of new Set(["apu",...Object.values(samples.LOOPS).map(l=>l.sample)]))weights[name]=(await preparer.prepare(name)).weight;
    const op=(s,...ids)=>{for(const id of ids)sim.operate(s,id);return s;},run=(s,t)=>{for(let i=0;i<t;i+=.25)sim.advance(s,.25);return s;},ear=id=>{const e=[];writeOutsidePose(e,id,16/9);return e.slice(0,6);};
    const power=()=>run(op(sim.initialState(),"BatteryBtn1","BatteryBtn2","ExtPwrBtn"),3),apu=()=>{const s=run(op(power(),"APUMasterBtn","APUStartBtn"),72);s.externalConnected=false;return s;},packs=()=>run(op(apu(),"APUBleedBtn"),12);
    const engines=()=>{const s=packs();s.ground.services={};s.ground.startClearance=true;op(s,"LFuelTank1Btn","LFuelTank2Btn","RFuelTank1Btn","RFuelTank2Btn");s.engineMode=1;run(op(s,"Rcutoff"),70);run(op(s,"Lcutoff"),75);return run(op(s,"APUBleedBtn","APUMasterBtn"),220);};
    const made={cold:sim.initialState(),power:power(),apu:apu(),packs:packs(),engines:engines(),roll:engines(),climb:engines()};
    for(const [name,motion] of [["roll",{phase:"roll",groundSpeed:73,airspeed:75,height:0}],["climb",{phase:"climb",groundSpeed:80,airspeed:82,height:600}]]){const s=made[name];Object.assign(s.motion,motion);for(const e of s.engines)Object.assign(e,{n1:84,n2:106.8});}
    const at=(s,id)=>{
      const place=id==="inside"?0:1,open=mix.openness(s),weather=samples.ambientLevels("clear",17.5,place),parts=[],add=(sample,gain,source,bus)=>parts.push({weight:weights[sample],gain:gain*volume[bus],way:source&&mix.wayTo(source,place?ear(id):null,open)});
      for(const [name,l] of Object.entries(samples.LOOPS))add(l.sample,l.gain*(l.hear?l.hear(s).level*(l.place[place]+(l.leak&&!place?l.leak*open:0)):weather[name]||0),l.from,l.bus||"cockpit");
      if(s.apu.phase==="available")add("apu",samples.apuLevel(s.apuN/100),"apu","cockpit");
      return loud.loudness(parts)+db(volume.master);
    };
    const recorded={};
    for(const [state,id] of [["engines","inside"],["apu","outWing"]]){
      const {channels}=await bench.record({createAudio,baseUrl,seconds:9,begin:a=>{for(const [bus,v] of Object.entries(volume))a.setVolume(bus,v);a.setWeather("clear");a.setTime(17.5);if(id!=="inside")a.setPlace("outside",ear(id));a.sync(made[state]);}});
      recorded[state+" "+id]=lufs(channels,5,8.8);
    }
    return {table:Object.fromEntries(states.map(state=>[state,places.map(id=>at(made[state],id))])),recorded};
  },[PLACES,Object.keys(REAL)]);
  const goal=(state,i)=>target(REAL[state][i],THRUST.includes(state),PLACES[i]==="inside");
  console.log("LUFS of the places ("+PLACES.join(", ")+"), and how far from the target: "+Object.entries(levels.table).map(([state,row])=>state+" "+row.map((v,i)=>v.toFixed(1)+"/"+(v-goal(state,i)).toFixed(1)).join(" ")).join("; ")+"; recorded: "+Object.entries(levels.recorded).map(([n,v])=>n+" "+v.toFixed(1)).join(", "));
  for(const [state,row] of Object.entries(levels.table))row.forEach((v,i)=>assert.ok(Math.abs(v-goal(state,i))<1.5,state+" "+PLACES[i]+": "+v));
  for(const [i,place] of PLACES.entries()){const {engines,roll}=levels.table;assert.ok(roll[i]-engines[i]>=LOUDER,"take-off thrust is not much louder: "+place+" "+(roll[i]-engines[i]));}
  for(const state of ["engines",...THRUST]){const row=levels.table[state];assert.equal(Math.max(...row),row[PLACES.indexOf("outEngine")],state+": nothing is louder than beside the engine");assert.equal(Math.min(...row),row[0],state+": the flight deck is the quietest");}
  for(const [name,v] of Object.entries(levels.recorded)){const [state,id]=name.split(" ");assert.ok(Math.abs(v-levels.table[state][PLACES.indexOf(id)])<1,name+": calculated "+levels.table[state][PLACES.indexOf(id)]+", recorded "+v);}

  // ---- a voice beside the engines, with the volumes of a new visitor ----
  const beside=await inPage(async({bench,createAudio,baseUrl,lufs,bothEngines})=>{
    const {outsideViews,writeOutsidePose}=await import(new URL("src/views-outside.mjs",document.baseURI).href),out={},volumes={master:.8,cockpit:.9,ambient:.6,atc:.9};
    const bytes=await(await fetch(baseUrl+"atc/clearance-2.mp3")).arrayBuffer();
    const thrust=()=>{const s=bothEngines();for(const e of s.engines)Object.assign(e,{n1:84,n2:106.8});Object.assign(s.motion,{phase:"roll",groundSpeed:73,airspeed:75});return s;};
    const run=async(ear,voice,state=bothEngines())=>(await bench.record({createAudio,baseUrl,seconds:12,
      begin:a=>{for(const [bus,v] of Object.entries(volumes))a.setVolume(bus,v);if(ear)a.setPlace("outside",ear);if(voice)for(const bus of ["cockpit","ambient"])a.setVolume(bus,0);a.sync(state);},
      ready:async(a,ctx)=>{if(!voice)return;const s=ctx.createBufferSource();s.buffer=await ctx.decodeAudioData(bytes.slice(0));s.connect(a.bus("atc"));s.start(7);},
      step:(t,a)=>{if(t===7)a.speech(6);}})).channels;
    const voice=lufs(await run(null,true),7.5,12);
    for(const id of [null,...Object.keys(outsideViews)]){const ear=[];if(id)writeOutsidePose(ear,id,2);
      for(const state of !id||id==="outEngine"?[bothEngines(),thrust()]:[bothEngines()]){
        const bed=await run(id&&ear.slice(0,6),false,state);out[(id||"inside")+(state.motion.groundSpeed?" at take-off":"")]=[voice-lufs(bed,7.5,12),lufs(bed,7.5,12)-lufs(bed,5,6.9)];
      }}
    return out;
  });
  console.log("a voice over both engines, LU above the background and what it steps back: "+Object.entries(beside).map(([n,v])=>n+" "+v.map(x=>x.toFixed(1)).join("/")).join(", "));
  // The background never steps back more than 17.1 dB (DUCK.least). An even sound shows nearly all of it, one that swells and fades less.
  for(const [name,[over,step]] of Object.entries(beside)){assert.ok(over>(name.startsWith("inside")?9:7),"a voice is lost: "+name+" "+over);assert.ok(step>-17.2&&step<-5.5,name+": "+step);}

  // ---- changes of view: at once, but never suddenly loud, and without a hole ----
  const ways=await inPage(async({bench,createAudio,sim,baseUrl,lufs,bothEngines})=>{
    const {writeOutsidePose}=await import(new URL("src/views-outside.mjs",document.baseURI).href),at=id=>{const ear=[];writeOutsidePose(ear,id,2);return ear.slice(0,6);},out={};
    for(const [name,state] of Object.entries({engines:bothEngines(),cold:sim.initialState()})){
      const {channels}=await bench.record({createAudio,baseUrl,seconds:15,begin:a=>a.sync(state),step:(t,a)=>{
        if(t===3)a.setPlace("outside",at("outEngine"));if(t===7)a.setEar(at("outTail"),true);if(t===9)a.setEar(at("outWing"),true);if(t===12)a.setPlace("inside",[.24,.62,.52,-.55,.30,.35]);}});
      const now=t=>lufs(channels,t-.1,t+.1);let rise=0,when=0;
      for(let t=1.5;t<14;t+=.05){const grows=now(t+.5)-now(t);if(grows>rise){rise=grows;when=t;}}
      const least=(a,b)=>{let low=0;for(let t=a;t<b;t+=.02)low=Math.min(low,now(t));return low;};
      out[name]={rise,when,hole:[[2.9,3.7],[11.9,12.6]].map(([a,b])=>least(a,b)-Math.min(lufs(channels,a-1,a),lufs(channels,b+.3,b+1.5))),quick:Math.abs(now(7.3)-lufs(channels,7.5,8.8))};
    }
    return out;
  });
  console.log("changes of view: "+Object.entries(ways).map(([n,{rise,when,hole,quick}])=>n+": at most "+rise.toFixed(1)+" dB louder in half a second (at "+when.toFixed(1)+" s), lowest point going out and in "+hole.map(v=>v.toFixed(1)).join(" and ")+" dB from the quieter side, "+quick.toFixed(1)+" dB from the new level after 0.3 s").join("; "));
  for(const [name,{rise,hole,quick}] of Object.entries(ways)){
    assert.ok(rise<6.5,name+": suddenly loud, "+rise);if(name==="engines"){assert.ok(Math.min(...hole)>-1.5,"a hole in the sound: "+hole);assert.ok(quick<1.5,"the ear comes later than the eye");}
  }

  // ---- several quick taps are no louder than one, see also audio-views.test.mjs ----
  const taps=await inPage(async({bench,createAudio,baseUrl,lufs,bothEngines})=>{
    const {writeOutsidePose}=await import(new URL("src/views-outside.mjs",document.baseURI).href),at=id=>{const ear=[];writeOutsidePose(ear,id,2);return ear.slice(0,6);};
    const seat=[.24,.62,.52,-.55,.30,.35],wing=a=>a.setEar(at("outWing"),true),engine=a=>a.setEar(at("outEngine"),true),back=a=>a.setPlace("inside",seat),out=a=>a.setPlace("outside",at("outEngine"));
    const when=new Map([[4,wing],[4.25,engine],[8,back],[8.25,out],[8.5,back],[8.75,out],[13,wing],[13.25,back],[13.5,out],[13.75,wing],[14,engine]]);
    const {channels}=await bench.record({createAudio,baseUrl,seconds:19,begin:a=>{a.setPlace("outside",at("outFrontLeft"));a.sync(bothEngines());},step:(t,a)=>when.get(t)?.(a)});
    const now=t=>lufs(channels,t-.05,t+.05);let rise=0,moment=0;
    for(let t=2.5;t<18;t+=.05)for(const span of [.1,.2,.3,.4,.5]){const grows=now(t+span)-now(t);if(grows>rise){rise=grows;moment=t;}}
    return {rise,moment};
  });
  console.log("quick taps from view to view: at most "+taps.rise.toFixed(1)+" dB louder within half a second (at "+taps.moment.toFixed(1)+" s)");
  assert.ok(taps.rise<5,"suddenly loud: "+taps.rise);

  // ---- machines that begin to work: heard, but nothing jumps ----
  const starts=await inPage(async({bench,createAudio,sim,baseUrl,lufs})=>{
    const run=async(state,seconds,begin)=>{
      const {channels}=await bench.record({createAudio,baseUrl,seconds,begin:a=>a.sync(state),step:(t,a)=>{if(t===6)begin(state);if(t>2)sim.advance(state,.25);a.sync(state);}});
      const now=t=>lufs(channels,t-.1,t+.1);let rise=0;for(let t=4;t<seconds-1;t+=.05)rise=Math.max(rise,now(t+.5)-now(t));
      return {rise,more:[[7,10],[11,14],[15,18]].map(([a,b])=>lufs(channels,a,b)-lufs(channels,4.2,5.9))};
    };
    const power=()=>{const s=sim.initialState();for(const id of ["BatteryBtn1","BatteryBtn2","ExtPwrBtn"])sim.operate(s,id);for(let i=0;i<12;i++)sim.advance(s,.25);return s;};
    const engine=power();Object.assign(engine.engines[1],{phase:"motoring",starterTurning:true,startValve:true,n2:28.4,n1:4});
    return {
      "engine after light-off":await run(engine,19,s=>Object.assign(s.engines[1],{phase:"lit"})),
      "PTU":await run(power(),19,s=>{s.hydraulics.yellowElecPump=true;}),
      "flaps":await run(Object.assign(power(),{hydraulics:{...power().hydraulics,yellowElecPump:true,psi:{green:2760,yellow:3000,blue:0}}}),19,s=>{s.flapLever=2;})
    };
  });
  console.log("machines that begin: "+Object.entries(starts).map(([n,{rise,more}])=>n+" at most +"+rise.toFixed(1)+" dB in half a second, later "+more.map(v=>(v>0?"+":"")+v.toFixed(1)).join(", ")).join("; "));
  for(const [name,{rise,more}] of Object.entries(starts)){assert.ok(rise<6.5,name+": suddenly loud, "+rise);assert.ok(Math.max(...more)>1,name+" is not heard");}
  assert.ok(starts.PTU.more[2]<starts.PTU.more[0],"the PTU rests when green has pressure");

  // ---- a real take-off, from the line-up until it climbs: it swells, and nothing jumps ----
  const heardFrom=["inside","outFront","outEngine","outTail"],takeoffs=await Promise.all(heardFrom.map(where=>inPage(async({bench,createAudio,baseUrl,lufs,db,rms},where)=>{
    const from=f=>import(new URL(f,document.baseURI).href),[{writeOutsidePose},{aircraftAt,createFollower,pass}]=await Promise.all(["src/views-outside.mjs","src/depart-script-logic.mjs"].map(from));
    const user=createFollower(),s=aircraftAt("lineUp",{user}),ear=[],marks={};if(where!=="inside")writeOutsidePose(ear,where,2);pass(s,({motion})=>motion.phase==="roll",{user});
    const saved=structuredClone(s),run=async(s,user,seconds,{direct,marks={}}={})=>(await bench.record({createAudio,baseUrl,seconds,direct,begin:a=>{for(const [bus,v] of Object.entries({master:.8,cockpit:.9,ambient:.6,atc:.9}))a.setVolume(bus,v);if(where!=="inside")a.setPlace("outside",ear.slice(0,6));a.sync(s);},
      step:(t,a)=>{if(t>6)pass(s,()=>false,{user,most:.25});if(s.motion.thrustSet)marks.thrust??=t;if(s.motion.height>1)marks.off??=t;a.sync(s);}})).channels;
    // The same without the limiter, as far as it takes to see what that does to full thrust.
    const plain=await run(saved,createFollower(),32,{direct:true}),channels=await run(s,user,60,{marks}),{gain,loudest}=bench.difference(plain[0],channels[0].subarray(0,32*48000),{from:20*48000});
    const now=t=>lufs(channels,t-.1,t+.1);let rise=0,fall=0;for(let t=5;t<59;t+=.05){const step=now(t+.5)-now(t);rise=Math.max(rise,step);fall=Math.min(fall,step);}
    const filtered=(hz,high,data=channels[0])=>{const k=1-Math.exp(-2*Math.PI*hz/48000);let from=data;for(let n=0;n<4;n++){const to=new Float32Array(from.length);let y=0;for(let i=0;i<from.length;i++){y+=k*(from[i]-y);to[i]=high?from[i]-y:y;}from=to;}return from;};
    const deep=filtered(120),speaker=filtered(300,true),more=data=>db(rms(data,Math.round((marks.thrust+1)*48000),Math.round((marks.off-1)*48000))/rms(data,201600,283200));
    return {rise,fall,marks,limiter:[gain,loudest].map(db),bass:more(deep),chest:more(filtered(60,true,filtered(250))),phone:more(speaker),idle:lufs(channels,4.2,5.9),thrust:lufs(channels,marks.thrust+1,marks.thrust+6),fastest:lufs(channels,marks.off-6,marks.off-.5),climb:lufs(channels,marks.off+4,marks.off+10)};
  },where)));
  console.log("take-off: "+takeoffs.map((t,i)=>heardFrom[i]+" LUFS at idle "+t.idle.toFixed(1)+", thrust set ("+t.marks.thrust+" s) "+t.thrust.toFixed(1)+", before lift-off ("+t.marks.off+" s) "+t.fastest.toFixed(1)+", climbing "+t.climb.toFixed(1)+", with thrust "+t.bass.toFixed(1)+" dB more below 120 Hz, "+t.chest.toFixed(1)+" from 60 to 250 and "+t.phone.toFixed(1)+" above 300 Hz, the limiter takes "+t.limiter.map(v=>v.toFixed(1)).join(", ")+" dB (all, loudest part); in half a second at most +"+t.rise.toFixed(1)+", "+t.fall.toFixed(1)+" dB").join("; "));
  for(const [i,t] of takeoffs.entries()){
    assert.ok(t.thrust>t.idle+4&&t.fastest>t.idle+LOUDER&&t.climb>t.idle+4,heardFrom[i]+": thrust is not much louder than idle");assert.ok(t.bass>6,"thrust is not deep: "+t.bass);assert.ok(t.chest>5.5,heardFrom[i]+": nothing for the chest: "+t.chest);
    assert.ok(t.phone>LOUDER,heardFrom[i]+": not louder on the speaker of a phone: "+t.phone);assert.ok(t.limiter[0]>-1&&t.limiter[1]>-2,heardFrom[i]+": the limiter flattens the thrust: "+t.limiter);assert.ok(t.rise<4.5&&t.fall>-4.5,"a jump: "+t.rise+" "+t.fall);
    if(!i)assert.ok(t.fastest>t.thrust+.5,"on the flight deck wheels and wind come on top");
  }

  // ---- the buzz-saw: many multiples of one turn of the fan, not one whistle ----
  const saw=await inPage(async({baseUrl,db})=>{
    const {renderBed,BUZZ_HZ,LEAP}=await import(new URL("src/audio-beds.mjs",document.baseURI).href),{buffer}=await renderBed("buzz",OfflineAudioContext),d=buffer.getChannelData(0),rate=buffer.sampleRate;
    const at=hz=>{let re=0,im=0;const n=rate/2;for(let i=0;i<n;i++){const w=.5-.5*Math.cos(2*Math.PI*i/n);re+=w*d[i]*Math.cos(2*Math.PI*hz*i/rate);im+=w*d[i]*Math.sin(2*Math.PI*hz*i/rate);}return Math.hypot(re,im)/n;};
    const lines=Array.from({length:48},(_,k)=>db(at(BUZZ_HZ*(k+1)))),between=Array.from({length:48},(_,k)=>db(at(BUZZ_HZ*(k+1.5))));
    return {lines,between,blade:LEAP.blades,step:Math.abs(d[0]-d.at(-1)),usual:Math.max(...Array.from({length:4800},(_,i)=>Math.abs(d[i+1]-d[i])))};
  });
  const strongest=Math.max(...saw.lines),strong=saw.lines.filter(v=>v>strongest-12).length;
  console.log("buzz-saw, dB of the multiples of one turn: "+saw.lines.slice(0,40).map(v=>(v-strongest).toFixed(0)).join(" ")+"; within 12 dB of the strongest: "+strong);
  assert.ok(strong>=10,"it whistles");assert.ok(new Set(saw.lines.slice(3,24).map(v=>Math.round(v-strongest))).size>=6,"all multiples are alike");
  assert.ok(saw.lines.slice(4,20).filter((v,i)=>v>saw.between[i+4]+6).length>=12,"no tones, only noise");assert.ok(saw.step<=saw.usual,"a click at the seam");

  // ---- a door, and the six views ----
  const places=await inPage(async({bench,createAudio,sim,baseUrl,db,rms})=>{
    const {outsideViews,writeOutsidePose}=await import(new URL("src/views-outside.mjs",document.baseURI).href),out={};
    const run=async(name,door,ear,seed)=>{
      let x=seed;const random=seed?()=>(x=x*16807%2147483647)/2147483647:undefined; // where the loops begin is chance
      const s=sim.initialState();Object.assign(s.engines[0],{phase:"idle",n1:20.1,n2:70.2,running:true});s.doors.L1=door;s.externalConnected=false;
      const {channels:[l,r]}=await bench.record({createAudio,baseUrl,seconds:7,random,begin:a=>{a.setVolume("ambient",0);if(ear)a.setPlace("outside",ear);a.sync(s);}}); // the engine alone
      out[name]=[l,r].map(d=>db(rms(d,240000,336000)));
    };
    for(const seed of [0,12345,424242,5550123,8675309]){await run("closed "+seed,0,null,seed);await run("open "+seed,1,null,seed);}
    for(const id of Object.keys(outsideViews)){const ear=[];writeOutsidePose(ear,id,.46);await run(id,0,ear.slice(0,6));}
    return out;
  });
  console.log("engine 1 at idle, left/right dBFS: "+Object.entries(places).map(([n,v])=>n+" "+v.map(x=>x.toFixed(1)).join("/")).join(", "));
  for(const [name,[left]] of Object.entries(places))if(name.startsWith("open"))assert.ok(left>places[name.replace("open","closed")][0]+1,"an open door lets the engine in: "+name);
  const views=Object.entries(places).filter(([n])=>n.startsWith("out"));
  assert.equal(views.toSorted((a,b)=>b[1][0]+b[1][1]-a[1][0]-a[1][1])[0][0],"outEngine");
  assert.ok(places.outFront[1]>places.outFront[0]+1,"seen from the front, engine 1 is on the right");
  assert.ok(new Set(views.map(([,v])=>v.map(x=>Math.round(x)).join())).size>=5,"the views sound alike");
  // Seen first, on an upright phone and in clear weather. Above 300 Hz: that is about what the speaker of a phone plays.
  // The weather is measured from 2 to 4 s, while it still comes in. Later it is 1.5 dB louder.
  const first=await inPage(async({bench,createAudio,sim,baseUrl,db,rms})=>{
    const {writeOutsidePose}=await import(new URL("src/views-outside.mjs",document.baseURI).href),ear=[];writeOutsidePose(ear,"outFrontLeft",.46);
    const above=data=>{const k=Math.exp(-2*Math.PI*300/48000);let from=data;for(let n=0;n<4;n++){const to=new Float32Array(data.length);for(let i=1;i<data.length;i++)to[i]=k*(to[i-1]+from[i]-from[i-1]);from=to;}return from;};
    const run=async(change,inside)=>{
      const s=sim.initialState();s.externalConnected=false;change?.(s);
      const {channels}=await bench.record({createAudio,baseUrl,seconds:7,begin:a=>{if(change)a.setVolume("ambient",0);if(!inside)a.setPlace("outside",ear.slice(0,6));a.setWeather("clear");a.sync(s);}});
      const from=change?240000:96000;return Math.max(...channels.map(d=>db(rms(above(d),from,from+96000))));
    };
    return {weather:await run(),apu:await run(s=>{for(const id of ["BatteryBtn1","APUMasterBtn","APUStartBtn"])sim.operate(s,id);sim.advance(s,67);}),
      engines:await run(s=>{for(const e of s.engines)Object.assign(e,{phase:"idle",n1:20.1,n2:70.2,running:true});}),cold:await run(null,true)};
  });
  console.log("first outside view, upright phone, above 300 Hz: "+Object.entries(first).map(([n,v])=>n+" "+v.toFixed(1)).join(", ")+" dBFS (cold: weather inside)");
  assert.ok(first.apu>first.weather+4,"the APU is lost in the wind");assert.ok(first.engines>first.apu+4);assert.ok(first.cold>first.weather-12,"a cold flight deck is silent");

  // ---- the page itself: the last flight goes on, the page is hidden, the graphics context is lost ----
  const flight=await open(LAYOUTS[process.env.SMOKE_LAYOUT||"phone"]);
  await flight.addInitScript(()=>{
    localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"low",coach:false,chatter:"off",toolsRest:false}));
    // Listens to what leaves for the loudspeaker.
    const heard=globalThis.heard=[],real=AudioNode.prototype.connect;
    AudioNode.prototype.connect=function(to,...more){
      if(to===this.context.destination&&!(this.context instanceof OfflineAudioContext)){const ear=this.context.createAnalyser();ear.fftSize=8192;real.call(this,ear);heard.push(ear);}
      return real.call(this,to,...more);
    };
    globalThis.loudness=()=>{const data=new Float32Array(8192);return heard.map(ear=>{ear.getFloatTimeDomainData(data);return Math.sqrt(data.reduce((a,v)=>a+v*v,0)/data.length);});};
  });
  const goesOn=async what=>{
    await flight.waitForFunction(()=>heard.length===1&&heard[0].context.state==="running"&&loudness()[0]>1e-3,null,{timeout:30000}).catch(()=>{});
    const now=await flight.evaluate(()=>[heard.map(ear=>ear.context.state),loudness()]);console.log("  "+what+": "+JSON.stringify(now));
    assert.deepEqual(now[0],["running"],what);assert.ok(now[1][0]>1e-3,what+": silent");
  };
  const hide=on=>flight.evaluate(on=>{Object.defineProperty(document,"hidden",{configurable:true,get:()=>on});document.dispatchEvent(new Event("visibilitychange"));},on);
  // Every place that the page tells the player: name and where the ear is.
  await flight.route("**/src/audio.mjs*",async route=>{const answer=await route.fetch(),text=await answer.text(),head="function setPlace(name,at){";assert.ok(text.includes(head));await route.fulfill({response:answer,body:text.replace(head,head+"(globalThis.places||=[]).push([name,at]);")});});
  await flight.goto(url,{waitUntil:"domcontentloaded"});await press(flight,"#enterButton");await expectReady(flight);
  for(const id of ["BatteryBtn1","BatteryBtn2","ExtPwrBtn"]){await system(flight,"elec");await press(flight,controlIn(id));}
  await goesOn("on ground power");await flight.waitForTimeout(1500);
  await flight.reload({waitUntil:"domcontentloaded"});await press(flight,"#resumeButton");await expectReady(flight);await goesOn("the last flight");
  await hide(true);await flight.waitForFunction(()=>heard[0].context.state==="suspended",null,{timeout:5000});
  const stood=await flight.evaluate(()=>heard[0].context.currentTime);await flight.waitForTimeout(700);assert.equal(await flight.evaluate(()=>heard[0].context.currentTime),stood,"sound for a page that nobody sees");
  await hide(false);await goesOn("back at the page");
  await press(flight,"#placeButton");await flight.waitForFunction(()=>document.querySelector("#placeButton").textContent==="回座艙",null,{timeout:90000});await goesOn("outside");
  await press(flight,"#placeButton");await flight.waitForFunction(()=>document.querySelector("#placeButton").textContent==="看機外");
  const told=(await flight.evaluate(()=>places)).slice(-2);console.log("  the ear: "+told.map(([name,at])=>name+" "+at.slice(0,3).map(v=>v.toFixed(1)).join(" ")).join(", "));
  assert.deepEqual(told.map(([name])=>name),["outside","inside"]);
  for(const [name,at] of told)assert.equal(Math.hypot(...at.slice(0,3))<2.5,name==="inside","the ear is not where the picture is: "+name+" "+at);
  await press(flight,"#placeButton");await flight.waitForFunction(()=>document.querySelector("#placeButton").textContent==="回座艙");await goesOn("outside again");
  await flight.evaluate(()=>{
    const canvas=document.querySelector("#world"),lose=canvas.getContext("webgl2").getExtension("WEBGL_lose_context");
    canvas.addEventListener("webglcontextlost",()=>setTimeout(()=>lose.restoreContext(),300),{once:true});canvas.addEventListener("webglcontextrestored",()=>{globalThis.returned=true;},{once:true});lose.loseContext();
  });
  await flight.waitForFunction(()=>globalThis.returned,null,{timeout:15000});await flight.waitForTimeout(500);
  await expectReady(flight);await goesOn("after a lost graphics context");await flight.close();

  assert.deepEqual(errors,[]);
  console.log("sound: all checks passed");
}finally{await browser.close();}
