// the page as a visitor has it, with its own clock: where the tractor is in every picture
import {createRequire} from "node:module";const {chromium}=createRequire("/opt/node-tools/")("playwright");
const at=process.argv[2]||"uncoupling:52",b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]}),p=await b.newPage({viewport:{width:320,height:240}});
await p.addInitScript(()=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"low",coach:false,marksSeen:true,time:10})));
await p.route("**/src/viewer.mjs",async route=>{const r=await route.fetch();let t=await r.text();t=t.replace("  function dispose(){","  globalThis.film={stage,getState};\n  function dispose(){");await route.fulfill({response:r,body:t});});
await p.goto((process.env.REEL_URL||"http://127.0.0.1:8155/")+"?depart&panel=0&run&at="+at);await p.locator("#enterButton").click();
await p.waitForFunction(()=>document.querySelector("#loadStatus")?.dataset.phase==="ready",null,{timeout:90000});
await p.evaluate(()=>document.querySelector('[data-view="outFront"]').click());
await p.waitForFunction(()=>{if(!film.stage.active)return false;let o=null;film.stage.scene?.traverse?.(x=>{if(x.name==="ground:tug")o=x;});globalThis.tug=o;return !!o;},null,{timeout:60000});await p.waitForTimeout(1500);
console.log(at,await p.evaluate(async()=>{const out=[];let q=null,t0=performance.now();for(let k=0;k<70;k++){const t=await new Promise(requestAnimationFrame);const e=tug.children[0].matrix.elements,x=[e[12],e[14]];if(q)out.push(Math.round(t-t0)+"ms "+(Math.hypot(x[0]-q[0],x[1]-q[1])/(t-t0)*1000).toFixed(2));q=x;t0=t;}const s=film.getState();return s.departure.stage+" "+s.departure.seconds+" (metres a second in each picture)\n"+out.join(" | ");}));
await b.close();
