// Audit: renders the site's sound to raw float files. Usage: node render.mjs <part>
import {chromium} from "playwright";
import {writeFileSync} from "node:fs";
const url="http://127.0.0.1:8126/",part=process.argv[2],raw=new URL("./raw/",import.meta.url);
const browser=await chromium.launch({channel:"chromium",headless:true});
const page=await browser.newPage();const start=Date.now();
await page.exposeFunction("save",(name,b64)=>{writeFileSync(new URL(name,raw),Buffer.from(b64,"base64"));});
page.on("pageerror",e=>console.log("ERR",e.message));
try{
  await page.goto(url+"public/assets/a320/LICENSE.txt");
  await page.evaluate(b=>{const e=document.createElement("base");e.href=b;document.head.append(e);},url);
  const log=await page.evaluate(async part=>{
    const from=f=>import(new URL(f,document.baseURI).href);
    const [bench,{createAudio},samples,sim,beds,synth,prep,texture]=await Promise.all(["tests/sound-bench.mjs","src/audio.mjs","src/audio-samples.mjs","src/sim.mjs","src/audio-beds.mjs","src/audio-synth.mjs","src/audio-prepare.mjs","src/views-outside.mjs"].map(from));
    const baseUrl=new URL("public/audio/",document.baseURI).href,log=[];
    const put=async(name,chs)=>{
      const n=chs[0].length,all=new Float32Array(n*chs.length);chs.forEach((c,k)=>{for(let i=0;i<n;i++)all[i*chs.length+k]=c[i];});
      const b64=await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result.split(",")[1]);f.readAsDataURL(new Blob([all]));});await save(name,b64);
    };
    const ready=()=>{const s=sim.initialState();for(const id of ["BatteryBtn1","BatteryBtn2","ExtPwrBtn"])sim.operate(s,id);return s;};
    const ear=(id,aspect=.46)=>{const e=[];texture.writeOutsidePose(e,id,aspect);return e.slice(0,6);};
    if(part==="beds"){
      const noise={};
      for(const n of Object.keys(beds.BEDS)){const r=await beds.renderBed(n,OfflineAudioContext),b=r.buffer;await put("bed-"+n+".f32",[...Array(b.numberOfChannels)].map((_,i)=>b.getChannelData(i)));log.push({name:n,kind:"bed",rate:b.sampleRate,ch:b.numberOfChannels,loopStart:r.loopStart,loopEnd:r.loopEnd});}
      for(const n of ["wind","gust","apron"]){const r=await synth.renderSynth(n,OfflineAudioContext,noise),b=r.buffer;await put("bed-"+n+".f32",[...Array(b.numberOfChannels)].map((_,i)=>b.getChannelData(i)));log.push({name:n,kind:"bed",rate:b.sampleRate,ch:b.numberOfChannels,loopStart:r.loopStart,loopEnd:r.loopEnd});}
      const ctx=new OfflineAudioContext(1,1,48000);
      const p=prep.createPreparer({getContext:()=>ctx,Offline:OfflineAudioContext,isOver:()=>false,fetchFile:async f=>new Uint8Array(await(await fetch(baseUrl+"a320/"+f)).arrayBuffer())});
      for(const n of Object.keys(samples.SAMPLES)){const r=await p.prepare(n),b=r.buffer;await put("rec-"+n+".f32",[b.getChannelData(0)]);log.push({name:n,kind:"rec",rate:b.sampleRate,ch:1,loopStart:r.loopStart,loopEnd:r.loopEnd,file:samples.SAMPLES[n].file});}
      return log;
    }
    const E=(s,i,o)=>Object.assign(s.engines[i],o),idle={phase:"idle",n1:20.1,n2:70.2,running:true};
    const apuOn=s=>{for(const id of ["APUMasterBtn","APUStartBtn"])sim.operate(s,id);sim.advance(s,70);return s;};
    const apuAt=(t)=>{const s=ready();for(const id of ["APUMasterBtn","APUStartBtn"])sim.operate(s,id);sim.advance(s,t);return s;};
    const packs=()=>{const s=apuOn(ready());sim.operate(s,"APUBleedBtn");sim.advance(s,10);return s;};
    const engines=(...e)=>{const s=packs();e.forEach((o,i)=>o&&E(s,i,o));s.externalPower=false;s.externalConnected=false;return s;};
    const after=()=>{const s=engines(idle,idle);sim.operate(s,"APUBleedBtn");sim.operate(s,"APUMasterBtn");sim.advance(s,118);sim.advance(s,100);return s;};
    const scenes={
      s1:{
        "cold-clear":[()=>sim.initialState()],"cold-night":[()=>sim.initialState(),{hours:2}],"cold-rain":[()=>sim.initialState(),{weather:"rain"}],"cold-fog":[()=>sim.initialState(),{weather:"fog"}],
        "battery":[()=>{const s=sim.initialState();sim.operate(s,"BatteryBtn1");sim.operate(s,"BatteryBtn2");return s;}],
        "external-power":[ready],"external-power-rain":[ready,{weather:"rain"}],"yellow-pump":[()=>{const s=ready();sim.operate(s,"YellowElecPump");sim.advance(s,8);return s;}],
        "apu-start-10":[()=>apuAt(30),{hold:1}],"apu-running":[()=>apuOn(ready())],"packs":[packs]},
      s2:{
        "start2-n2-15":[()=>engines(null,{phase:"motoring",starterTurning:true,n1:.9,n2:15})],"start2-n2-28":[()=>engines(null,{phase:"motoring",starterTurning:true,n1:1.7,n2:28})],
        "start2-n2-35":[()=>engines(null,{phase:"lit",starterTurning:true,n1:4,n2:35})],"start2-n2-50":[()=>engines(null,{phase:"lit",starterTurning:false,n1:11,n2:50})],
        "one-idle":[()=>engines(null,idle)],"both-idle-apu":[()=>engines(idle,idle)],"both-idle":[after],
        "both-idle-rain":[after,{weather:"rain"}],"shutdown-n2-20":[()=>{const s=engines({phase:"stopping",n1:6,n2:20},{phase:"stopping",n1:6,n2:20});return s;}],
        "both-idle-door-L1":[()=>{const s=after();s.doors.L1=1;return s;}],"external-power-door-L1":[()=>{const s=ready();s.doors.L1=1;return s;}]},
      s3:{}
    };
    for(const id of Object.keys(texture.outsideViews)){scenes.s3["out-idle-"+id]=[after,{ear:id}];}
    for(const [n,m,w] of [["weather",()=>{const s=sim.initialState();s.externalConnected=false;return s;}],["rain",()=>{const s=sim.initialState();s.externalConnected=false;return s;},"rain"],["gpu",()=>ready()],["apu",()=>{const s=apuOn(ready());s.externalConnected=false;return s;}]])scenes.s3["out-"+n]=[m,{ear:"outFrontLeft",weather:w}];
    scenes.s3["out-apu-tail"]=[()=>{const s=apuOn(ready());s.externalConnected=false;return s;},{ear:"outTail"}];
    const only=(s,o={})=>bench.record({createAudio,baseUrl,seconds:12,every:.5,begin:a=>{if(o.ear)a.setPlace("outside",ear(o.ear));a.setWeather(o.weather||"clear");a.setTime(o.hours??12);a.sync(s);}});
    if(scenes[part])for(const [name,[make,o]] of Object.entries(scenes[part])){const r=await only(make(),o);await put("scene-"+name+".f32",r.channels);log.push({name,peak:r.peak,rate:r.rate,fail:r.failures});}
    if(part==="clicks"){
      const kinds=Object.keys(samples.CLICKS),s=ready();
      const r=await bench.record({createAudio,baseUrl,seconds:2+kinds.length*1.5,every:.25,random:()=>.5,begin:a=>{a.setVolume("ambient",0);a.sync(sim.initialState());},
        step:(t,a)=>{const k=(Math.round(t*4)/4-1)/1.5;if(k>=0&&Math.abs(k-Math.round(k))<1e-6&&kinds[Math.round(k)])a.play(kinds[Math.round(k)]);}});
      await put("clicks.f32",r.channels);log.push({kinds,rate:r.rate,peak:r.peak});
    }
    if(part==="line1"||part==="line2"){
      const s=part==="line1"?sim.initialState():engines();
      if(part==="line2"){for(const id of ["LFuelTank1Btn","LFuelTank2Btn","RFuelTank1Btn","RFuelTank2Btn"])sim.operate(s,id);s.engineMode=1;s.ground.services={};s.ground.startClearance=true;}
      const plan=part==="line1"?{5:"BatteryBtn1",7:"BatteryBtn2",10:"ExtPwrBtn",20:"APUMasterBtn",22:"APUStartBtn",95:"APUBleedBtn",112:"YellowElecPump",122:"FlapsLever",140:"SeatBeltSwtch"}
        :{4:"Rcutoff",75:"Lcutoff",146:"APUBleedBtn",152:"FlapsLever",175:"Lcutoff",176:"Rcutoff"};
      const seconds=part==="line1"?150:235;
      const r=await bench.record({createAudio,baseUrl,seconds,rate:24000,every:.25,begin:a=>a.sync(s),step:(t,a)=>{
        if(t>0)sim.advance(s,.25);const id=plan[Math.round(t*4)/4];if(id){a.press(id);log.push([t,id,sim.operate(s,id)]);}
        if(Math.abs(t%5)<.01)log.push([t,s.apuN|0,s.engines.map(e=>e.phase+" "+e.n2.toFixed(0)).join("/"),s.hydraulics.ptuRunning?"PTU":""]);a.sync(s);}});
      await put(part+".f32",[r.channels[0],r.channels[1]]);log.push({peak:r.peak,rate:r.rate});
    }
    return log;
  },part);
  writeFileSync(new URL(part+".json",raw),JSON.stringify(log));console.log(JSON.stringify(log).slice(0,6000));
}finally{await browser.close();console.log((Date.now()-start)/1000+" s");}
