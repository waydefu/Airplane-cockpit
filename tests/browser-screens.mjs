// SPDX-License-Identifier: GPL-2.0-only
// The small instrument windows and the tablets in the real 3D view: what a tap on the glass answers from cold to
// powered, the tablet's pages, the way from a row to its control, the number of draws, and stillness.
//   SMOKE_LAYOUT=desktop|phone (default: both)
import assert from "node:assert/strict";
import {SCREENS} from "../src/screens-logic.mjs";
import {TABLET,TABLETS} from "../src/tablet-logic.mjs";
import {browser,errors,LAYOUTS,wantedLayouts,enter,expectReady,sheet,skip,text,view} from "./browser-kit.mjs";

const CAMERA_MOVE_MS=420,MAX_DRAWS={desktop:55,phone:45}; // all passes at the cheapest level; 52 and 42 when this was written
const countDraws=page=>page.addInitScript(()=>{
  globalThis.drawCalls=0;const p=WebGL2RenderingContext.prototype;
  for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){const real=p[name];p[name]=function(...a){globalThis.drawCalls++;return real.apply(this,a);};}
});
/** Where a point of the flight deck lies on the page right after an inside view has been chosen. */
const deckPoint=(page,id,point)=>page.evaluate(async({id,point})=>{
  const THREE=await import("three"),{writePose}=await import(new URL("./src/views.mjs",document.baseURI).href);
  const rect=document.querySelector("#world").getBoundingClientRect(),dock=document.querySelector(".dock").getBoundingClientRect(),side=dock.height>dock.width;
  const pose=writePose([],id,rect.width/rect.height),camera=new THREE.PerspectiveCamera(pose[6],rect.width/rect.height,.015,150);
  camera.position.set(...pose.slice(0,3));camera.lookAt(...pose.slice(3,6));camera.updateMatrixWorld(true);
  const at=new THREE.Vector3(...point).project(camera);
  const x=rect.left+(at.x+1)*rect.width/2-(side?dock.width/2:0),y=rect.top+(1-at.y)*rect.height/2-(side?0:dock.height/2);
  return {x,y,hit:document.elementFromPoint(x,y)?.id};
},{id,point});
const on=([a,b,,d],u,v)=>a.map((x,i)=>x+(b[i]-x)*u+(d[i]-x)*v);

try{
  for(const layout of wantedLayouts()){
    const options=LAYOUTS[layout],touch=!!options.hasTouch,begun=Date.now();
    const page=await enter(options,{routes:countDraws});await expectReady(page);
    let seat="";
    async function tap(id,point){
      if(seat!==id){await view(page,id);seat=id;await page.waitForTimeout(CAMERA_MOVE_MS);}
      await page.evaluate(()=>{document.querySelector("#targetInfo").textContent="";});
      const {x,y,hit}=await deckPoint(page,id,point);assert.equal(hit,"world","covered or outside the picture in "+id);
      if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
      await page.waitForFunction(()=>document.querySelector("#targetInfo").textContent!=="",null,{timeout:8000});
      return text(page,"targetInfo");
    }
    const glass=(name,place=0)=>on(SCREENS.find(r=>r.id===name).places[place].corners,.5,.5);
    const press=async(...ids)=>{for(const id of ids)await page.evaluate(id=>document.querySelector(`[data-control="${id}"]`).click(),id);await page.waitForTimeout(700);};

    // Cold aircraft: the batteries can be read, everything else is dark and says why.
    assert.match(await tap("power",glass("battery1")),/BAT 1 電壓：25\.9 V（示意/);
    assert.match(await tap("main",glass("isis")),/ISIS）：沒有電力/);
    const {x,y}=await deckPoint(page,"main",glass("isis")),clip={x:x-9,y:y-9,width:18,height:18},dark=await page.screenshot({clip});
    await press("BatteryBtn1","BatteryBtn2");
    assert.match(await tap("main",glass("isis")),/初始化中，還要 (?:8|9)\d 秒/);
    assert.notDeepEqual(await page.screenshot({clip}),dark,"the standby instrument stays dark");
    await skip(page,95);assert.match(await tap("main",glass("isis")),/姿態水平/);
    assert.match(await tap("main",glass("clock")),/UTC）\d\d:\d\d/);
    assert.match(await tap("main",glass("dcdu")),/沒有電力；尚未實作/);
    await press("ExtPwrBtn");
    assert.match(await tap("main",glass("dcdu")),/尚未實作/);
    assert.match(await tap("power",glass("battery2")),/28\.0 V/);
    // Keys and displays that are no controls.
    assert.match(await tap("mcdu",[-.29,-.079,.17]),/MCDU 按鍵尚未實作/);
    console.log(" ",layout,"windows answer");

    // A tablet: asleep, pages, a row that leads to its control, both sides together.
    const [left,right]=TABLETS.map(t=>t.corners),at=(corners,px,py)=>on(corners,px/TABLET[0],py/TABLET[1]);
    assert.match(await tap("tablet",at(left,512,400)),/平板已開啟/);
    assert.match(await tap("tablet",at(left,320,58)),/地勤/);
    assert.match(await tap("tabletRight",at(right,530,58)),/關於/);
    assert.match(await tap("tabletRight",at(right,100,58)),/檢查單/);
    assert.match(await tap("tabletRight",at(right,960,166)),/啟動引擎之前/);
    await page.waitForTimeout(1500);
    await page.emulateMedia({reducedMotion:"reduce"});await page.waitForTimeout(3000);
    const before=await page.evaluate(()=>drawCalls);await page.waitForTimeout(2000);
    assert.equal(await page.evaluate(()=>drawCalls)-before,0,"draws while nothing changes");
    await page.emulateMedia({reducedMotion:"no-preference"});
    if(touch){ // a turned phone shows the whole tablet again; the tap finds it only there
      await page.setViewportSize({width:851,height:393});await page.waitForTimeout(900);
      assert.match(await tap("tabletRight",at(right,960,166)),/啟動引擎之後/);assert.match(await tap("tabletRight",at(right,64,166)),/啟動引擎之前/);
      await page.setViewportSize(options.viewport);await page.waitForTimeout(900);
    }
    // First row of this part: fuel pumps.
    assert.match(await tap("tabletRight",at(right,400,270)),/平板：燃油泵/);seat="";
    assert.equal(await page.locator('[data-tab="fuel"]').getAttribute("aria-selected"),"true","the panel of the pumps opens");
    await page.locator("#sheetClose").click();
    assert.match(await tap("tablet",at(left,400,270+324)),/平板：引擎周圍/);seat="";
    assert.equal(await page.locator('.dock [data-sheet="ground"]').getAttribute("aria-expanded"),"true");
    await page.locator("#sheetClose").click();
    assert.match(await tap("tablet",at(left,950,58)),/平板已關閉/);

    // A drawing budget: all windows together and both tablets are one draw each.
    await view(page,"captain");await page.waitForTimeout(900);await sheet(page,"settings");await page.waitForTimeout(1200);
    const [draws]=(await text(page,"diagnostics")).match(/\d+/g).map(Number);console.log(" ",layout,"captain's seat",draws,"draws");
    assert.ok(draws>10&&draws<=MAX_DRAWS[layout],"draws "+draws);
    await page.close();console.log(layout,"passed in",Math.round((Date.now()-begun)/1000)+" s");
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
