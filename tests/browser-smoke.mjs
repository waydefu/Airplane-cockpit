// SPDX-License-Identifier: GPL-2.0-only
// Browser regression: load phase, real 3D picking, touch layout and the interface shell.
// SMOKE_PARTS=fallback,desktop,scenery,mobile,landscape,network runs a subset; default is all of them, one after another.
// network:slow and so on run one case of tests/browser-network.mjs.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import {networkParts} from "./browser-network.mjs";
const browser=await chromium.launch({
  channel:process.env.SMOKE_CHANNEL??"chrome",headless:true,
  args:["--use-gl=angle","--use-angle=swiftshader","--enable-webgl"]
});
const errors=[];
const url=process.env.SMOKE_URL || "http://127.0.0.1:8000/";
const wantedParts=process.env.SMOKE_PARTS?.split(",");
const phase=page=>page.locator("#loadStatus").getAttribute("data-phase");
const text=(page,id)=>page.locator("#"+id).textContent();
const press=(page,selector)=>page.locator(selector).click();
const MODEL="**/public/assets/a320/cockpit*.glb";
async function open(options){
  const page=await browser.newPage({deviceScaleFactor:1,...options});
  const label=options.viewport.width+"x"+options.viewport.height;
  page.on("pageerror",error=>errors.push(label+": "+error.message));
  // Rejected shaders and optional parts that failed show up only here; the page itself carries on without them.
  page.on("console",m=>{if(/THREE\.WebGLProgram|\[materials\]|\[viewer\] surfaces/.test(m.text()))errors.push(label+": "+m.text().slice(0,300));});
  page.on("response",r=>{if(r.status()>=400&&!r.url().endsWith("favicon.ico"))errors.push(label+": "+r.status()+" "+r.url());});
  return page;
}
async function expectReady(page){
  await page.waitForFunction(()=>["ready","error"].includes(document.querySelector("#loadStatus")?.dataset.phase),null,{timeout:120000});
  const p=await phase(page),message=await text(page,"loadMessage");
  console.log("GLB viewer:",p,message);
  assert.equal(p,"ready",message);
  assert.ok((await page.locator("#world").evaluate(el=>el.width))>0,"3D canvas buffer missing");
}
// Share of nearly black pixels in the lower half of the picture, where the instrument panels are.
async function blackShare(page){
  const shot=(await page.screenshot()).toString("base64");
  return await page.evaluate(async data=>{
    const image=new Image();image.src="data:image/png;base64,"+data;await image.decode();
    const c=document.createElement("canvas");c.width=image.width;c.height=image.height;const g=c.getContext("2d");g.drawImage(image,0,0);
    const d=g.getImageData(0,c.height/2,c.width,c.height/2).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]+d[i+1]+d[i+2]<30)n++;
    return n/(d.length/4);
  },shot);
}
async function sheet(page,name){
  const button=page.locator(`[data-sheet="${name}"]`);
  if(await button.getAttribute("aria-expanded")!=="true")await button.click();
}
async function system(page,tab){await sheet(page,"systems");await press(page,`[data-tab="${tab}"]`);}
async function view(page,id){
  await sheet(page,"views");await press(page,`[data-view="${id}"]`);
  assert.equal(await page.locator("#sidePanel").isVisible(),false,"choosing a view must reveal the cockpit");
}
// Projects a control with the same camera the page uses, including the shift for the space the dock covers.
async function modelPoint(page,view,id){
  return await page.evaluate(async ({view,id})=>{
    const THREE=await import("three");
    const {views}=await import(new URL("./src/views.mjs",document.baseURI).href);
    const manifest=await (await fetch("./public/assets/a320/cockpit-manifest.json")).json();
    const entry=manifest.parts.find(p=>p.name===id);
    if(!entry)throw Error("missing control "+id);
    const v=views[view],rect=document.querySelector("#world").getBoundingClientRect();
    const dock=document.querySelector(".dock").getBoundingClientRect(),side=dock.height>dock.width;
    const camera=new THREE.PerspectiveCamera(v.f,rect.width/rect.height,.015,150);
    camera.position.set(...v.p);camera.lookAt(...v.t);camera.updateMatrixWorld(true);
    const center=new THREE.Vector3(...entry.min.map((x,i)=>(x+entry.max[i])/2)).project(camera);
    const x=rect.left+(center.x+1)*rect.width/2-(side?dock.width/2:0),y=rect.top+(1-center.y)*rect.height/2-(side?0:dock.height/2);
    return {x,y,hit:document.elementFromPoint(x,y)?.id};
  },{view,id});
}
async function cockpitClick(page,view,id,touch=false){
  const p=await modelPoint(page,view,id);
  assert.equal(p.hit,"world",id+" projected point is obscured at "+JSON.stringify(p));
  if(touch)await page.touchscreen.tap(p.x,p.y);
  else await page.mouse.click(p.x,p.y);
  console.log("3D pick",id,p,await text(page,"targetInfo"));
}
// Opaque layers above the canvas once made Chromium leave the wrong part of it undrawn. A red page makes that visible.
async function expectNoHoles(page){
  await page.evaluate(()=>{document.body.style.background="#f00";});
  for(const name of ["systems","settings"]){
    await sheet(page,name);await page.waitForTimeout(400);
    const shot=(await page.screenshot()).toString("base64");
    const red=await page.evaluate(async data=>{
      const image=new Image();image.src="data:image/png;base64,"+data;await image.decode();
      const c=document.createElement("canvas");c.width=image.width;c.height=image.height;
      const g=c.getContext("2d");g.drawImage(image,0,0);
      const d=g.getImageData(0,0,c.width,c.height).data;let n=0;
      for(let i=0;i<d.length;i+=4)if(d[i]>240&&d[i+1]<12&&d[i+2]<12)n++;
      return n;
    },shot);
    assert.ok(red<200,name+": the page shows through the 3D view ("+red+" px)");
  }
  await page.evaluate(()=>{document.body.style.background="";});
  await press(page,"#sheetClose");
}
async function expectReachable(page){
  const bad=await page.evaluate(()=>{
    const out=[];
    if(document.documentElement.scrollWidth>innerWidth)out.push("page scrolls sideways");
    for(const e of document.querySelectorAll("#simulator button")){
      if(!e.offsetParent)continue;
      const r=e.getBoundingClientRect();
      if(r.width<40||r.height<40)out.push((e.id||e.textContent.trim())+" is only "+Math.round(r.width)+"x"+Math.round(r.height));
      if(r.left<0||r.right>innerWidth+.5)out.push((e.id||e.textContent.trim())+" is off screen");
    }
    return out;
  });
  assert.deepEqual(bad,[],"touch targets");
}
const parts={
  // CDN failure must not prevent manual dismissal or fallback controls.
  async fallback(){
    const page=await browser.newPage({viewport:{width:1280,height:800}});
    await page.route("https://cdn.jsdelivr.net/**",route=>route.abort());
    await page.goto(url,{waitUntil:"domcontentloaded"});
    await press(page,"#enterButton");
    // Every file is tried again for about half a minute; meanwhile the page says so.
    await page.waitForFunction(()=>/會自動再試/.test(document.querySelector("#loadLeft").textContent),null,{timeout:10000});
    await page.waitForFunction(()=>document.querySelector("#loadStatus")?.dataset.phase==="error",null,{timeout:60000});
    assert.equal(await page.locator("#manualModal").isVisible(),false);
    assert.equal(await page.locator("#retryButton").isVisible(),true);
    await system(page,"elec");await press(page,'[data-control="ExtPwrBtn"]');
    assert.equal(await text(page,"powerReadout"),"AC POWER");
    await page.close();
  },
  async desktop(){
    const page=await open({viewport:{width:1280,height:800}});
    // Hold the model back to reproduce the interaction/loading race.
    let release;const gate=new Promise(resolve=>{release=resolve;});
    await page.route(MODEL,async route=>{await gate;await route.continue();});
    await page.goto(url,{waitUntil:"domcontentloaded",timeout:30000});
    assert.equal(await page.locator("html").getAttribute("lang"),"zh-Hant-TW");
    assert.equal(await page.locator("#manualModal").isVisible(),true);
    assert.equal(await phase(page),"idle");
    await press(page,"#enterButton");
    assert.equal(await page.locator("#manualModal").isVisible(),false);
    await page.waitForFunction(()=>document.querySelector("#loadStatus").dataset.phase==="loading");
    // Feedback must never replace the durable loading status.
    await page.evaluate(()=>document.querySelector('[data-control="BatteryBtn1"]').click());
    assert.equal(await phase(page),"loading","interaction must not overwrite in-flight model status");
    release();
    await expectReady(page);
    assert.equal(await text(page,"bat1Readout"),"自動");
    await system(page,"elec");await press(page,'[data-control="ExtPwrBtn"]');
    assert.equal(await text(page,"powerReadout"),"AC POWER");
    await press(page,'[data-tab="fcu"]');
    await press(page,'[data-adjust="heading"][data-delta="1"]');
    assert.equal(await text(page,"headingReadout"),"001");
    assert.equal(await phase(page),"ready","post-load control feedback reset load state");
    // Holding a stepper repeats; the final click event must not add one more step.
    const box=await page.locator('[data-adjust="speed"][data-delta="1"]').boundingBox();
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.mouse.down();await page.waitForTimeout(1200);
    // Software rendering can be too slow to repeat often enough in that time.
    await page.waitForFunction(()=>Number(document.querySelector("#speedReadout").textContent)>=253,null,{timeout:15000}).catch(()=>{});
    const held=await text(page,"speedReadout");await page.mouse.up();
    assert.ok(Number(held)>=253,"press and hold should repeat, got "+held);
    assert.ok(Number(await text(page,"speedReadout"))-Number(held)<=2);
    // Guide and dialogs.
    await sheet(page,"settings");await press(page,"#manualButton");
    assert.equal(await page.locator("#manualModal").isVisible(),true);
    await press(page,"#enterButton");assert.equal(await phase(page),"ready");
    await sheet(page,"systems");await press(page,"#resetButton");await press(page,"#sheetClose");
    assert.equal(await text(page,"coachText"),"接通 1 號電池");
    // Real mesh/raycast path, not just duplicate HTML buttons.
    await view(page,"power");
    await cockpitClick(page,"power","BatteryBtn1");assert.equal(await text(page,"bat1Readout"),"自動");
    await cockpitClick(page,"power","BatteryBtn2");assert.equal(await text(page,"bat2Readout"),"自動");
    await cockpitClick(page,"power","ExtPwrBtn");assert.equal(await text(page,"powerReadout"),"AC POWER");
    // Clicking straight after a view change must use the new camera, not the last drawn one.
    await view(page,"fcu");await cockpitClick(page,"fcu","hdg_sel");
    assert.equal(await text(page,"headingReadout"),"001");
    // Same race without any wait: change the view and click before another frame is drawn.
    await view(page,"power");const knob=await modelPoint(page,"fcu","hdg_sel");
    await page.evaluate(({x,y})=>{
      document.querySelector('[data-view="fcu"]').click();
      const c=document.querySelector("#world"),o={pointerId:1,pointerType:"mouse",button:0,clientX:x,clientY:y,bubbles:true};
      c.dispatchEvent(new PointerEvent("pointerdown",o));c.dispatchEvent(new PointerEvent("pointerup",o));
    },knob);
    assert.equal(await text(page,"headingReadout"),"002","click cast from the previous view");
    // Dragging turns the head at a fixed eye. It points where to look, so the knob moves the other way; with the
    // setting the picture follows the pointer. The knob must be found in exactly that place.
    for(const [way,before,after] of [[-1,"002","003"],[1,"003","004"]]){
      if(way>0){await sheet(page,"settings");await page.locator("#lookGrabToggle").check();}
      await view(page,"fcu");await page.waitForTimeout(500);
      const start=await modelPoint(page,"fcu","hdg_sel"),dx=130,dy=-90;
      await page.mouse.move(start.x,start.y);await page.mouse.down();await page.mouse.move(start.x+dx,start.y+dy,{steps:4});
      await page.waitForTimeout(200);await page.mouse.up();
      assert.equal(await text(page,"headingReadout"),before,"a drag must not operate a control");
      await page.mouse.click(start.x+way*dx,start.y+way*dy);
      assert.equal(await text(page,"headingReadout"),after,way>0?"the picture must follow the pointer":"dragging right must look right");
    }
    // Radio demo: labelled as a demonstration, only shows weather broadcasts that match the scene, and can be stopped.
    await sheet(page,"radio");
    assert.equal(await page.locator("#atcList button",{hasText:"ATIS"}).count(),1);
    const radio=page.locator("#atcList button",{hasText:"無線電測試"});
    await radio.click();await page.locator("#subtitle").waitFor({state:"visible",timeout:15000});
    assert.match(await text(page,"subtitleWho"),/示範/);
    await radio.click();assert.equal(await page.locator("#subtitle").isVisible(),false);
    await view(page,"captain");await page.waitForTimeout(600);
    await page.screenshot({path:"a320-browser-smoke.png"});
    assert.ok(["full","plain"].includes(await page.locator("#world").getAttribute("data-surfaces")),"baked surfaces are in use");
    const black=await blackShare(page);console.log("black share",black.toFixed(2));assert.ok(black<.5,"the flight deck is dark by day: "+black);
    await expectNoHoles(page);
    await page.close();
  },
  // When the scenery cannot start the flight deck must still be lit.
  async scenery(){
    const page=await open({viewport:{width:900,height:560}});
    await page.route("**/src/environment.mjs",route=>route.fulfill({contentType:"text/javascript",body:'export function createEnvironment(){throw new Error("test");}'}));
    await page.goto(url,{waitUntil:"domcontentloaded",timeout:30000});
    await press(page,"#enterButton");await expectReady(page);await page.waitForTimeout(600);
    const black=await blackShare(page);console.log("black share without scenery",black.toFixed(2));assert.ok(black<.5,"the flight deck is dark: "+black);
    await page.close();
  },
  // A genuine mobile viewport with touch, not simply resizing the desktop page.
  async mobile(){
    const page=await open({viewport:{width:393,height:780},isMobile:true,hasTouch:true});
    await page.goto(url,{waitUntil:"domcontentloaded",timeout:30000});
    assert.equal(await page.locator("#manualModal").isVisible(),true);
    assert.equal(await page.locator("#sidePanel").isVisible(),false,"controls cover the model at startup");
    const enter=await page.locator("#enterButton").boundingBox();
    assert.ok(enter.y+enter.height<=780,"the enter button must be visible without scrolling");
    await page.locator("#enterButton").tap();
    await expectReady(page);
    assert.equal(await page.evaluate(()=>document.elementFromPoint(innerWidth/2,innerHeight/2)?.id),"world","canvas centre blocked");
    for(const name of ["views","systems","scene","radio","settings"]){
      await page.locator(`[data-sheet="${name}"]`).tap();
      const panel=await page.locator("#sidePanel").boundingBox();
      assert.ok(panel.y>780*.42,name+" sheet hides more than the lower half of the cockpit");
      await expectReachable(page);
    }
    await page.locator('[data-sheet="systems"]').tap();
    await page.locator('[data-control="ExtPwrBtn"]').tap();
    await page.locator('[data-tab="fcu"]').tap();
    await page.locator('[data-adjust="heading"][data-delta="1"]').tap();
    assert.equal(await text(page,"headingReadout"),"001");
    await expectNoHoles(page);
    await view(page,"power");await cockpitClick(page,"power","BatteryBtn2",true);
    assert.equal(await text(page,"bat2Readout"),"自動","mobile 3D BAT2 tap");
    await view(page,"fcu");await cockpitClick(page,"fcu","hdg_sel",true);
    assert.equal(await text(page,"headingReadout"),"002","mobile 3D FCU tap");
    await view(page,"captain");await page.waitForTimeout(600);
    await page.screenshot({path:"a320-mobile-portrait.png"});
    await page.close();
  },
  async landscape(){
    const page=await open({viewport:{width:830,height:360},isMobile:true,hasTouch:true});
    await page.goto(url,{waitUntil:"domcontentloaded",timeout:30000});
    const enter=await page.locator("#enterButton").boundingBox();
    assert.ok(enter.y+enter.height<=360,"the enter button must be visible without scrolling");
    await page.locator("#enterButton").tap();
    await expectReady(page);
    for(const name of ["views","systems","settings"]){await page.locator(`[data-sheet="${name}"]`).tap();await expectReachable(page);}
    const panel=await page.locator("#sidePanel").boundingBox();
    assert.ok(panel.x>=830*.45,"side panel must leave the left half to the cockpit");
    await expectNoHoles(page);
    await page.screenshot({path:"a320-mobile-landscape.png"});
    await page.close();
  },
  ...networkParts(browser)
};
try{
  for(const [name,run] of Object.entries(parts)){
    if(wantedParts&&!wantedParts.includes(name)&&!wantedParts.includes(name.split(":")[0]))continue;
    const begun=Date.now();await run();console.log("part",name,"passed in",((Date.now()-begun)/1000).toFixed(1)+" s");
  }
  assert.deepEqual(errors,[],"browser page errors");
  console.log("PASS:",wantedParts?.join(", ")||"all parts");
}finally{
  await browser.close();
}
