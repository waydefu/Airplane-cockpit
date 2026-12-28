// PORT=8181 TIME=11 TIER=high AT=boarding:60 W=1280 H=720 node look.mjs out '[["name",[eye],[target],fov,"in"?],...]' : pictures of the real page from chosen places
import {createRequire} from "node:module";import fs from "node:fs";const {chromium}=createRequire("/opt/node-tools/")("playwright");
const {PORT="8181",TIME="11",TIER="high",AT="boarding:60",W="1280",H="720",DPR="1",WEATHER="scattered",SWAP}=process.env,[out,views]=process.argv.slice(2),V=JSON.parse(views);
const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--enable-webgl"]});
const p=await b.newPage({viewport:{width:+W,height:+H},deviceScaleFactor:+DPR});p.on("pageerror",e=>console.log("ERR",e.message));p.on("console",m=>{if(m.type()==="error")console.log(m.text().slice(0,900));});
await p.addInitScript(([tier,time,weather])=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier,coach:false,marksSeen:true,toolsRest:false,time,weather,volume:{master:0}})),[TIER,+TIME,WEATHER]);
const change=(file,...prs)=>p.route("**/src/"+file+"*",async r=>{const x=await r.fetch();let t=await x.text();for(const [a,c] of prs){if(!t.includes(a))console.log("not found in",file,a.slice(0,60));t=t.replace(a,c);}await r.fulfill({response:x,body:t});});
await change("views-outside.mjs",["export function writeOutsidePose(out,id,aspect,{own=false}={}){","export function writeOutsidePose(out,id,aspect,{own=false}={}){if(globalThis.__pose){globalThis.__pose.forEach((v,i)=>{out[i]=v;});return {min:.2,max:120};}"]);
await change("views.mjs",["export function writePose(out,view,aspect=0){","export function writePose(out,view,aspect=0){if(globalThis.__in&&view===globalThis.__in[0]){globalThis.__in[1].forEach((v,i)=>{out[i]=v;});return out;}"]);
if(process.env.FREE)await change("outside-logic.mjs",["TARGET_HIGH=[36,8,20]","TARGET_HIGH=[90,8,90]"]);
if(SWAP){const S=JSON.parse(SWAP);for(const [f,...prs] of S)await change(f,...prs);}
await p.route("https://cdn.jsdelivr.net/npm/three@0.186.1/**",r=>r.fulfill({path:"WORK/round1/flow/three-npm/package/"+new URL(r.request().url()).pathname.split("three@0.186.1/")[1],headers:{"access-control-allow-origin":"*"}}));
await p.goto(`http://127.0.0.1:${PORT}/?depart&alone&panel=0&at=${AT}`);await p.locator("#enterButton").click();
await p.waitForFunction(()=>["ready","error"].includes(document.querySelector("#loadStatus")?.dataset.phase),null,{timeout:120000});
await p.addStyleTag({content:"body>*:not(#world):not(:has(#world)),.dock,.hud,#departBar,.notes,.toast,.deck>*:not(canvas):not(:has(canvas)),#simulator>*:not(canvas):not(:has(canvas)){opacity:0!important}"});
if(process.env.FREE)globalThis;
const outs=["outWing","outTail"],ins=["captain","firstOfficer"];let k=0,first=true;
for(const [name,eye,at,fov=45,where] of V){const id=(where?ins:outs)[k++%2],m=!where&&at[2]>19.9?(19.9-eye[2])/(at[2]-eye[2]):1,q=[...eye,...at.map((v,i)=>eye[i]+(v-eye[i])*m),fov];
 await p.evaluate(([id,q,where])=>{if(where)globalThis.__in=[id,q];else globalThis.__pose=q;document.querySelector(`[data-view="${id}"]`).click();},[id,q,where]);
 if(first&&!where){first=false;await p.waitForTimeout(3000);await p.waitForFunction(()=>document.querySelector("#netStatus").hidden,null,{timeout:120000}).catch(()=>console.log("still loading"));}
 await p.waitForTimeout(4500);await p.screenshot({path:`${out}-${name}.png`});}
await b.close();
