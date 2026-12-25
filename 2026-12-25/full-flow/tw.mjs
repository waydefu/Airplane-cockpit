import {createRequire} from "node:module";const {chromium}=createRequire(import.meta.url)("playwright");
const S=process.argv[2];const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-webgl","--autoplay-policy=no-user-gesture-required"]});
await Promise.all([["ph",393,851],["ls",915,412]].map(async([n,w,h])=>{const p=await b.newPage({viewport:{width:w,height:h},hasTouch:true,isMobile:true,deviceScaleFactor:1});
p.on("pageerror",e=>console.log("ERR",e.message));p.on("response",r=>{if(/audio\/tower/.test(r.url()))console.log(n,r.status(),r.url().split("/").pop());});
await p.addInitScript(()=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"low",coach:false,marksSeen:true,time:10,toolsRest:false})));
await p.goto("http://127.0.0.1:8123/?depart&alone&at=stand",{waitUntil:"domcontentloaded"});await p.locator("#enterButton").click();
await p.waitForFunction(()=>document.querySelector("#loadStatus").dataset.phase==="ready",null,{timeout:60000});
await p.evaluate(()=>{const e=document.querySelector("#departPanel");e.querySelector("button").click();e.style.display="none";});
await p.locator("#departBar button",{hasText:"開始後推"}).click({timeout:20000}).catch(async()=>console.log(n,"bar:",await p.locator("#departBar").innerText().catch(()=>"none")));
let last="";const end=Date.now()+45000;while(Date.now()<end){const t=await p.evaluate(()=>[document.querySelector("#subtitle").hidden?"":document.querySelector("#subtitleTag").textContent+" "+document.querySelector("#subtitleWho").textContent+" "+document.querySelector("#subtitleEn").textContent,document.querySelector("#departBar")?.innerText.replace(/\n/g," ").slice(0,40)]);
if(t[0]&&t[0]!==last){last=t[0];console.log(n,t.join(" || "));await p.screenshot({path:S+"/tw-"+n+".png"});}await p.waitForTimeout(300);}
}));await b.close();
