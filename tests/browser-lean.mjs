// SPDX-License-Identifier: GPL-2.0-only
// What the page does not do: draw the outside without a window in the picture, draw while nothing changes, keep the
// large pictures of the place that was left. That a selected control and the tablets are drawn when they change. And that nothing is missing afterwards, not even after a lost GPU.
//   SMOKE_LAYOUT=desktop|phone (default: phone)
import assert from "node:assert/strict";
import {TABLET,TABLETS} from "../src/tablet-logic.mjs";
import {initialRest} from "../src/tablet-phase-logic.mjs";
import {initialState} from "../src/sim.mjs";
import {arrived,browser,deckPoint,errors,LAYOUTS,enter,expectReady,view,sheet,text,press,url,controlIn,stateOf,modelPoint,gripPoint,slide,tabOf} from "./browser-kit.mjs";

const layout=process.env.SMOKE_LAYOUT||"phone",KEPT=3000;
/** Counts draw calls, uploads and the live textures by size, from the outside of the renderer. */
const watch=page=>page.addInitScript(()=>{
  const p=WebGL2RenderingContext.prototype,m=globalThis.gpu={draws:0,uploads:0,textures:new Map(),limits:new Map()},bound={};let unit=0;
  const after=(name,run)=>{const real=p[name];p[name]=function(...a){const result=real.apply(this,a);run(a);return result;};};
  const own=target=>bound[unit+":"+target];
  after("activeTexture",a=>{unit=a[0];});after("bindTexture",a=>{bound[unit+":"+a[0]]=a[1];});
  after("texStorage2D",a=>{const t=own(a[0]);if(t)m.textures.set(t,Math.max(a[3],a[4]));});
  after("deleteTexture",a=>{m.textures.delete(a[0]);m.limits.delete(a[0]);});
  after("texParameterf",a=>{if(a[1]===0x813A)m.limits.set(own(a[0]),a[2]);}); // the finest mipmap that may be read
  after("compressedTexSubImage2D",()=>m.uploads++);after("texSubImage2D",()=>m.uploads++);after("texImage2D",()=>m.uploads++);
  for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"])after(name,()=>m.draws++);
});
/** The rule is a minute; the test waits for three seconds. */
async function quick(page){
  for(const name of ["picture-levels-logic","outside"])await page.route("**/src/"+name+".mjs",async route=>{
    const response=await route.fetch(),body=(await response.text()).replace("KEEP_MS=60000","KEEP_MS="+KEPT);
    assert.ok(body.includes("KEEP_MS="+KEPT));await route.fulfill({response,body});
  });
}
/** While it is on, every request to the site fails. */
const cut={on:false,asked:[]},watchNetwork=page=>page.route(address=>address.href.startsWith(url),route=>{
  if(!cut.on)return route.fallback();
  cut.asked.push(route.request().url());return route.abort();
});
const large=page=>page.evaluate(()=>[...gpu.textures.values()].filter(side=>side>1024).length);
/** Of the large pictures that were there when mark() was called, how many still are? */
const mark=page=>page.evaluate(()=>{gpu.marked=[...gpu.textures].filter(([,side])=>side>1024).map(([t])=>t);});
const kept=page=>page.evaluate(()=>gpu.marked.filter(t=>gpu.textures.get(t)>1024).length);
/** Large pictures that were not there then. */
const fresh=page=>page.evaluate(()=>[...gpu.textures].filter(([t,side])=>side>1024&&!gpu.marked.includes(t)).length);
const drawn=async(page,ms)=>{const before=await page.evaluate(()=>gpu.draws);await page.waitForTimeout(ms);return await page.evaluate(()=>gpu.draws)-before;};
const settled=page=>page.waitForFunction(()=>document.querySelector("#netStatus").hidden,null,{timeout:60000});
async function until(page,what,count,run){
  for(let i=0;i<60;i++){if(run(await count(page)))return;await page.waitForTimeout(500);}
  assert.fail(what+": "+await count(page)+" large pictures");
}
const touch=!!LAYOUTS[layout].hasTouch,bar=page=>page.locator(".grip-bar"),count=page=>page.evaluate(()=>gpu.draws);
const tap=async(page,{x,y})=>{await (touch?page.touchscreen.tap(x,y):page.mouse.click(x,y));await page.waitForTimeout(900);await arrived(page);};
/** Something was drawn since then. Within the next pictures of the page, not within a fixed time: a slow machine needs most of a second for one. */
const expectNew=async(page,from,what)=>{await arrived(page,0);assert.ok(await count(page)>from,what+" was not drawn");};
/** A place on the glass of the right tablet, in the pixels of its page. */
const onTablet=(page,px,py)=>{const [a,b,,d]=TABLETS[1].corners;return deckPoint(page,"tabletRight",a.map((v,i)=>v+(b[i]-v)*px/TABLET[0]+(d[i]-v)*py/TABLET[1]));};
async function toView(page,place,id){await sheet(page,"views");await press(page,`[data-place="${place}"]`);await press(page,`[data-view="${id}"]`);}

try{
  const page=await enter(LAYOUTS[layout],{tier:"medium",routes:async p=>{await watch(p);await quick(p);await watchNetwork(p);}});
  await expectReady(page);await settled(page);await page.waitForTimeout(1500);
  const inside=await large(page);console.log("large pictures inside",inside);assert.ok(inside>5);

  // No window in the picture: traffic and clouds go on, but nothing is drawn. Back at the windows they show at once.
  await view(page,"mcdu");await page.waitForTimeout(2500);
  assert.equal(await drawn(page,3000),0,"drawing without a window in the picture");
  await view(page,"captain");await page.waitForTimeout(1500);assert.ok(await drawn(page,2000)>0,"the outside stands still");
  // A lamp and the displays show at once.
  await view(page,"mcdu");await page.waitForTimeout(2500);await sheet(page,"systems");await page.waitForTimeout(1500);
  const before=await count(page);await press(page,'[data-control="ExtPwrBtn"]');await expectNew(page,before,"a change");

  // A selected knob: its ring, each step and putting it away are drawn, and nothing in between.
  await page.locator("#sheetClose").click();await view(page,"pedestal");await page.waitForTimeout(2500);assert.equal(await drawn(page,2000),0,"drawing at the pedestal");
  // A button takes half a second of the page's own time, see arrived().
  const expectDrawn=async(what,run)=>{const from=await count(page);await run();await expectNew(page,from,what);await arrived(page,800);assert.equal(await drawn(page,1500),0,"drawing on and on after: "+what);};
  await expectDrawn("the ring",async()=>{await tap(page,await modelPoint(page,"pedestal","eng_mode"));await bar(page).waitFor({state:"visible",timeout:5000});});
  await expectDrawn("a step",async()=>{await slide(page,touch,await gripPoint(page,"pedestal","eng_mode",initialState()),1);});assert.match(await stateOf(page,"eng_mode"),/IGN/);
  await expectDrawn("putting the knob away",()=>page.locator(".grip-close").click());
  await sheet(page,"systems");await page.waitForTimeout(1500);

  // A hidden page neither draws nor paints displays; afterwards it does.
  const hide=on=>page.evaluate(on=>{Object.defineProperty(document,"hidden",{configurable:true,get:()=>on});document.dispatchEvent(new Event("visibilitychange"));},on);
  await hide(true);const quiet=await page.evaluate(()=>gpu.uploads+gpu.draws);
  await press(page,'[data-control="ExtPwrBtn"]');await page.waitForTimeout(1500);
  assert.equal(await page.evaluate(()=>gpu.uploads+gpu.draws),quiet,"work for a page that nobody sees");
  const unseen=await count(page);await hide(false);await expectNew(page,unseen,"what changed while nobody looked");
  await page.locator("#sheetClose").click();

  // A minute after the user has left, the large pictures of that place are gone. They return, and all of their mipmaps.
  await mark(page);await toView(page,"outside","outFrontLeft");
  await page.waitForFunction(()=>document.querySelector("#placeButton").textContent==="回座艙",null,{timeout:90000});await settled(page);
  await until(page,"nothing has shrunk",kept,n=>n<=inside-5);console.log("large pictures outside",await large(page),"kept from inside",await kept(page));
  // Back inside, the five sheets of the cockpit return and those of the aircraft go.
  await page.waitForTimeout(2000);await mark(page);const outside=await kept(page);await toView(page,"inside","captain");
  await until(page,"the cockpit is not sharp again",fresh,n=>n>=5); // on a slow machine the others are gone by then
  await until(page,"the outside has not shrunk",kept,n=>n<outside);await until(page,"not as before",large,n=>n===inside);await page.waitForTimeout(1000);
  assert.deepEqual(await page.evaluate(()=>[...gpu.limits.values()].filter(v=>v!==-1000)),[],"a picture stays blurred");
  assert.equal(await page.locator("#netStatus").isVisible(),false);

  // Another quality level changes the sharpness at an angle without a second upload of the pictures.
  await sheet(page,"settings");const sent=await page.evaluate(()=>gpu.uploads);
  await page.locator('[data-tier="high"]').click();await page.waitForTimeout(2000);
  const again=await page.evaluate(()=>gpu.uploads)-sent;console.log("uploads after a change of quality",again);assert.ok(again<20,"uploads: "+again);
  await page.locator("#sheetClose").click();

  // The page keeps no copy of what the GPU has, so after a loss the cockpit is built again, in the same view, and without
  // the network. Losing it again on the way, several times, must not be the end.
  // A tablet that was awake and a control that is selected at that moment: the tablet shows its page again, the bar is gone.
  await view(page,"tabletRight");await page.waitForTimeout(900);const sentBefore=await page.evaluate(()=>gpu.uploads);
  await tap(page,await onTablet(page,512,380));await tap(page,await onTablet(page,...tabOf("ground")));assert.match(await text(page,"targetInfo"),/地勤/);assert.ok(await page.evaluate(()=>gpu.uploads)>sentBefore,"the tablet was not painted");
  await view(page,"overhead");await page.waitForTimeout(900);await tap(page,await modelPoint(page,"overhead","XbleedKnb"));await bar(page).waitFor({state:"visible",timeout:5000});cut.on=true;
  await page.evaluate(()=>{
    globalThis.returned=0;globalThis.phases=[];const status=document.querySelector("#loadStatus");new MutationObserver(()=>phases.push(status.dataset.phase)).observe(status,{attributes:true,attributeFilter:["data-phase"]});
    const canvas=document.querySelector("#world"),lose=canvas.getContext("webgl2").getExtension("WEBGL_lose_context");let times=0;
    canvas.addEventListener("webglcontextlost",()=>setTimeout(()=>lose.restoreContext(),300));
    canvas.addEventListener("webglcontextrestored",()=>{gpu.textures.clear();if(++times<4)setTimeout(()=>lose.loseContext(),[0,0,600,1500][times]);globalThis.returned=times;});
    lose.loseContext();
  });
  await page.waitForFunction(()=>returned===4,null,{timeout:30000});await page.waitForTimeout(500);
  await page.waitForFunction(()=>document.querySelector("#loadStatus").dataset.phase==="ready",null,{timeout:90000});
  await expectReady(page);await settled(page);await until(page,"pictures are missing after the restart",large,n=>n>=inside);
  console.log("phases",await page.evaluate(()=>phases.join(" ")));
  // One worker reads its program through the browser's cache, which this test switches off; without it the page does that work.
  assert.deepEqual(cut.asked.filter(address=>!address.endsWith("/src/materials-logic.mjs")),[],"the network was needed");cut.on=false;
  assert.equal(await page.locator('[data-view="overhead"]').getAttribute("aria-pressed"),"true");
  assert.match(await text(page,"powerReadout"),/./);
  assert.equal(await bar(page).isVisible(),false,"the bar of a control that is no longer selected");
  await tap(page,await modelPoint(page,"overhead","XbleedKnb"));await bar(page).waitFor({state:"visible",timeout:5000});await page.locator(".grip-close").click();
  // On its page 地勤 the tablet answers there with a row or an arrow; asleep, or on the first page, it would say something else.
  await view(page,"tabletRight");await page.waitForTimeout(900);await tap(page,await onTablet(page,954,164));assert.match(await text(page,"targetInfo"),/^平板：/);
  assert.deepEqual(await page.evaluate(()=>{dispatchEvent(new Event("pagehide"));return JSON.parse(localStorage.getItem("a320-save")).state.tablet;}),{on:true,page:"ground",part:1,phase:"cold",chosen:true,rest:initialRest()});
  await view(page,"overhead");

  // A context that never returns: the button opens the page anew, with the aircraft as it was.
  await sheet(page,"systems");const cold=await stateOf(page,"BatteryBtn1");await press(page,controlIn("BatteryBtn1"));const battery=await stateOf(page,"BatteryBtn1");assert.notEqual(battery,cold);await page.locator("#sheetClose").click();
  await page.evaluate(()=>{globalThis.old=true;document.querySelector("#world").getContext("webgl2").getExtension("WEBGL_lose_context").loseContext();});
  await page.locator("#retryButton").click();await page.waitForFunction(()=>!globalThis.old&&document.querySelector("#loadStatus")?.dataset.phase==="ready",null,{timeout:90000});
  assert.equal(await stateOf(page,"BatteryBtn1"),battery);assert.equal(await page.locator('[data-view="overhead"]').getAttribute("aria-pressed"),"true");
  assert.deepEqual(errors,[],"browser page errors");console.log(layout,"passed");
}finally{await browser.close();}
