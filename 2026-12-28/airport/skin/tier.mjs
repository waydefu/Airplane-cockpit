import {createRequire} from "node:module";const {chromium}=createRequire("/opt/node-tools/")("playwright");
const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--enable-webgl"]});
for(const port of process.argv.slice(2)){
const p=await b.newPage({viewport:{width:640,height:300}});const errs=[];p.on("pageerror",e=>errs.push(e.message));p.on("console",m=>{if(m.type()==="error")errs.push(m.text().slice(0,300));});
await p.addInitScript(()=>{localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"medium",coach:false,marksSeen:true,toolsRest:false,time:11,weather:"few",volume:{master:0}}));
 window.__made=0;const o=WebGL2RenderingContext.prototype.linkProgram;WebGL2RenderingContext.prototype.linkProgram=function(x){window.__made++;return o.call(this,x);};});
await p.route("**/src/aircraft.mjs*",async r=>{const x=await r.fetch();let t=await x.text();t=t.replace("const batches=[],","const batches=window.__batches=[],");await r.fulfill({response:x,body:t});});
await p.goto(`http://127.0.0.1:${port}/?depart&alone&panel=0&at=boarding:90`);await p.locator("#enterButton").click();
await p.waitForFunction(()=>document.querySelector("#loadStatus")?.dataset.phase==="ready",null,{timeout:240000});
await p.evaluate(()=>document.querySelector('[data-view="outWing"]').click());
await p.waitForFunction(()=>!document.querySelector('[data-views-of="outside"]').hidden&&window.__batches?.length>3,null,{timeout:240000});await p.waitForTimeout(15000);
const state=()=>p.evaluate(()=>window.__batches.filter(b=>b.material.defines.MAP).map(b=>b.material.defines.RIVETS?1:0).join(""));
console.log(port,"start medium",await state(),"instances",await p.evaluate(()=>window.__batches.map(b=>b.instanceCount).join()));
for(const t of ["high","medium","high","medium","low"]){
 const [gap,made]=await p.evaluate(t=>new Promise(done=>{const m=window.__made;let last=performance.now(),most=0;const t0=last;document.querySelector(`[data-tier="${t}"]`).click();
  const f=()=>{const n=performance.now();most=Math.max(most,n-last);last=n;n-t0<9000?requestAnimationFrame(f):done([most,window.__made-m]);};requestAnimationFrame(f);}),t);
 console.log(port,t,"RIVETS",await state(),"longest gap",Math.round(gap),"ms, programs made",made);}
console.log(port,errs.slice(0,4));await p.close();}
await b.close();
