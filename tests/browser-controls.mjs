// SPDX-License-Identifier: GPL-2.0-only
// Operates every registered control, in the "系統" panel and in the 3D cockpit, and checks that the page answers
// exactly like the simulator run here with the same input. In the cockpit a button is tapped, twice at the same place
// if its neighbours are too close; a knob or lever is selected and then moved with the bar and by sliding, both ways.
//   SMOKE_LAYOUT=desktop|phone|landscape (default: the first two)   SMOKE_SHARD=1/3 runs the first third of the controls
//   SMOKE_PARTS=panel|cockpit (default: both)
import assert from "node:assert/strict";
import {CONTROLS} from "../src/controls.mjs";
import {roomOf} from "../src/grip-logic.mjs";
import {initialState,operate,adjustFcu,selectPosition,turnControl} from "../src/sim.mjs";
import {browser,errors,text,LAYOUTS,wantedLayouts,enter,expectReady,sheet,system,view,modelPoint,gripPoint,gripNote,slide} from "./browser-kit.mjs";

const wanted=part=>!process.env.SMOKE_PARTS||process.env.SMOKE_PARTS===part;
const CAMERA_MOVE_MS=420,CLOSER="已拉近，再點一次操作",closer=[];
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
/** The selected control has to stand still, then follow the bar and the finger to both sides. */
async function moveSelected(page,control,view,state,touch){
  const said=[],expected=[],before=structuredClone(state),{grip}=control;
  await page.locator(".grip").waitFor({state:"visible",timeout:5000});
  said.push(await page.locator(".grip strong").textContent(),await text(page,"targetInfo"));expected.push(control.label,"");
  const at=await gripPoint(page,view,control.id,state);
  if(!at.clear||at.hit!=="world")return {got:"behind the interface at "+at.x+", "+at.y,expected:"free"};
  const move=async(steps,run)=>{
    await page.evaluate(()=>{document.querySelector(".grip p").textContent="";});await run();
    await page.waitForFunction(()=>document.querySelector(".grip p").textContent!=="",null,{timeout:5000}).catch(()=>{});
    said.push(await gripNote(page));expected.push(turnControl(state,control.id,steps));
  };
  const way=roomOf(grip,state)[1]?1:-1,keys=page.locator(".grip-keys button:visible");
  const key=steps=>grip.positions?keys.nth(grip.position(state)+steps):keys.nth(grip.keys.indexOf(steps));
  await move(way,()=>key(way).click());
  await move(-way,()=>key(-way).click());
  // A lever is taken where it stands now, so its way back starts from its new place.
  await move(way,()=>slide(page,touch,at,way));
  const moved=await gripPoint(page,view,control.id,state,before);
  await move(-way,()=>slide(page,touch,moved,-way));
  return {got:said.join(" | "),expected:expected.join(" | ")};
}
async function clickInCockpit(page,control,touch,current){
  for(const id of control.views){
    if(current.view!==id){await view(page,id);current.view=id;await page.waitForTimeout(CAMERA_MOVE_MS);}
    const state=await prepare(page),p=await modelPoint(page,id,control.id,control.motion.angle?.(state));
    if(p.hit!=="world")continue; // off screen or under the interface in this layout: try the next listed view
    const tap=()=>touch?page.touchscreen.tap(p.x,p.y):page.mouse.click(p.x,p.y);
    await tap();
    if(control.grip){current.view=null;return moveSelected(page,control,id,state,touch);} // the head may have turned
    let got=await answer(page);
    if(touch&&got===CLOSER){
      closer.push(control.label);current.view=null;
      await page.evaluate(()=>{document.querySelector("#targetInfo").textContent="";});await page.waitForTimeout(CAMERA_MOVE_MS);
      await tap();got=await answer(page);
    }
    return {got,expected:control.label+"："+operate(state,control.id)};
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
    if(wanted("panel")){
      const flat=await enter(options,{routes:page=>page.route("https://cdn.jsdelivr.net/**",route=>route.abort())});
      await flat.waitForFunction(()=>document.querySelector("#loadStatus").dataset.phase==="error",null,{timeout:60000}); // every file is tried again for about half a minute
      await sheet(flat,"systems");
      await run(name,"panel",flat,selected.filter(c=>c.group),clickInPanel);
    }
    if(!wanted("cockpit"))continue;
    const page=await enter(options);await expectReady(page);
    await run(name,"cockpit",page,selected,(p,control)=>clickInCockpit(p,control,!!options.hasTouch,current));
    if(closer.length)console.log("  tapped twice, the first tap only came closer:",closer.splice(0).join(", "));
  }
  assert.deepEqual(errors,[],"browser page errors");
}finally{
  await browser.close();
}
