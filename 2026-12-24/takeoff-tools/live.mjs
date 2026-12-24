// usage: node live.mjs outdir weather hour view start every count [dragx,dragy] [speed]: lets time pass, takes pictures as it goes
import {createRequire} from "node:module";const require=createRequire(import.meta.url);const {chromium}=require("playwright");
import fs from "node:fs";
const [out,weather,hour,view,start,every,count,drag="0,0",speed="1"]=process.argv.slice(2);fs.mkdirSync(out,{recursive:true});
const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-webgl"]});
const p=await b.newPage({viewport:{width:800,height:450},deviceScaleFactor:1});
p.on("console",m=>{if(m.type()==="error")console.log(view,m.text().slice(0,300));});p.on("pageerror",e=>console.log("ERR",e.stack.slice(0,500)));
await p.addInitScript(([w,h])=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"low",coach:false,marksSeen:true,time:h,weather:w})),[weather,Number(hour)]);
await p.goto(`http://127.0.0.1:8123/?depart&panel=0&speed=${speed}&at=${start}`);await p.locator("#enterButton").click();
await p.waitForFunction(()=>["ready","error"].includes(document.querySelector("#loadStatus")?.dataset.phase),null,{timeout:120000});
if(view!=="captain")await p.evaluate(v=>document.querySelector(`[data-view="${v}"]`).click(),view);
await p.waitForTimeout(10000);
const [dx,dy]=drag.split(",").map(Number);
if(dx||dy){await p.mouse.move(400,200);await p.mouse.down();for(let i=1;i<=8;i++)await p.mouse.move(400+dx*i/8,200+dy*i/8);await p.mouse.up();await p.waitForTimeout(800);}
await p.evaluate(()=>[...document.querySelectorAll("#departPanel button")][0].click());
for(let i=0;i<+count;i++){await p.waitForTimeout(+every);await p.screenshot({path:`${out}/${view}-${weather}-${hour}-${start}-${String(i).padStart(2,"0")}.png`});}
console.log(view,start,await p.evaluate(()=>document.querySelector("#departBar")?.innerText.replace(/\s+/g," ")));
await b.close();
