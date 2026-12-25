// SPDX-License-Identifier: GPL-2.0-only
// The shimmer behind the APU on the real page: there once it burns, gone with reduced motion, back after a lost GPU, gone
// in the cockpit. A picture with the small second one in it may have more triangles than the others: see docs/ARCHITECTURE.zh-TW.md.
import assert from "node:assert/strict";
import {browser,errors,LAYOUTS,enter,expectReady,part,sheet,system,text,skip} from "./browser-kit.mjs";

const MAX_DRAWS=130,MAX_TRIANGLES=750000;
const counter=page=>page.addInitScript(()=>{
  const p=WebGL2RenderingContext.prototype;
  for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){const real=p[name];p[name]=function(...a){if(name==="drawElementsInstanced"&&a[1]===HAZE&&a[4]===3)globalThis.hazes++;return real.apply(this,a);};}
  globalThis.HAZE=600;globalThis.hazes=0;
});
const shimmering=async page=>{const before=await page.evaluate(()=>hazes);await page.waitForTimeout(2500);return await page.evaluate(()=>hazes)-before;};
async function counts(page){
  await part(page,"settings","about");await page.waitForTimeout(1500);
  const [draws,triangles]=(await text(page,"diagnostics")).match(/\d+/g).map(Number);
  await page.locator("#sheetClose").click();return {draws,triangles};
}
async function atTheTail(page){
  await sheet(page,"views");await page.locator('[data-place="outside"]').click();await page.locator('[data-view="outTail"]').click();
  await page.waitForFunction(()=>document.querySelector("#placeButton").textContent==="回座艙",null,{timeout:90000});await page.waitForTimeout(2500);
}
/** How much of the lower part of the picture, where the ground is, is burnt out. */
async function whiteGround(page){
  const picture=(await page.locator("#world").screenshot()).toString("base64");
  return page.evaluate(async picture=>{
    const image=await createImageBitmap(await (await fetch("data:image/png;base64,"+picture)).blob()),top=Math.round(image.height*.25),c=new OffscreenCanvas(image.width,image.height-top).getContext("2d");
    c.drawImage(image,0,-top);const {data}=c.getImageData(0,0,c.canvas.width,c.canvas.height);let n=0;
    for(let i=0;i<data.length;i+=4)if(Math.min(data[i],data[i+1],data[i+2])>235)n++;return n/(data.length/4);
  },picture);
}
try{
  const page=await enter(LAYOUTS.phone,{tier:"medium",routes:counter});await expectReady(page);
  await atTheTail(page);assert.equal(await shimmering(page),0,"cold");const cold=await counts(page);
  await system(page,"elec");for(const id of ["BatteryBtn1","BatteryBtn2"])await page.locator(`[data-control="${id}"]`).click();
  await system(page,"apu");for(const id of ["APUMasterBtn","APUStartBtn"])await page.locator(`[data-control="${id}"]`).click();
  await skip(page,80);await page.locator("#sheetClose").click();await page.waitForTimeout(3000);
  assert.ok(await shimmering(page)>0,"no shimmer behind the running APU");
  const warm=await counts(page);console.log("cold",cold,"APU",warm);
  assert.ok(warm.draws<=MAX_DRAWS&&warm.triangles<=MAX_TRIANGLES,JSON.stringify(warm));
  await page.screenshot({path:"a320-haze.png"});
  await page.emulateMedia({reducedMotion:"reduce"});await page.waitForTimeout(1500);
  assert.equal(await shimmering(page),0,"shimmer with reduced motion");
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.evaluate(()=>{globalThis.lost=document.querySelector("#world").getContext("webgl2").getExtension("WEBGL_lose_context");lost.loseContext();});
  await page.waitForTimeout(500);await page.evaluate(()=>lost.restoreContext());await page.waitForTimeout(500);
  await expectReady(page);await atTheTail(page);assert.ok(await shimmering(page)>0,"no shimmer after the restart");
  await page.locator("#placeButton").click();await page.waitForTimeout(1500);assert.equal(await shimmering(page),0,"in the cockpit");
  // At night, looking along the ground towards the masts: a glare, but not a white sheet that hides the lines (12/26). A tall picture does not reach that far to the side.
  await page.evaluate(()=>{const r=document.querySelector("#timeRange");r.value="21";for(const e of ["input","change"])r.dispatchEvent(new Event(e));});
  await atTheTail(page);await page.setViewportSize({width:960,height:540});await sheet(page,"views");await page.locator('[data-view="outWing"]').click();await page.waitForTimeout(3000);
  const white=await whiteGround(page);console.log("white ground at night",(white*100).toFixed(2)+"%");assert.ok(white<.01,"white ground at night: "+white);
  assert.deepEqual(errors,[],"browser page errors");await page.close();console.log("haze passed");
}finally{await browser.close();}
