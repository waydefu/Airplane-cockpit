// node -r ./kept.cjs sk.mjs port tier tag poses.json
import {createRequire} from "node:module";import fs from "node:fs";const {chromium}=createRequire("/opt/node-tools/")("playwright");
const [port,tier,tag,file]=process.argv.slice(2),V=JSON.parse(fs.readFileSync(file));
const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--enable-webgl"]});
const p=await b.newPage({viewport:{width:1280,height:546},deviceScaleFactor:1});const errs=[];p.on("pageerror",e=>errs.push(e.message));p.on("console",m=>{if(m.type()==="error"||/THREE\./.test(m.text()))errs.push(m.text().slice(0,300));});
await p.addInitScript(([tier])=>{localStorage.setItem("a320-settings-v1",JSON.stringify({tier,coach:false,marksSeen:true,toolsRest:false,time:11,weather:"cloudy",volume:{master:0}}));
  const raf=window.requestAnimationFrame.bind(window);let held=[],last=0;window.__go=true;window.requestAnimationFrame=f=>window.__go?raf(t=>{if(window.__go){last=t;f(t);}else held.push(f);}):(held.push(f),0);
  window.__step=ms=>{last+=ms;for(const f of held.splice(0))f(last);};},[tier]);
const patch=(file,from,to)=>p.route(`**/src/${file}*`,async r=>{const x=await r.fetch();let t=await x.text();if(!t.includes(from)){console.log("not found",file,from);process.exit(1);}await r.fulfill({response:x,body:t.replace(from,to)});});
const o="export function writeOutsidePose(out,id,aspect,{own=false}={}){",g="sample(frameMs){";
await patch("views-outside.mjs",o,o+"if(window.__pose){window.__pose.forEach((v,i)=>{out[i]=v;});return {min:.2,max:400};}");
await patch("performance.mjs",g,g+"return null;");
if(process.env.SET)await patch("aircraft-logic.mjs","setState(state){","setState(state){{const [f,c]=("+JSON.stringify(process.env.SET)+").split(',').map(Number);state={...state,flaps:f,slats:f?27:0,doors:{...state.doors,cargoFwd:c,cargoAft:c}};}");
if(process.env.ALT)await p.route("**/src/outside-rivets-logic.mjs*",async r=>{const x=await r.fetch();await r.fulfill({response:x,body:fs.readFileSync(process.env.ALT,"utf8")});});
if(process.env.NORIV)await patch("outside-material.mjs","if(shine>1.5){vec3 step_","if(shine>9.){vec3 step_");
const at=process.env.AT||"boarding:90";
await p.goto(`http://127.0.0.1:${port}/?depart&alone&panel=0&at=${at}`);await p.locator("#enterButton").click();
await p.waitForFunction(()=>["ready","error"].includes(document.querySelector("#loadStatus")?.dataset.phase),null,{timeout:240000});
await p.addStyleTag({content:"body *{visibility:hidden!important}canvas{visibility:visible!important}"});
const quiet=()=>p.waitForFunction(()=>document.querySelector("#netStatus").hidden,null,{timeout:150000}).catch(()=>console.log("still loading"));
await p.waitForTimeout(3000);await quiet();
await p.evaluate(q=>{window.__pose=q;document.querySelector('[data-view="outWing"]').click();},[...V[0][1],...V[0][2],V[0][3]]);
await p.waitForFunction(()=>!document.querySelector('[data-views-of="outside"]').hidden,null,{timeout:240000});await p.waitForTimeout(10000);await quiet();await p.waitForTimeout(3000);
await p.evaluate(()=>{window.__go=false;});await p.waitForTimeout(1500);
let k=0,prev="";
for(const [name,eye,to,fov] of V){
  const seq=name.match(/^([a-z]+?)(\d)$/),same=seq&&seq[1]===prev;prev=seq?seq[1]:"";
  await p.evaluate(([q,id,same])=>{window.__pose=q;document.querySelector(`[data-view="${id}"]`).click();},[[...eye,...to,fov],["outWing","outTail"][++k%2],!!same]);
  const [n,ms]=same?[8,150]:[10,150];for(let i=0;i<n;i++){await p.evaluate(ms=>window.__step(ms),ms);await p.waitForTimeout(150);}
  await p.screenshot({path:`${tag}-${name}.png`,timeout:120000});
}
console.log(tag,"done",errs.slice(0,5));await b.close();
