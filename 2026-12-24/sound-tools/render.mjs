// node render.mjs <base|snd> <scene,scene,...|all>   -> raw/<which>-<scene>.f32 (stereo 48 kHz) + .json
import {chromium} from "playwright";
import {writeFileSync} from "node:fs";
const which=process.argv[2],url="http://127.0.0.1:"+({base:8138,snd:8139,work:8140})[which]+"/",want=process.argv[3],raw=new URL("./raw/",import.meta.url);
const browser=await chromium.launch({channel:"chromium",headless:true}),page=await browser.newPage();
await page.exposeFunction("save",(name,b64)=>{writeFileSync(new URL(name,raw),Buffer.from(b64,"base64"));});
page.on("pageerror",e=>console.log("ERR",e.message));page.on("console",m=>{if(m.type()==="error")console.log("C",m.text());});
try{
  await page.goto(url+"public/assets/a320/LICENSE.txt");
  await page.evaluate(b=>{const e=document.createElement("base");e.href=b;document.head.append(e);},url);
  const log=await page.evaluate(async([which,want])=>{
    const from=f=>import(new URL(f,document.baseURI).href);
    const [bench,{createAudio},samples,sim,vo,vi]=await Promise.all(["tests/sound-bench.mjs","src/audio.mjs","src/audio-samples.mjs","src/sim.mjs","src/views-outside.mjs","src/views.mjs"].map(from));
    const baseUrl=new URL("public/audio/",document.baseURI).href,log=[],NEW=which!=="base",VOL={master:.8,cockpit:.9,ambient:.6,atc:.9,chatter:.6};
    const put=async(name,chs)=>{const n=chs[0].length,all=new Float32Array(n*2);chs.forEach((c,k)=>{for(let i=0;i<n;i++)all[i*2+k]=c[i];});
      const b64=await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result.split(",")[1]);f.readAsDataURL(new Blob([all]));});await save(name,b64);};
    const ear=(id,aspect=16/9)=>{const e=[];if(id in vo.outsideViews)vo.writeOutsidePose(e,id,aspect);else vi.writePose(e,id,aspect);return e.slice(0,6);};
    const op=(s,...ids)=>{for(const i of ids)sim.operate(s,i);return s;},run=(s,t)=>{for(let i=0;i<t;i+=.25)sim.advance(s,.25);return s;};
    const S={cold:()=>sim.initialState(),ext:()=>run(op(S.cold(),"BatteryBtn1","BatteryBtn2","ExtPwrBtn"),3),
      apu:()=>run(op(S.ext(),"APUMasterBtn","APUStartBtn"),72),packs:()=>run(op(S.apu(),"APUBleedBtn"),12),
      eng:()=>{const s=S.packs();op(s,"LFuelTank1Btn","LFuelTank2Btn","RFuelTank1Btn","RFuelTank2Btn","ExtPwrBtn");s.externalConnected=false;s.engineMode=1;s.ground.services={};s.ground.startClearance=true;return s;},
      one:()=>run(op(S.eng(),"Rcutoff"),70),idleApu:()=>run(op(S.one(),"Lcutoff"),75),idle:()=>run(op(S.idleApu(),"APUBleedBtn","APUMasterBtn"),220),
      start1:n2=>{const s=op(S.eng(),"Lcutoff");while(s.engines[0].n2<n2)sim.advance(s,.25);return s;}};
    const note=s=>s.engines.map(e=>e.phase+" "+e.n2.toFixed(0)).join("/")+" apu "+s.apu.phase+" "+s.apuN.toFixed(0)+(s.hydraulics.ptuRunning?" PTU":"")+" psi "+Object.values(s.hydraulics.psi).map(Math.round);
    /** o: view, hours, weather, at:{time:id or function(s,a)}, go:{time:view}, move: advance the simulator, speak:{time:file} */
    async function make(name,s,seconds,o={}){
      let view=o.view||"captain",late=null;const lines=[],decoded={};
      const go=(a,id)=>{const out=x=>x in vo.outsideViews,was=view;view=id;const e=ear(id,o.aspect);
        if(out(was)!==out(id))a.setPlace(out(id)?"outside":"inside",NEW||out(id)?e:undefined);else if(NEW)a.setEar(e,out(id));else late=e;};
      const r=await bench.record({createAudio,baseUrl,seconds,every:.25,begin:a=>{for(const [b,v] of Object.entries(o.volumes||VOL))a.setVolume(b,v);a.setWeather(o.weather||"clear");a.setTime(o.hours??17.5);if(view in vo.outsideViews)a.setPlace("outside",ear(view,o.aspect));a.sync(s);},
        ready:async(a,ctx)=>{ // everything of the loops, so that nothing arrives in the middle
          for(const f of Object.values(o.speak||{}))decoded[f]=await ctx.decodeAudioData(await(await fetch(baseUrl+f)).arrayBuffer());
          if(o.all!==false){const names=[...new Set(Object.values(samples.LOOPS).map(l=>l.sample))].filter(n=>n!=="rain");for(const n of Object.keys(samples.LOOPS))if(!["wind","gust","apron","rain"].includes(n)&&!samples.LOOPS[n].hear(s).level)a.setLoop(n,true,{gain:1e-6}),a.setLoop(n,false,{fade:.02});await bench.allReady(a,names);a.sync(s);}
        },
        step:(t,a,ctx)=>{const T=Math.round(t*4)/4;if(late){a.setEar(late);late=null;}
          if(o.move!==false&&T>0)sim.advance(s,.25);const act=o.at?.[T];if(act){for(const x of [act].flat())if(typeof x==="string"){a.press(x);lines.push([T,x,sim.operate(s,x)]);}else x(s,a);}
          a.setSpeed(1);a.sync(s);if(o.go?.[T])go(a,o.go[T]);else if(NEW)a.setEar(ear(view,o.aspect));
          const f=o.speak?.[T];if(f){const b=decoded[f],src=ctx.createBufferSource();src.buffer=b;src.connect(a.bus(f.split("/")[0]));src.start(ctx.currentTime);a.speech(b.duration,f.split("/")[0]);lines.push([T,"speech",b.duration]);}
          if(T%1===0)lines.push([T,note(s),view]);}});
      await put(which+"-"+name+".f32",r.channels);log.push({name,peak:r.peak,fail:r.failures,lines});
    }
    const list={
      startIn:()=>make("startIn",S.eng(),66,{at:{2:"Rcutoff"}}),
      startOut:()=>make("startOut",S.eng(),66,{view:"outEngine",at:{2:"Lcutoff"}}),
      startFront:()=>make("startFront",S.eng(),66,{view:"outFrontLeft",at:{2:"Lcutoff"}}),
      apuIn:()=>make("apuIn",op(S.ext(),"APUMasterBtn"),76,{at:{2:"APUStartBtn"}}),
      ptu:()=>make("ptu",S.ext(),40,{at:{2:"YellowElecPump"}}),
      speechOut:()=>make("speechOut",S.idle(),19,{view:"outEngine",speak:{4:"atc/clearance-2.mp3"}}),
      speechWing:()=>make("speechWing",S.idle(),19,{view:"outWing",speak:{4:"atc/clearance-2.mp3"}}),
      speechIn:()=>make("speechIn",S.idle(),19,{speak:{4:"atc/clearance-2.mp3"}}),
      speechCross:()=>make("speechCross",S.idle(),19,{speak:{4:"atc/clearance-2.mp3"},go:{6:"outEngine",10:"captain"}}),
      views:()=>make("views",S.idle(),19,{go:{4:"outFrontLeft",8:"outEngine",12:"outTail",15:"captain"}}),
      viewsExt:()=>make("viewsExt",S.ext(),19,{go:{4:"outFrontLeft",8:"outEngine",12:"outTail",15:"captain"}}),
      viewsCold:()=>make("viewsCold",S.cold(),12,{go:{4:"outFrontLeft",8:"captain"}}),
      viewsStart:()=>make("viewsStart",S.start1(35),12,{move:false,go:{4:"outEngine",8:"captain"}}),
      viewsPacks:()=>make("viewsPacks",S.packs(),16,{go:{4:"outFront",7:"outTail",10:"outFront",13:"captain"}}),
      viewsQuick:()=>make("viewsQuick",S.idle(),10,{go:{4:"outEngine",4.25:"captain",4.5:"outEngine",4.75:"captain"}}),
      flaps:()=>make("flaps",run(op(S.idle()),2),19,{at:{2:s=>{s.flapLever=2;},11:s=>{s.flapLever=0;}}}),
      flapsOut:()=>make("flapsOut",S.idle(),19,{view:"outWing",at:{2:s=>{s.flapLever=2;},11:s=>{s.flapLever=0;}}})
    };
    // still pictures of the levels: state x view
    for(const [st,mk] of Object.entries({cold:S.cold,ext:S.ext,apu:()=>{const s=S.apu();s.externalConnected=false;return s;},packs:()=>{const s=S.packs();s.externalConnected=false;return s;},start35:()=>S.start1(35),start20:()=>S.start1(20),idle:S.idle,noeng:()=>{const s=S.idle();for(const e of s.engines)Object.assign(e,{n1:0,n2:0});return s;},idleL1:()=>{const s=S.idle();s.doors.L1=1;return s;},ypump:()=>run(op(S.ext(),"YellowElecPump"),1)}))
      for(const v of ["captain","tablet","outFrontLeft","outFront","outEngine","outWing","outTail","outTerminal"])list["still-"+st+"-"+v]=()=>make("still-"+st+"-"+v,mk(),4,{view:v,move:false,all:false});
    const names=want==="all"?Object.keys(list).filter(n=>!n.startsWith("still")):want.split(",").flatMap(w=>w.endsWith("*")?Object.keys(list).filter(n=>n.startsWith(w.slice(0,-1))):[w]);
    for(const n of names)await list[n]();
    return log;
  },[which,want]);
  for(const l of log){writeFileSync(new URL(which+"-"+l.name+".json",raw),JSON.stringify(l));console.log(l.name,"peak",(20*Math.log10(l.peak)).toFixed(1),l.fail.length?l.fail:"");}
}finally{await browser.close();}
