import {createRequire} from "node:module";const {chromium}=createRequire(import.meta.url)("playwright");
// node shot.mjs out at view w h tier [drag dx dy] [zoom]
const [out,at,view,w=1280,h=800,tier="high",dx=0,dy=0,zoom=0,time=10]=process.argv.slice(2);
const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-webgl"]});
const p=await b.newPage({viewport:{width:+w,height:+h},deviceScaleFactor:1});
p.on("pageerror",e=>console.log("ERR",e.message));p.on("console",m=>{if(/error|warn/.test(m.type()))console.log(m.text().slice(0,300));});
await p.addInitScript(([tier,time])=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier,coach:false,marksSeen:true,time:+time,toolsRest:false})),[tier,time]);
await p.goto((process.env.U||"http://127.0.0.1:8123/")+"?depart&panel=0&at="+at,{waitUntil:"domcontentloaded"});
await p.locator("#enterButton").click();
await p.waitForFunction(()=>["ready","error"].includes(document.querySelector("#loadStatus")?.dataset.phase),null,{timeout:120000});
console.log(await p.locator("#loadMessage").textContent());
await p.locator('.dock [data-sheet="views"]').click();await p.waitForTimeout(700);
await p.locator('[data-place="outside"]').click().catch(()=>{});await p.waitForTimeout(500);await p.locator(`[data-view="${view}"]`).click({timeout:8000});
await p.waitForFunction(()=>document.querySelector("#netStatus").hidden,null,{timeout:90000}).catch(()=>console.log("still loading"));
await p.waitForTimeout(4000);
if(+dx||+dy){await p.mouse.move(640,400);await p.mouse.down();for(let i=1;i<=8;i++)await p.mouse.move(640+dx*i/8,400+dy*i/8);await p.mouse.up();}
if(+zoom){await p.mouse.move(640,400);for(let i=0;i<Math.abs(zoom);i++){await p.mouse.wheel(0,Math.sign(zoom)*-120);await p.waitForTimeout(150);}}
await p.waitForTimeout(6000);
await p.screenshot({path:out});await b.close();
