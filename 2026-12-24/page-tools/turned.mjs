// Windows of the flight deck from outside, for an aircraft on its stand and turned away. PLACE HOUR VIEWS OUT
import {chromium} from "playwright";
const [,,place,hour,views,out]=process.argv,b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]});
const p=await b.newPage({viewport:{width:900,height:560}});p.on("console",m=>{if(m.type()==="error"||/THREE|shader/i.test(m.text()))console.log("console:",m.text().slice(0,900));});p.on("pageerror",e=>console.log("page error",e.message));
await p.addInitScript(h=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"high",coach:false,marksSeen:true,time:+h,toolsRest:false,ambientMotion:false})),hour);
await p.goto("http://127.0.0.1:8132/?"+(place==="none"?"":"depart&alone&at="+place),{waitUntil:"domcontentloaded"});await p.locator("#enterButton").click();
await p.waitForFunction(()=>!document.querySelector("#enterButton")?.offsetParent,null,{timeout:60000});await p.waitForTimeout(6000);
for(const v of views.split(",")){
  await p.evaluate(v=>document.querySelector(`[data-view="${v}"]`).click(),v);
  await p.waitForFunction(()=>document.querySelector("#placeText").textContent==="回座艙",null,{timeout:60000}).catch(()=>console.log("no outside"));await p.waitForTimeout(5000);
  await p.addStyleTag({content:"body>*:not(:has(canvas)):not(canvas),#departPanel,#departBar,.deck,.toast{visibility:hidden!important} canvas{visibility:visible!important}"});
  await p.screenshot({path:`${out}-${v}.png`});
}
await b.close();
