// url tier out: wing and tail, dry night, wet night, sunset
import {createRequire} from "node:module";const {chromium}=createRequire("/opt/node-tools/")("playwright");
const [url,tier,out]=process.argv.slice(2);
const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--enable-webgl"]});
const p=await b.newPage({viewport:{width:960,height:540},deviceScaleFactor:1});p.on("pageerror",e=>console.log("ERR",e.message));p.on("console",m=>{if(m.type()==="error")console.log(m.text().slice(0,300));});
await p.addInitScript(tier=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier,coach:false,marksSeen:true,toolsRest:false,time:21,weather:"scattered"})),tier);
await p.goto(url);await p.locator("#enterButton").click();
await p.waitForFunction(()=>["ready","error"].includes(document.querySelector("#loadStatus")?.dataset.phase),null,{timeout:90000});
const see=v=>p.evaluate(v=>document.querySelector(`[data-view="${v}"]`).click(),v);
await see("outWing");await p.waitForTimeout(2000);await p.waitForFunction(()=>document.querySelector("#netStatus").hidden,null,{timeout:60000}).catch(()=>console.log("still loading"));
for(const [n,time,w] of [["dry",21,"scattered"],["wet",21,"rain"],["sunset",17.95,"scattered"]]){
  await p.evaluate(([t,w])=>{const r=document.querySelector("#timeRange");r.value=String(t);r.dispatchEvent(new Event("input"));r.dispatchEvent(new Event("change"));const e=document.querySelector(`[data-weather="${w}"]`);if(!e)console.error("weathers "+[...document.querySelectorAll("[data-weather]")].map(x=>x.dataset.weather));else e.click();},[time,w]);
  for(const v of ["outWing","outTail","outFront"]){await see(v);await p.waitForTimeout(v==="outWing"?4500:1500);await p.screenshot({path:`${out}-${n}-${v}.png`});}}
await b.close();
