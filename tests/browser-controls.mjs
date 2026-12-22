// SPDX-License-Identifier: GPL-2.0-only
// Clicks every registered control, in the "系統" panel and in the 3D cockpit, and checks that the page answers
// exactly like the simulator run here with the same input.
//   SMOKE_LAYOUT=desktop|phone (default: both)   SMOKE_SHARD=1/3 runs the first third of the controls
import assert from "node:assert/strict";
import {CONTROLS} from "../src/controls.mjs";
import {initialState,operate,adjustFcu,selectPosition} from "../src/sim.mjs";
import {browser,errors,LAYOUTS,wantedLayouts,enter,expectReady,sheet,system,view,modelPoint} from "./browser-kit.mjs";

const CAMERA_MOVE_MS=420;
const [shard,shards]=(process.env.SMOKE_SHARD||"1/1").split("/").map(Number);
// Neighbours in the same view follow each other, so the camera moves as little as possible.
const ordered=[...CONTROLS].filter(c=>!c.awaitsModel).sort((a,b)=>a.views[0].localeCompare(b.views[0]));
const selected=ordered.filter((_,i)=>i%shards===shard-1);

// Every control starts from the same state: cold aircraft with ground power connected.
async function prepare(page){
  await page.evaluate(()=>{
    document.querySelector("#resetButton").click();
    document.querySelector('[data-control="ExtPwrBtn"]').click();
    document.querySelector("#targetInfo").textContent="";
  });
  const state=initialState();operate(state,"ExtPwrBtn");return state;
}
async function answer(page){
  await page.waitForFunction(()=>document.querySelector("#targetInfo").textContent!=="",null,{timeout:5000}).catch(()=>{});
  return page.locator("#targetInfo").textContent();
}
async function clickInCockpit(page,control,touch,current){
  for(const id of control.views){
    if(current.view!==id){await view(page,id);current.view=id;await page.waitForTimeout(CAMERA_MOVE_MS);}
    const state=await prepare(page),p=await modelPoint(page,id,control.id,control.motion.angle?.(state));
    if(p.hit!=="world")continue; // off screen or under the interface in this layout: try the next listed view
    if(touch)await page.touchscreen.tap(p.x,p.y);else await page.mouse.click(p.x,p.y);
    return {got:await answer(page),expected:control.label+"："+operate(state,control.id)};
  }
  return {got:"not visible in "+control.views.join(", "),expected:"visible"};
}
async function clickInPanel(page,control){
  const state=await prepare(page);await system(page,control.group);
  if(control.stepper){
    await page.locator(`[data-adjust="${control.target}"][data-delta="${control.step}"]`).click();
    return {got:await answer(page),expected:"FCU："+adjustFcu(state,control.target,control.step)};
  }
  if(control.positions){
    // One button for each position; the last one is never the initial position of these controls, except for a selector that rests there.
    const index=control.position(state)===control.positions.length-1?0:control.positions.length-1;
    await page.locator(`[data-control="${control.id}"][data-position="${index}"]`).click();
    return {got:await answer(page),expected:control.label+"："+selectPosition(state,control.id,index)};
  }
  await page.locator(`[data-control="${control.id}"]`).click();
  return {got:await answer(page),expected:control.label+"："+operate(state,control.id)};
}
async function run(name,where,page,controls,click){
  const begun=Date.now(),failures=[];
  for(const control of controls){
    const {got,expected}=await click(page,control);
    if(got!==expected)failures.push(control.id+": expected "+expected+", got "+got);
  }
  assert.deepEqual(failures,[],name+", "+where);
  console.log(name,where+":",controls.length,"controls answered correctly in",((Date.now()-begun)/1000).toFixed(1)+" s");
  await page.close();
}
try{
  for(const name of wantedLayouts()){
    const options=LAYOUTS[name],current={view:null};
    // Without the 3D library nothing has to be drawn, and the panel must work alone anyway.
    const flat=await enter(options,{routes:page=>page.route("https://cdn.jsdelivr.net/**",route=>route.abort())});
    // The library is given up after half a minute of attempts, see download.mjs.
    await flat.waitForFunction(()=>document.querySelector("#loadStatus").dataset.phase==="error",null,{timeout:60000});
    await sheet(flat,"systems");
    await run(name,"panel",flat,selected.filter(c=>c.group),clickInPanel);
    const page=await enter(options);await expectReady(page);
    await run(name,"cockpit",page,selected,(p,control)=>clickInCockpit(p,control,!!options.hasTouch,current));
  }
  assert.deepEqual(errors,[],"browser page errors");
}finally{
  await browser.close();
}
