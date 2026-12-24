// the site as it really looks, for "you have just seen a web page": before and after one press
import {createRequire} from "node:module";const {chromium}=createRequire("/opt/node-tools/")("playwright");
const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-webgl"]});const p=await b.newPage({viewport:{width:1280,height:720}});
await p.addInitScript(()=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"high",coach:false,marksSeen:true,toolsRest:false,time:6.25,weather:"scattered"})));
await p.goto("http://127.0.0.1:8131/?depart&panel=0&at=stand");await p.locator("#enterButton").click();
await p.waitForFunction(()=>["ready","error"].includes(document.querySelector("#loadStatus")?.dataset.phase),null,{timeout:60000});
await p.waitForFunction(()=>!document.querySelector("#netStatus")||document.querySelector("#netStatus").hidden,null,{timeout:40000}).catch(()=>{});
await p.evaluate(()=>{for(const id of ["BatteryBtn1","BatteryBtn2","ExtPwrBtn"])document.querySelector(`[data-control="${id}"]`)?.click();});
await p.waitForTimeout(9000);await p.screenshot({path:"plan/page-a.png"});
await p.evaluate(()=>document.querySelector('[data-view="outFrontLeft"]')?.click());await p.waitForTimeout(9000);await p.screenshot({path:"plan/page-b.png"});await b.close();
