// node seat.mjs PORT OUT WxH time
import {createRequire} from "node:module";import fs from "node:fs";
const {chromium}=createRequire("/opt/node-tools/node_modules/")("playwright");
const [,,port,out,size,time]=process.argv,[w,h]=size.split("x").map(Number),R="REPO";
const kit=await import(R+"/tests/aircraft-kit.mjs"),sim=await import(R+"/src/sim.mjs"),save=await import(R+"/src/state-save.mjs");
const s=kit.withApuBleed();sim.requestService(s,"clearance");kit.run(s,25);s.dome=0;
const mem={};const stored=JSON.stringify({s});
const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const p=await b.newPage({viewport:{width:w,height:h},isMobile:w<h,hasTouch:w<h});
p.on("pageerror",e=>console.log("ERR",e.message));p.on("console",m=>{if(m.type()==="error"||/viewer\]|WebGL/.test(m.text()))console.log(m.text().slice(0,400));});
await p.addInitScript(()=>{globalThis.drawCalls=0;globalThis.frames=[];const q=WebGL2RenderingContext.prototype;for(const n of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){const r=q[n];q[n]=function(...a){globalThis.drawCalls++;return r.apply(this,a);};}
 if(WebGL2RenderingContext.prototype.multiDrawElementsWEBGL);const step=()=>{frames.push(drawCalls);requestAnimationFrame(step);};requestAnimationFrame(step);});
await p.addInitScript(([t,wx])=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"high",coach:false,toolsRest:false,time:Number(t),weather:wx})),[time,process.env.WX||"scattered"]);
const L=await import(R+"/src/state-save-logic.mjs");const text=JSON.stringify(L.packSave({state:s,guideDone:false,endSeen:false,seat:"captain",outside:null},Date.now()));
await p.addInitScript(x=>{if(!localStorage.getItem("a320-save"))localStorage.setItem("a320-save",x);},text);
await p.goto(`http://127.0.0.1:${port}/`);await p.locator(process.env.BTN||"#enterButton").click();
await p.waitForFunction(()=>document.querySelector("#loadStatus")?.dataset.phase==="ready",null,{timeout:120000});
await p.waitForFunction(()=>document.querySelector("#netStatus").hidden,null,{timeout:60000}).catch(()=>console.log("net busy"));
await p.waitForTimeout(4000);await p.screenshot({path:out});
const f=await p.evaluate(()=>{const d=frames.slice(1).map((x,i)=>x-frames[i]).slice(-60);return [Math.max(...d),d.filter(Boolean).length,d.length];});console.log("draws a picture",f);
await b.close();
