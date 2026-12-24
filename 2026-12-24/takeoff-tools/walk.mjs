// usage: node walk.mjs outdir weather hour view wait id,id,...  [drag dx,dy] : one page, put at each place in turn
import {createRequire} from "node:module";const require=createRequire(import.meta.url);const {chromium}=require("playwright");
import fs from "node:fs";
const [out,weather,hour,view,wait,ids,wheel="0",drag="0,0",run=""]=process.argv.slice(2);fs.mkdirSync(out,{recursive:true});
const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-webgl"]});
const p=await b.newPage({viewport:{width:960,height:540},deviceScaleFactor:1});
p.on("console",m=>{if(["error","warning"].includes(m.type())&&!/GPU stall|swiftshader/i.test(m.text()))console.log(view,m.text().slice(0,300));});p.on("pageerror",e=>console.log("ERR",e.stack.slice(0,500)));
await p.addInitScript(([w,h])=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"medium",coach:false,marksSeen:true,time:h,weather:w})),[weather,Number(hour)]);
const list=ids.split(",");
await p.goto(`http://127.0.0.1:8123/?depart&panel=0&at=${list[0]}`);await p.locator("#enterButton").click();
await p.waitForFunction(()=>["ready","error"].includes(document.querySelector("#loadStatus")?.dataset.phase),null,{timeout:120000});
if(view!=="captain")await p.evaluate(v=>document.querySelector(`[data-view="${v}"]`).click(),view);
await p.waitForTimeout(14000);
const [dx,dy]=drag.split(",").map(Number);
if(dx||dy){await p.mouse.move(480,250);await p.mouse.down();for(let i=1;i<=8;i++)await p.mouse.move(480+dx*i/8,250+dy*i/8);await p.mouse.up();await p.waitForTimeout(800);}
if(+wheel){await p.mouse.move(480,250);for(let i=0;i<Math.abs(+wheel);i++){await p.mouse.wheel(0,Math.sign(+wheel)*200);await p.waitForTimeout(120);}}
for(const [i,id] of list.entries()){if(i)await p.evaluate(a=>{const b=document.querySelector("#departPanel [data-at]");b.dataset.at=a;b.click();},id);await p.waitForTimeout(+wait);
 await p.screenshot({path:`${out}/${view}-${weather}-${hour}-${String(i).padStart(2,"0")}-${id.replace(":","_")}.png`});}
await b.close();
