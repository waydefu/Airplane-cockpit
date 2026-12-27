// SPDX-License-Identifier: GPL-2.0-only
// Browser regression: load phase, real 3D picking, touch layout and the interface shell.
// SMOKE_PARTS=fallback,desktop,twilight,scenery,mobile,landscape,network runs a subset; default is all of them, one after another.
// network:slow and so on run one case of tests/browser-network.mjs.
import assert from "node:assert/strict";
import {browser,errors,url,phase,text,stateOf,press,open,expectReady,sheet,part,system,view,modelPoint,keepTools,risen} from "./browser-kit.mjs";
import {networkParts} from "./browser-network.mjs";
const wantedParts=process.env.SMOKE_PARTS?.split(",");
const MODEL="**/public/assets/a320/cockpit*.glb";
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
async function cockpitClick(page,view,id,touch=false){
  const p=await modelPoint(page,view,id);
  assert.equal(p.hit,"world",id+" projected point is obscured at "+JSON.stringify(p));
  if(touch)await page.touchscreen.tap(p.x,p.y);
  else await page.mouse.click(p.x,p.y);
  console.log("3D pick",id,p,await text(page,"targetInfo"));
}
/** A knob is only selected by the click; the bar turns it. */
async function turnInCockpit(page,view,id,by,touch=false){
  await cockpitClick(page,view,id,touch);await page.locator(".grip-bar").waitFor({state:"visible",timeout:5000});
  await press(page,`.grip-keys button:text-is("${by}")`);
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
/** The longest texts of the status, with the frame rate shown: every button above the cockpit stays whole and apart from the others. */
async function expectRoomAbove(page,sizes){
  const before=page.viewportSize();
  await page.evaluate(()=>{for(const [id,text] of Object.entries({power:"AC POWER",apu:"STOPPING 100%",irs:"校準 5:31",engines:"2/2 慢車"}))document.querySelector("#"+id+"Readout").textContent=text;
    const fps=document.querySelector("#fpsReadout");fps.hidden=false;fps.textContent="60 FPS";});
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height});await page.waitForTimeout(300);
    if(!await page.locator(".status").isVisible())await sheet(page,"systems"); // where a phone shows the readouts
    const boxes=await page.evaluate(()=>[".status","#fpsReadout","#fullscreenButton","#hideButton"].filter(s=>document.querySelector(s).offsetHeight).map(s=>{const {left,right,top,bottom}=document.querySelector(s).getBoundingClientRect();return {s,left,right,top,bottom};}));
    const dock=await page.locator(".dock").boundingBox(),edge=dock.x>0?dock.x:width,label=" at "+width+"x"+height;
    assert.deepEqual(boxes.slice(0,2).map(b=>b.s),[".status","#fpsReadout"],"the readouts are shown"+label);
    // On a phone on its side 看機外 stands alone at the left, everywhere else in the dock.
    const place=await page.locator("#placeButton").boundingBox(),isAlone=width>height&&height<=520,home=isAlone?{x:0,y:0,width:width/3,height}:dock;
    assert.ok(place.x>=home.x&&place.y>=home.y&&place.x+place.width<=home.x+home.width&&place.y+place.height<=home.y+home.height,"看機外 is cut off"+label);
    if(isAlone)boxes.push({s:"#placeButton",left:place.x,right:place.x+place.width,top:place.y,bottom:place.y+place.height});
    for(const b of boxes)assert.ok(b.left>=0&&b.right<=edge,b.s+" is cut off"+label+": "+Math.round(b.left)+" to "+Math.round(b.right));
    for(const a of boxes)for(const b of boxes)assert.ok(a.s>=b.s||a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top,a.s+" covers "+b.s+label);
    assert.ok(await page.evaluate(()=>[...document.querySelectorAll(".lamp")].every(l=>l.scrollWidth<=l.clientWidth+1)),"a readout runs out of its lamp"+label);
  }
  await page.setViewportSize(before);await page.evaluate(()=>{document.querySelector("#fpsReadout").hidden=true;});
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
  // Opened before sunrise, with neither sun nor moon: the graphics driver once refused to draw the flight deck then, see `errors`.
  async twilight(){
    const page=await open({viewport:{width:640,height:400}});
    await page.addInitScript(()=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"low",coach:false,toolsRest:false,time:5.25,weather:"clear"})));
    await page.goto(url,{waitUntil:"domcontentloaded",timeout:30000});await press(page,"#enterButton");
    await expectReady(page);await page.waitForTimeout(1500);
    assert.deepEqual([...new Set(errors)],[],"the flight deck in the twilight");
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
    assert.equal(await stateOf(page,"BatteryBtn1"),"自動");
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
    // The names of the times and of the weathers stand apart from each other.
    await sheet(page,"scene");
    const apart=await page.evaluate(()=>[...document.querySelectorAll("[data-page=scene] .choices button")].map(button=>{const words=document.createRange();words.selectNodeContents(button);return [button.textContent,words.getBoundingClientRect()];})
      .flatMap(([name,a],i,all)=>i&&all[i-1][1].top===a.top?[[all[i-1][0]+" "+name,a.left-all[i-1][1].right]]:[]));
    assert.ok(apart.length>=8);for(const [names,gap] of apart)assert.ok(gap>=12,names+": "+gap);
    // Guide and dialogs.
    await part(page,"settings","about");await press(page,"#manualButton");
    assert.equal(await page.locator("#manualModal").isVisible(),true);
    await press(page,"#enterButton");assert.equal(await phase(page),"ready");
    await system(page,"guide");await press(page,"#resetButton");await press(page,"#sheetClose");
    assert.equal(await text(page,"coachText"),"接通 1 號電池");
    // Real mesh/raycast path, not just duplicate HTML buttons.
    await view(page,"power");
    await cockpitClick(page,"power","BatteryBtn1");assert.equal(await stateOf(page,"BatteryBtn1"),"自動");
    await cockpitClick(page,"power","BatteryBtn2");assert.equal(await stateOf(page,"BatteryBtn2"),"自動");
    await cockpitClick(page,"power","ExtPwrBtn");assert.equal(await text(page,"powerReadout"),"AC POWER");
    await view(page,"fcu");await turnInCockpit(page,"fcu","hdg_sel","＋1");
    assert.equal(await text(page,"headingReadout"),"001");
    // Changing the view and clicking before another frame is drawn, where a control lies in the new or in the old
    // picture, operates and selects nothing: it only stops the picture.
    await view(page,"power");const knob=await modelPoint(page,"fcu","hdg_sel");
    await page.evaluate(({x,y})=>{
      document.querySelector('[data-view="fcu"]').click();
      const c=document.querySelector("#world"),o={pointerId:1,pointerType:"mouse",button:0,clientX:x,clientY:y,bubbles:true};
      c.dispatchEvent(new PointerEvent("pointerdown",o));c.dispatchEvent(new PointerEvent("pointerup",o));
    },knob);
    await page.waitForTimeout(500);
    assert.equal(await page.locator(".grip-bar").isVisible(),false,"a click into a moving picture must not select anything");
    assert.equal(await text(page,"headingReadout"),"001");assert.equal(await stateOf(page,"BatteryBtn2"),"自動");assert.equal(await text(page,"powerReadout"),"AC POWER");
    // Dragging turns the head at a fixed eye. It points where to look, so the knob moves the other way; with the
    // setting the picture follows the pointer. The knob must be found in exactly that place.
    for(const [way,before,after] of [[-1,"001","002"],[1,"002","003"]]){
      if(way>0){await part(page,"settings","touch");await page.locator("#lookGrabToggle").check();}
      await view(page,"fcu");
      const start=await modelPoint(page,"fcu","hdg_sel"),dx=130,dy=-90;
      await page.mouse.move(start.x,start.y);await page.mouse.down();
      await page.mouse.move(start.x+8,start.y); // the head begins to turn here
      await page.mouse.move(start.x+8+dx,start.y+dy,{steps:4});
      await page.waitForTimeout(200);await page.mouse.up();
      assert.equal(await text(page,"headingReadout"),before,"a drag must not operate a control");assert.equal(await page.locator(".grip-bar").isVisible(),false,"a drag must not select one");
      await page.mouse.click(start.x+way*dx,start.y+way*dy);
      await page.locator(".grip-bar").waitFor({state:"visible",timeout:5000}).catch(()=>assert.fail(way>0?"the picture must follow the pointer":"dragging right must look right"));
      await press(page,'.grip-keys button:text-is("＋1")');
      assert.equal(await text(page,"headingReadout"),after,way>0?"the picture must follow the pointer":"dragging right must look right");
    }
    // Radio demo: labelled as a demonstration, only shows weather broadcasts that match the scene, and can be stopped.
    await part(page,"radio","atc");
    assert.equal(await page.locator("#atcList button",{hasText:"ATIS"}).count(),1);
    const radio=page.locator("#atcList button",{hasText:"無線電測試"});
    await radio.click();await page.locator("#subtitle").waitFor({state:"visible",timeout:15000});
    assert.match(await text(page,"subtitleWho"),/示範/);
    await radio.click();assert.equal(await page.locator("#subtitle").isVisible(),false);
    await view(page,"captain");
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
    await page.close();assert.match(errors.pop(),/environment/,"the page must report the missing scenery");
  },
  // A genuine mobile viewport with touch, not simply resizing the desktop page.
  async mobile(){
    const page=await open({viewport:{width:393,height:780},isMobile:true,hasTouch:true});await keepTools(page);
    await page.goto(url,{waitUntil:"domcontentloaded",timeout:30000});
    assert.equal(await page.locator("#manualModal").isVisible(),true);
    assert.equal(await page.locator("#sidePanel").isVisible(),false,"controls cover the model at startup");
    const enter=await page.locator("#enterButton").boundingBox();
    assert.ok(enter.y+enter.height<=780,"the enter button must be visible without scrolling");
    await page.locator("#enterButton").tap();
    await expectReady(page);
    assert.equal(await page.evaluate(()=>document.elementFromPoint(innerWidth/2,innerHeight/2)?.id),"world","canvas centre blocked");
    for(const name of ["views","systems","scene","radio","settings"]){
      await sheet(page,name);
      const panel=await page.locator("#sidePanel").boundingBox();
      assert.ok(panel.y>780*.42,name+" sheet hides more than the lower half of the cockpit");
      await expectReachable(page);
    }
    await sheet(page,"systems");
    await page.locator('[data-control="ExtPwrBtn"]').tap();
    await page.locator('[data-tab="fcu"]').tap();
    await page.locator('[data-adjust="heading"][data-delta="1"]').tap();
    assert.equal(await text(page,"headingReadout"),"001");
    await expectNoHoles(page);
    await view(page,"power");await cockpitClick(page,"power","BatteryBtn2",true);
    assert.equal(await stateOf(page,"BatteryBtn2"),"自動","mobile 3D BAT2 tap");
    await view(page,"fcu");await turnInCockpit(page,"fcu","hdg_sel","＋1",true);
    assert.equal(await text(page,"headingReadout"),"002","mobile 3D FCU tap");
    await view(page,"captain");
    await page.screenshot({path:"a320-mobile-portrait.png"});
    await expectRoomAbove(page,[[360,740],[393,851],[412,915]]);
    await page.close();
  },
  async landscape(){
    const page=await open({viewport:{width:830,height:360},isMobile:true,hasTouch:true});await keepTools(page);
    await page.goto(url,{waitUntil:"domcontentloaded",timeout:30000});
    const enter=await page.locator("#enterButton").boundingBox();
    assert.ok(enter.y+enter.height<=360,"the enter button must be visible without scrolling");
    await page.locator("#enterButton").tap();
    await expectReady(page);
    for(const name of ["views","systems","settings"]){await sheet(page,name);await expectReachable(page);}
    const panel=await page.locator("#sidePanel").boundingBox();
    assert.ok(panel.x>=830*.45,"side panel must leave the left half to the cockpit");
    await expectNoHoles(page);
    await page.screenshot({path:"a320-mobile-landscape.png"});
    await expectRoomAbove(page,[[640,360],[830,360],[915,412]]);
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
