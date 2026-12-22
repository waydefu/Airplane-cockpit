// SPDX-License-Identifier: GPL-2.0-only
// Hands in the 3D cockpit: looking around never operates anything, crowded buttons come closer first, the bar of the
// selected control stays out of the way, and nothing is drawn while nothing moves. What each control does is tested in
// browser-controls.mjs, the rules in gesture, grip, aim and pointer.test.mjs.
//   SMOKE_LAYOUT=landscape|phone|desktop (default: the first two)   SMOKE_PARTS=around,crowded,bar,still
import assert from "node:assert/strict";
import {CONTROLS,controlById} from "../src/controls.mjs";
import {initialState,operate} from "../src/sim.mjs";
import {browser,errors,LAYOUTS,wantedLayouts,enter,expectReady,sheet,text,stateOf,view,modelPoint,gripPoint,gripNote,drag,slide} from "./browser-kit.mjs";

const SETTLE_MS=700,CLOSER=/^已拉近/;
const bar=page=>page.locator(".grip"),back=page=>page.locator(".grip-back"),coachBox=page=>page.locator("#coach").boundingBox();
/** Everything the simulator shows in the panel, and the lamps at the top. */
const everything=page=>page.evaluate(()=>[...document.querySelectorAll("#systemPanels .plate,.status")].map(e=>e.textContent+[...e.querySelectorAll("[aria-pressed]")].map(b=>b.getAttribute("aria-pressed")).join("")).join("|"));
const goTo=async(page,id)=>{await view(page,id);await page.waitForTimeout(SETTLE_MS);};
const tapAt=(page,touch,p)=>touch?page.touchscreen.tap(p.x,p.y):page.mouse.click(p.x,p.y);
const supplied=async page=>{await page.evaluate(()=>document.querySelector('[data-control="ExtPwrBtn"]').click());const s=initialState();operate(s,"ExtPwrBtn");return s;};
const countDraws=page=>page.addInitScript(()=>{
  globalThis.drawCalls=0;const p=WebGL2RenderingContext.prototype;
  for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){const real=p[name];p[name]=function(...a){globalThis.drawCalls++;return real.apply(this,a);};}
});
const draws=page=>page.evaluate(()=>drawCalls);
async function expectStill(page,where){
  await page.waitForTimeout(2500);const before=await draws(page);await page.waitForTimeout(1500);assert.equal(await draws(page)-before,0,"draws while nothing moves, "+where);
}
/** Finer pictures still arrive for a while after the cockpit is ready, and each of them is shown. */
async function settled(page){
  for(let i=0,last=-1;i<40;i++){const now=await draws(page);if(now===last)return;last=now;await page.waitForTimeout(3000);}
  assert.fail("the picture never comes to rest");
}
/** Draw calls of one picture, asked for by a change of size that is none. */
async function onePicture(page){
  await page.waitForTimeout(1200);const before=await draws(page);
  await page.evaluate(()=>dispatchEvent(new Event("resize")));await page.waitForTimeout(1500);return await draws(page)-before;
}
const parts={
  /** From the middle of every control a finger swipes to the side and back, so that the picture ends where it was. */
  async around(page,touch){
    await page.emulateMedia({reducedMotion:"reduce"});
    const state=await supplied(page);let count=0;
    for(const id of ["overhead","fcu","pedestal","aftPedestal"]){
      await goTo(page,id);
      const points=[];
      for(const c of CONTROLS.filter(c=>c.views.includes(id))){const p=await modelPoint(page,id,c.id,c.motion.angle?.(state));if(p.hit==="world")points.push({...p,id:c.id});}
      const before=await everything(page);
      await page.evaluate(({points,type})=>{
        const canvas=document.querySelector("#world"),send=(name,x,y)=>canvas.dispatchEvent(new PointerEvent(name,{pointerId:7,pointerType:type,button:0,clientX:x,clientY:y,bubbles:true}));
        for(const {x,y} of points){send("pointerdown",x,y);for(const dx of [20,60,20])send("pointermove",x+dx,y);send("pointerup",x+20,y);}
      },{points,type:touch?"touch":"mouse"});
      // Rested on for a second first; a few are enough, the rule is the same for all.
      for(const p of points.filter((_,i)=>i%8===0))await drag(page,touch,[p,{x:p.x+20,y:p.y},{x:p.x+60,y:p.y},{x:p.x+20,y:p.y}],1000);
      assert.equal(await everything(page),before,"looking around in "+id+" has operated something");
      assert.equal(await bar(page).isVisible(),false,"looking around in "+id+" has selected something");
      count+=points.length;
    }
    // A finger taken by the system must not count as a second one: the next finger looks around, it does not zoom.
    const p=await modelPoint(page,"aftPedestal","ParkBrk",controlById("ParkBrk").motion.angle(state));
    await goTo(page,"aftPedestal");
    if(touch){
      const session=await page.context().newCDPSession(page),send=(type,touchPoints)=>session.send("Input.dispatchTouchEvent",{type,touchPoints});
      await send("touchStart",[{x:p.x,y:p.y,id:1}]);await send("touchCancel",[]);await session.detach();
    }
    const free={x:p.x-90,y:p.y-90};await drag(page,touch,[free,{x:free.x+20,y:free.y},{x:free.x+80,y:free.y},{x:free.x+20,y:free.y}]);
    assert.equal(await stateOf(page,"ParkBrk"),"已設定");await tapAt(page,touch,p);await page.waitForTimeout(300);
    assert.equal(await stateOf(page,"ParkBrk"),"已放開","the picture is where it was");
    console.log("  dragged from",count,"controls, nothing moved");
  },
  async crowded(page,touch,layout){
    // Upright, the ECAM keys are the crowded ones; across, the overhead panel is as well.
    const [place,id,neighbour]=layout==="landscape"?["power","BatteryBtn1","BatteryBtn2"]:["pedestal","ecam_bleed","ecam_fuel"];
    await supplied(page);await goTo(page,place);const p=await modelPoint(page,place,id),before=await everything(page);
    if(!touch){await tapAt(page,touch,p);await page.waitForTimeout(300);assert.notEqual(await everything(page),before,"a mouse is precise enough");return;}
    // Two hasty taps: the second one comes while the picture still moves.
    await page.evaluate(({x,y})=>{
      const canvas=document.querySelector("#world"),send=name=>canvas.dispatchEvent(new PointerEvent(name,{pointerId:7,pointerType:"touch",button:0,clientX:x,clientY:y,bubbles:true}));
      for(const name of ["pointerdown","pointerup","pointerdown","pointerup"])send(name);
    },p);
    await page.waitForTimeout(SETTLE_MS);
    assert.match(await text(page,"targetInfo"),CLOSER);assert.equal(await everything(page),before,"the first tap must not operate anything");
    assert.equal(await back(page).isVisible(),true);
    await page.screenshot({path:"a320-hands-closer-"+layout+".png"});
    const neighbourBefore=await stateOf(page,neighbour),own=await stateOf(page,id);
    await tapAt(page,touch,p);await page.waitForTimeout(300);
    assert.notEqual(await stateOf(page,id),own,"the second tap at the same place operates it");assert.equal(await stateOf(page,neighbour),neighbourBefore);
    // Back: what lies under the finger is as before, and crowded again.
    await back(page).click();await page.waitForTimeout(SETTLE_MS);assert.equal(await back(page).isVisible(),false);
    const held=await stateOf(page,id);await tapAt(page,touch,p);await page.waitForTimeout(SETTLE_MS);
    assert.match(await text(page,"targetInfo"),CLOSER);assert.equal(await stateOf(page,id),held);
    await goTo(page,"captain");assert.equal(await back(page).isVisible(),false,"another view has its own distance");
  },
  async bar(page,touch,layout){
    const state=await supplied(page);
    const coach=await coachBox(page);assert.ok(coach,"the guide is on");
    await goTo(page,"pedestal");
    // The lever that lies lowest: the bar would cover it.
    const p=await modelPoint(page,"pedestal","FlapsLever",0);await tapAt(page,touch,p);await page.waitForTimeout(SETTLE_MS);
    assert.equal(await bar(page).isVisible(),true);assert.equal((await everything(page)).includes("FLAPS0"),true);
    assert.deepEqual(await coachBox(page),coach,"the guide keeps its place");
    const over=await bar(page).boundingBox();assert.ok(over.y+over.height<=coach.y||over.x>=coach.x+coach.width,"the bar covers the guide");assert.ok(over.width<=340);
    const at=await gripPoint(page,"pedestal","FlapsLever",state);assert.ok(at.clear&&at.hit==="world","the lever is behind the bar");
    await slide(page,touch,at,2);assert.match(await gripNote(page),/^FLAPS → 2/);
    await page.screenshot({path:"a320-hands-bar-"+layout+".png"});
    for(const key of await page.locator(".grip button:visible").all()){const b=await key.boundingBox();assert.ok(b.width>=44&&b.height>=44,await key.textContent()+" is too small");}
    // Without the interface the bar and its messages stay; the guide does not.
    await page.locator("#hideButton").click();
    assert.equal(await bar(page).isVisible(),true);assert.equal(await page.locator("#coach").isVisible(),false);
    await page.locator(".grip-keys button:visible").nth(1).click();assert.match(await gripNote(page),/^FLAPS → 1/);
    await page.locator("#showButton").click();
    // Every way to put it away.
    const again=async()=>{await goTo(page,"fcu");await tapAt(page,touch,await modelPoint(page,"fcu","hdg_sel"));await bar(page).waitFor({state:"visible",timeout:5000});};
    const gone=async how=>{await bar(page).waitFor({state:"hidden",timeout:5000}).catch(()=>assert.fail("the bar must go away: "+how));};
    await again();await page.locator(".grip-close").click();await gone("cross");
    await again();await page.keyboard.press("Escape");await gone("Escape");
    await again();await sheet(page,"scene");await gone("panel");
    await again();await goTo(page,"captain");await gone("another view");
    // Tapping something without a function puts it away and does nothing else.
    await again();await page.evaluate(()=>{document.querySelector("#targetInfo").textContent="";});
    const {x,y}=await modelPoint(page,"fcu","hdg_sel");await tapAt(page,touch,{x,y:y-130});await gone("empty space");assert.equal(await text(page,"targetInfo"),"");
    // Holding a key repeats, the sign keeps saying that this is a selected value.
    await again();assert.match(await page.locator(".grip-head span").textContent(),/^選定/);
    await page.locator(".grip-keys button:visible").nth(3).click();assert.equal(await page.locator(".grip output").textContent(),"010");assert.equal(await text(page,"headingReadout"),"010");
    // Two quick taps on empty space lead back to the picture this view starts with.
    await page.locator(".grip-close").click();await drag(page,touch,[{x,y:y-130},{x:x+20,y:y-130},{x:x+70,y:y-140}],0);await page.waitForTimeout(1500);
    const sky={x,y:y-130};await page.evaluate(({x,y,type})=>{
      const canvas=document.querySelector("#world"),send=name=>canvas.dispatchEvent(new PointerEvent(name,{pointerId:7,pointerType:type,button:0,clientX:x,clientY:y,bubbles:true}));
      for(const name of ["pointerdown","pointerup","pointerdown","pointerup"])send(name);
    },{...sky,type:touch?"touch":"mouse"});
    await page.waitForTimeout(SETTLE_MS);await tapAt(page,touch,{x,y});await bar(page).waitFor({state:"visible",timeout:5000});
    assert.equal(await page.locator(".grip strong").textContent(),"FCU HDG");
  },
  async still(page,touch){
    await page.emulateMedia({reducedMotion:"reduce"});await goTo(page,"power");await settled(page);await expectStill(page,"at rest");
    const plain=await onePicture(page),p=await modelPoint(page,"power","ExtPwrBtn");
    // A button held down stays down without drawing.
    const session=await page.context().newCDPSession(page);
    if(touch)await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{...p,id:1}]});else{await page.mouse.move(p.x,p.y);await page.mouse.down();}
    await page.locator(".grip-tag").waitFor({state:"visible",timeout:5000});assert.equal(await page.locator(".grip-tag").textContent(),"EXT PWR");
    await expectStill(page,"with a button held down");assert.equal(await stateOf(page,"ExtPwrBtn"),"可接通","only the release operates it");
    if(touch)await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});else await page.mouse.up();
    await page.waitForTimeout(400);assert.equal(await stateOf(page,"ExtPwrBtn"),"供電中");assert.equal(await page.locator(".grip-tag").isVisible(),false);
    await page.evaluate(()=>document.querySelector('[data-control="ExtPwrBtn"]').click());
    // Tapping a part without a function shows for a moment what can be operated: one draw call more, then none.
    await goTo(page,"fcu");const before=await onePicture(page);
    const shown=await page.evaluate(async({x,y,type})=>{
      const canvas=document.querySelector("#world"),send=name=>canvas.dispatchEvent(new PointerEvent(name,{pointerId:7,pointerType:type,button:0,clientX:x,clientY:y,bubbles:true}));
      const p=WebGL2RenderingContext.prototype,real=p.drawArrays,seen=[];p.drawArrays=function(mode,first,count){if(mode===this.POINTS)seen.push(count);return real.call(this,mode,first,count);};
      send("pointerdown");send("pointerup");await new Promise(r=>setTimeout(r,2600));p.drawArrays=real;return seen;
    },{x:page.viewportSize().width*.45,y:page.viewportSize().height*.75,type:touch?"touch":"mouse"});
    assert.ok(shown.length>0&&Math.max(...shown)>40,"nothing was marked: "+shown);
    assert.match(await text(page,"targetInfo"),/僅供檢視/);
    assert.equal(await onePicture(page),before,"the marks are gone");await expectStill(page,"after the marks");
    // A selected control costs exactly one draw call.
    const without=await onePicture(page);await tapAt(page,touch,await modelPoint(page,"fcu","hdg_sel"));await bar(page).waitFor({state:"visible",timeout:5000});
    assert.equal(await onePicture(page),without+1);await expectStill(page,"with a selected control");
    console.log("  one picture:",plain,"draw calls, one more with a ring");
  }
};
const wanted=process.env.SMOKE_PARTS?.split(",")||Object.keys(parts);
try{
  for(const layout of wantedLayouts(["landscape","phone"]))for(const name of wanted){
    const begun=Date.now(),options=LAYOUTS[layout],page=await enter(options,{coach:name==="bar",routes:countDraws});
    await expectReady(page);await parts[name](page,!!options.hasTouch,layout);await page.close();
    console.log(layout,name,"passed in",((Date.now()-begun)/1000).toFixed(1)+" s");
  }
  assert.deepEqual(errors,[],"browser page errors");
}finally{await browser.close();}
