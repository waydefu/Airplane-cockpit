import {writeFileSync,readFileSync} from "node:fs";
import {createRequire} from "node:module";
const {chromium}=createRequire(process.env.A320_WORK+"/step7/")("playwright");
const url="http://127.0.0.1:8126/",dir=process.env.A320_WORK+"/sfx-space/ours/";
const g=JSON.parse(readFileSync(dir+"gains.json")),E=v=>g.ears[v+"/land"];
const near=[8.0,-2.2,8.6,11,-2.3,5.6]; // walked right up to the inlet of engine 1
const jobs=[["m-eng",E("outEngine")],["m-near",near],["m-in",null]].flatMap(([n,ear])=>[true,false].map(direct=>({name:n+(direct?"-d":"-l"),state:"idle",seconds:9,ear,direct,speech:true,ptu:true,clicks:true})));const old=[
 {name:"s-idle-in",state:"idle",seconds:8},{name:"s-idle-eng",state:"idle",seconds:8,ear:E("outEngine")},
 {name:"s-ext-front",state:"ext",seconds:8,ear:E("outFront")},{name:"s-packs-tail",state:"packs",seconds:8,ear:E("outTail")},{name:"s-L1-in",state:"idleL1",seconds:8},
 {name:"t-idle",state:"idle",seconds:12,moves:[[3,"outside",E("outEngine")],[6,"ear",E("outTail")],[9,"inside"]]},
 {name:"t-ext",state:"ext",seconds:12,moves:[[3,"outside",E("outFront")],[6,"ear",E("outTail")],[9,"inside"]]},
 ...[["l-eng",E("outEngine")],["l-near",near],["l-in",null]].flatMap(([n,ear])=>[true,false].map(direct=>({name:n+(direct?"-d":"-l"),state:"idle",seconds:9,ear,direct,speech:true,ptu:true,clicks:true})))
];
const b=await chromium.launch({headless:true}),p=await b.newPage();
await p.goto(url+"public/assets/a320/LICENSE.txt");await p.evaluate(u=>{const b=document.createElement("base");b.href=u;document.head.append(b);},url);
for(const job of jobs){
  const r=await p.evaluate(async([job,VOL])=>{
    const f=x=>import(new URL(x,document.baseURI).href),[bench,{createAudio},sim]=await Promise.all(["tests/sound-bench.mjs","src/audio.mjs","src/sim.mjs"].map(f));
    const s=sim.initialState(),run=t=>{for(let i=0;i<t;i+=.25)sim.advance(s,.25);},op=(...ids)=>ids.forEach(i=>sim.operate(s,i));
    op("BatteryBtn1","BatteryBtn2","ExtPwrBtn");run(3);
    if(job.state!=="ext"){op("APUMasterBtn","APUStartBtn");run(72);op("ExtPwrBtn");sim.requestService(s,"power");run(120);op("APUBleedBtn");run(20);}
    if(job.state.startsWith("idle")){if(job.state==="idleL1")sim.operateDoor(s,"L1");run(60);sim.selectPosition(s,"eng_mode",2);op("Rcutoff");run(80);op("Lcutoff");run(80);sim.selectPosition(s,"eng_mode",1);op("APUBleedBtn","APUMasterBtn");run(220);}
    if(job.ptu)s.hydraulics.ptuRunning=true;
    const file=await(await fetch(new URL("public/audio/atc/clearance-2.mp3",document.baseURI))).arrayBuffer();
    const res=await bench.record({createAudio,baseUrl:new URL("public/audio/",document.baseURI).href,seconds:job.seconds,direct:!!job.direct,
      begin:a=>{for(const [k,v] of Object.entries(VOL))a.setVolume(k,v);a.setWeather("clear");a.setTime(17.5);if(job.ear)a.setPlace("outside",job.ear);a.sync(s);},
      ready:async(a,ctx)=>{if(!job.speech)return;const src=ctx.createBufferSource();src.buffer=await ctx.decodeAudioData(file);src.connect(a.bus("atc"));src.start(3);job.len=src.buffer.duration;},
      step:(t,a)=>{if(job.speech&&Math.abs(t-3)<.01)a.speech(job.len);
        if(job.clicks&&(t*4|0)%6===0&&t>1){a.play("relay");a.play("master");}
        for(const [at,kind,ear] of job.moves||[])if(Math.abs(t-at)<.01){if(kind==="ear")a.setEar(ear);else a.setPlace(kind,ear);}}});
    const enc=d=>{const u=new Uint8Array(d.slice().buffer);let t="";for(let i=0;i<u.length;i+=32768)t+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(t);};
    return {ch:res.channels.map(enc),peak:res.peak,failures:res.failures};
  },[job,{master:1,cockpit:1,ambient:1,atc:1,chatter:1}]);
  r.ch.forEach((c,i)=>writeFileSync(dir+"rec-"+job.name+"-"+i+".f32",Buffer.from(c,"base64")));
  console.log(job.name,"peak",(20*Math.log10(r.peak)).toFixed(1),r.failures.join());
}
await b.close();
