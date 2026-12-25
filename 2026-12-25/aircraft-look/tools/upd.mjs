import fs from "node:fs";process.env.SMOKE_URL="http://127.0.0.1:8123/";process.env.SMOKE_CHANNEL="";
const {browser,enter,sheet}=await import("REPO/tests/browser-kit.mjs");const D="REPO/public/assets/aircraft/";
let updated=false,lists=0,asked=0;const page=await enter({viewport:{width:900,height:600},reducedMotion:"reduce"},{tier:"low",routes:async p=>{
 await p.route("**/assets/aircraft/equipment.glb*",r=>++asked&&updated?r.continue():r.fulfill({body:Buffer.alloc(108812,7),contentType:"model/gltf-binary"}));
 await p.route("**/assets/aircraft/aircraft.json*",r=>{lists++;if(updated||!asked)return r.continue();const m=JSON.parse(fs.readFileSync(D+"aircraft.json"));m.sha256="0".repeat(64);r.fulfill({body:JSON.stringify(m),contentType:"application/json"});});
 await p.route("**/src/views-outside.mjs*",async r=>{const res=await r.fetch();r.fulfill({response:res,body:(await res.text()).replace(/outEngine:outside\([^\n]*\),/,'outEngine:outside("en","x",[33.4,-2.6,2.6],[33.4,.3,0],40,[.5,40],{radius:.1}),')});});}});
const say=async w=>console.log(w,JSON.stringify(await page.evaluate(()=>[document.querySelector("#netText").textContent,document.querySelector("#netButton").hidden?"":document.querySelector("#netButton").textContent,document.querySelector("#placeButton").textContent,[...document.querySelectorAll("#partsList div")].map(r=>r.textContent).filter(t=>/蓋子/.test(t)).join()])),"lists",lists,"equipment",asked);
await page.waitForFunction(()=>document.querySelector("#loadStatus").getAttribute("data-phase")==="ready",null,{timeout:90000});await sheet(page,"views");await page.locator('[data-place="outside"]').evaluate(e=>e.click());await page.locator('[data-view="outEngine"]').evaluate(e=>e.click());
await page.waitForFunction(()=>/蓋子裡的設備有新版本/.test(document.querySelector("#netText").textContent),null,{timeout:90000}).catch(()=>console.log("NOT OFFERED"));await say("after update:");
updated=true;await page.locator("#netButton").evaluate(e=>e.click());await page.waitForTimeout(2000);
await page.waitForFunction(()=>document.querySelector("#placeButton").textContent==="回座艙",null,{timeout:90000});
for(let i=0;i<30&&asked<3;i++)await page.waitForTimeout(1000);await page.waitForTimeout(5000);
await sheet(page,"settings").catch(e=>console.log("sheet",e.message.slice(0,80)));await page.evaluate(()=>document.querySelectorAll("details").forEach(d=>d.open=true));await page.waitForTimeout(1500);await say("after apply:");await browser.close();
