// SPDX-License-Identifier: GPL-2.0-only
// The developer switch ?depart: an aircraft that turns, taxies and climbs, seen from the flight deck. Controls are found where
// they are, displays are painted one at a time, nothing is saved, and without the switch nothing of it is fetched.
import assert from "node:assert/strict";
import {LAYOUTS,browser,errors,expectReady,modelPoint,open,sheet,stateOf,text,url,view,wantedLayouts} from "./browser-kit.mjs";

const HORIZON=2880; // indices of a front strip of the far hills, see buildPanorama in environment.mjs; nothing else has as many
/** Counts, for each frame of the page, how often a canvas goes to the graphics processor, how often something is drawn, and the strips of far hills. */
function watch(strip){
  const G=WebGL2RenderingContext.prototype,frames=globalThis.frames=[],now=globalThis.now={uploads:0,draws:0,hills:0};
  for(const name of ["texImage2D","texSubImage2D"]){const f=G[name];G[name]=function(...a){if(a.at(-1) instanceof HTMLCanvasElement)now.uploads++;return f.apply(this,a);};}
  for(const name of ["drawElements","drawArrays"]){const f=G[name];G[name]=function(...a){now.draws++;if(name==="drawElements"&&a[1]===strip)now.hills++;return f.apply(this,a);};}
  const ask=globalThis.requestAnimationFrame.bind(globalThis);
  globalThis.requestAnimationFrame=f=>ask(at=>{now.uploads=now.draws=now.hills=0;f(at);if(now.draws)frames.push({...now});});
}
const at=id=>`#departPanel [data-at="${id}"]`,panel=page=>page.locator("#departPanel").textContent();

try{
  for(const layout of wantedLayouts(["phone"])){
    const page=await open(LAYOUTS[layout]);
    await page.addInitScript(watch,HORIZON);
    await page.addInitScript(()=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"low",coach:false,marksSeen:true,time:10})));
    await page.goto(url+"?depart&at=push60",{waitUntil:"domcontentloaded",timeout:30000});
    await page.locator("#enterButton").click();
    await expectReady(page);
    assert.match(await panel(page),/開發中的離場畫面：/);

    // Held in the middle of the turn a tap still finds its control.
    await view(page,"overhead");await page.waitForTimeout(900);
    const id="SeatBeltSwtch",before=await stateOf(page,id),{x,y,hit}=await modelPoint(page,"overhead",id);
    assert.equal(hit,"world");await page.mouse.click(x,y);await page.waitForTimeout(400);
    assert.notEqual(await stateOf(page,id),before,"a control in the turned aircraft");

    // Under way in a turn, where the displays change: every frame draws, and none makes more than one picture of a display.
    await view(page,"captain");await page.locator(at("turn")).click();await page.waitForTimeout(1500);
    await page.locator("#departPanel button",{hasText:"執行離場"}).click();await page.waitForTimeout(1500);
    await page.evaluate(()=>{frames.length=0;});await page.waitForTimeout(6000);
    const frames=await page.evaluate(()=>globalThis.frames);
    assert.ok(frames.length>3,"pictures while it turns: "+frames.length);assert.ok(frames.every(f=>f.uploads<=1),"displays in one frame: "+Math.max(...frames.map(f=>f.uploads)));
    assert.ok(frames.some(f=>f.uploads===1),"the displays go on");
    console.log(layout,frames.length,"pictures,",frames.filter(f=>f.uploads).length,"with a display,",frames[0].draws,"draws");

    // Far from the stand as well: the hills go with the aircraft, and must not be left out where the stand is no longer in the picture.
    for(const place of ["stand","taxi","hold","lineUp","rotate","ft2000"]){
      await page.evaluate(()=>{frames.length=0;});await page.locator(at(place)).click();await page.waitForTimeout(1200);
      const last=await page.evaluate(()=>globalThis.frames.at(-1));assert.ok(last?.hills>=1,"far hills at "+place+": "+JSON.stringify(last));
    }
    await sheet(page,"views");await page.evaluate(()=>document.querySelector('[data-view="outFrontLeft"]').click());await page.waitForTimeout(500);
    assert.equal(await text(page,"placeText"),"看機外","outside views are not there yet");
    assert.equal(await page.evaluate(()=>{dispatchEvent(new Event("pagehide"));return localStorage.getItem("a320-save");}),null,"a flight of the switch is not kept");

    const fetched=[];page.on("request",r=>fetched.push(r.url()));
    await page.goto(url,{waitUntil:"domcontentloaded"});await page.locator("#enterButton").click();await expectReady(page);
    assert.equal(await page.locator("#departPanel").count(),0);assert.deepEqual(fetched.filter(f=>/\/(depart(-script-logic)?|pavement[a-z-]*)\.mjs/.test(f)),[],"without the switch");
    assert.deepEqual(errors.filter(e=>!/not with a moving aircraft yet/.test(e)),[],"browser page errors");
    console.log(layout,"passed");await page.close();
  }
}finally{await browser.close();}
