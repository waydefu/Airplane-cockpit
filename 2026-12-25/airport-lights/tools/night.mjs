// night.mjs <tag> <scene,...>|all  : fixed views at night, without the words of the page
import {createRequire} from "node:module";const {chromium}=createRequire("NODE_TOOLS/package.json")("playwright");
const [,,tag,want="all",port="8123"]=process.argv,S="WORK/shots/";
export const SCENES={
  cockLine:{at:"lineUp",view:"captain",look:[0,-100],time:21},cockTaxi:{at:"700",view:"captain",look:[0,-100],time:21},cockTurn:{at:"turn",view:"captain",look:[0,-100],time:21},
  cockDusk:{at:"lineUp",view:"captain",look:[0,-100],time:18.7},cockRain:{at:"lineUp",view:"captain",look:[0,-100],time:21,weather:"rain"},cockDay:{at:"lineUp",view:"captain",look:[0,-100],time:12},
  outLine:{at:"lineUp",view:"outFrontLeft",time:21},outTail:{at:"lineUp",view:"outTail",time:21,zoom:12},outTaxi:{at:"700",view:"outFront",time:21,zoom:8},
  apron:{at:"stand",view:"outTerminal",time:21,zoom:10},apronDusk:{at:"stand",view:"outTerminal",time:18.7,zoom:10},apronRain:{at:"stand",view:"outFrontLeft",time:21,weather:"rain",zoom:8},apronDay:{at:"stand",view:"outTerminal",time:12,zoom:10},
  stand:{at:"stand",view:"captain",look:[0,-100],time:21}
};
SCENES.cab428={at:'stand',view:'main',time:4.47,own:1};SCENES.cab21={at:'stand',view:'main',time:21};
const list=want==="all"?Object.keys(SCENES):want.split(",");
const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const groups={};for(const t of [4.6,4.95,5.05,5.2]){SCENES['stand'+t]={at:'stand',view:'outTerminal',time:t,zoom:10,own:1};SCENES['push'+t]={at:'460',view:'outFrontLeft',time:t,zoom:8,own:1};}SCENES.push21={at:'460',view:'outFrontLeft',time:21,zoom:8};SCENES.far={at:'lineUp',view:'outTail',time:21,zoom:30};for(const id of list)(groups[SCENES[id].at+(SCENES[id].own?'|'+SCENES[id].time:'')]||=[]).push(id);
const t0=Date.now(),hide=".deck>:not(canvas),.deck>:not(canvas) *{visibility:hidden!important}";
for(const [at,ids] of Object.entries(groups)){
  const p=await b.newPage({viewport:{width:900,height:520},deviceScaleFactor:1,reducedMotion:"reduce"});p.on("pageerror",e=>console.log("ERR",e.message));p.on("console",m=>{if(m.type()==="error")console.log("LOG",m.text().slice(0,900));});
  const first=SCENES[ids[0]];
  if(process.env.PROBE)await p.route("**/src/environment.mjs*",async r=>{const a=await r.fetch();let t=await a.text();t=t.replace("const b=3/w.visibility;","const b=3/w.visibility;console.error('PROBE',hours,el.toFixed(2),L.luma(amb).toFixed(4),shared.uLamp.value.toFixed(3),!!own);");await r.fulfill({response:a,body:t});});
  if(process.env.FLASH)await p.route("**/src/environment-shaders.mjs*",async r=>{const a=await r.fetch();let t=await a.text();t=t.replace("on=uOn*step(.94,fract(uTime*2.-info.z*.5))*2.5","on="+(process.env.FLASH==="1"?"uOn*2.5":"0."));await r.fulfill({response:a,body:t});});
  if(process.env.NOSKY)await p.route("**/assets/sky/**",r=>r.abort());
  await p.addInitScript(s=>localStorage.setItem("a320-settings-v1",JSON.stringify(s)),{tier:process.env.TIER||"low",coach:false,marksSeen:true,time:first.time,weather:first.weather||"clear"});
  await p.goto(`http://127.0.0.1:${port}/?depart&alone&panel=0&at=${at.split('|')[0]}`,{waitUntil:"domcontentloaded"});await p.locator("#enterButton").click();
  const quiet=ms=>p.waitForFunction(()=>document.querySelector("#netStatus").hidden,null,{timeout:ms}).catch(()=>console.log("still loading"));
  await p.waitForFunction(()=>document.querySelector("#loadStatus")?.dataset.phase==="ready"||(document.querySelector("#loadStatus")?.dataset.phase==="error"&&(()=>{throw Error(document.querySelector("#loadStatus").textContent.slice(0,200))})()),null,{timeout:60000});await p.waitForTimeout(1500);await quiet(60000);await p.addStyleTag({content:hide});
  for(const id of ids){
    const q=SCENES[id];
    await p.evaluate(({view,time,weather,own})=>{const press=s=>document.querySelector(s).click();
      press(`[data-weather="${weather||"clear"}"]`);const r=[...document.querySelectorAll("[data-time]")].find(b=>+b.dataset.time===time);if(!own){if(!r)throw Error("time "+[...document.querySelectorAll("[data-time]")].map(b=>b.dataset.time));r.click();}
      if(weather)press(`[data-weather="${weather}"]`);if(!view.startsWith("out"))press(`[data-view="main"]`);press(`[data-view="${view}"]`);},q);
    if(q.view.startsWith("out"))await p.waitForFunction(()=>document.querySelector("#placeText").textContent==="回座艙",null,{timeout:100000});
    await p.waitForTimeout(1200);await quiet(20000);
    const c={x:450,y:260};
    if(q.look){await p.mouse.move(c.x,c.y);await p.mouse.down();await p.mouse.move(c.x+q.look[0],c.y+q.look[1],{steps:5});await p.mouse.up();}
    if(q.zoom){await p.mouse.move(c.x,c.y);for(let i=0;i<q.zoom;i++)await p.mouse.wheel(0,200);}
    await p.waitForTimeout(3500);
    await p.screenshot({path:S+tag+"-"+id+".png"});console.log(id,((Date.now()-t0)/1000).toFixed(0)+"s");
  }
  await p.close();
}
await b.close();
