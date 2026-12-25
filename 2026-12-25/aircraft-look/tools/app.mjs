// app.mjs OUT PORT MODEL|- hour name [open,ids]: a picture of the real page from a place of our own
import fs from "node:fs";
const [,,out,port,model,hour,name,open]=process.argv;process.env.SMOKE_URL="http://127.0.0.1:"+port+"/";process.env.SMOKE_CHANNEL="";fs.mkdirSync(out,{recursive:true});
const {browser,enter,sheet,system,controlIn}=await import("REPO/tests/browser-kit.mjs");
const P=JSON.parse(fs.readFileSync("SCRATCH/places.json"))[name];
const page=await enter({viewport:{width:1000,height:640},deviceScaleFactor:2,reducedMotion:"reduce"},{tier:"high",routes:async p=>{
  p.on("pageerror",e=>console.log("ERR",e.message));p.on("console",m=>/warn|error/.test(m.type())&&console.log(m.type(),m.text().slice(0,200)));
  if(model!=="-")for(const f of ["aircraft.glb","aircraft.json","equipment.glb"])await p.route("**/assets/aircraft/"+f+"*",r=>r.fulfill({body:fs.readFileSync(model+"/"+f),contentType:f.endsWith("json")?"application/json":"model/gltf-binary"}));
  await p.route("**/src/views-outside.mjs*",async r=>{const res=await r.fetch();let t=await res.text();
    t=t.replace(/outEngine:outside\([^\n]*\),/,'outEngine:outside("en","引擎近看",...globalThis.PLACE,[.5,40],{radius:.1}),');r.fulfill({response:res,body:t});});
  if(open)await p.route("**/src/access-logic.mjs*",async r=>{const res=await r.fetch();r.fulfill({response:res,body:(await res.text()).replace(/const allClosed = \(\) => .*/,"const allClosed = () => Object.fromEntries(ACCESS_IDS.map(id => [id, "+JSON.stringify(open.split(","))+".includes(id) ? 1 : 0]));")});});
  if(process.env.DOORS)await p.route("**/src/sim.mjs*",async r=>{const res=await r.fetch();const t=await res.text(),one="{...allDoorsClosed(),"+process.env.DOORS+":1}",u=t.replace("doors: allDoorsClosed(), doorTargets: allDoorsClosed()","doors: "+one+", doorTargets: "+one);if(u===t)console.log("doors not patched");r.fulfill({response:res,body:u});});
  await p.addInitScript(v=>{globalThis.PLACE=v;},[P.eye,P.target,P.fov]);
}});
await page.waitForFunction(()=>document.querySelector("#loadStatus").getAttribute("data-phase")==="ready",null,{timeout:120000}).catch(()=>console.log("not ready"));
await sheet(page,"scene");await page.locator('[data-time="'+hour+'"]').evaluate(e=>e.click());
if(+hour>18){
  const press=async(tab,id,position)=>{await system(page,tab);const at=page.locator(controlIn(id,position)).first();await at.waitFor({state:'attached',timeout:60000});await at.evaluate(e=>e.click());};
  for(const id of ["BatteryBtn1","BatteryBtn2","ExtPwrBtn"])await press("elec",id);
  for(const [id,position] of [["NavLogoLtSwtch",1],["WingLtSwtch"],["StrobeLtSwtch",process.env.BEACON?0:2],...(process.env.BEACON?[["BeaconLtSwtch"]]:[]),["NoseLtSwtch",2],["TurnoffLtSwtch"],["LandingLtSwtch",2],["LandingLtRSwtch",2]])await press("exterior",id,position).catch(e=>console.log("no",id,e.message.slice(0,200)));
}
await sheet(page,"views");await page.locator('[data-place="outside"]').evaluate(e=>e.click());await page.locator('[data-view="outEngine"]').evaluate(e=>e.click());
await page.waitForFunction(()=>document.querySelector("#placeButton").textContent==="回座艙",null,{timeout:120000});
await page.waitForTimeout(4000);await page.waitForFunction(()=>document.querySelector('#netStatus').hidden,null,{timeout:180000}).catch(()=>{});await page.waitForTimeout(+process.env.WAIT||6000);
await page.addStyleTag({content:".deck>:not(canvas){visibility:hidden}"});
await page.screenshot({path:out+"/"+name+"-"+hour+".png"});console.log(name,hour,await page.evaluate(()=>[...document.querySelectorAll("#partsList div")].map(r=>r.textContent).join(" ")).catch(()=>""));await browser.close();
