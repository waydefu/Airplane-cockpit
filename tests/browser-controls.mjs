// SPDX-License-Identifier: GPL-2.0-only
// Operates every registered control, in the "系統" panel and in the 3D cockpit, and checks that the page answers
// exactly like the simulator run here with the same input. In the cockpit a button is tapped, twice at the same place
// if its neighbours are too close; a knob or lever is selected and then moved with the bar and by sliding, both ways.
//   SMOKE_LAYOUT=desktop|phone|landscape (default: the first two)   SMOKE_SHARD=1/3 runs the first third of the controls
//   SMOKE_PARTS=panel|cockpit (default: both)
import assert from "node:assert/strict";
import {CONTROLS} from "../src/controls.mjs";
import {answerOf} from "../src/coach-logic.mjs";
import {roomOf} from "../src/grip-logic.mjs";
import {initialState,operate,adjustFcu,selectPosition,turnControl} from "../src/sim.mjs";
import {clockwise,shapeOf} from "../src/panel-shapes-logic.mjs";
import {arrived,browser,errors,text,LAYOUTS,wantedLayouts,enter,expectReady,sheet,system,view,modelPoint,gripPoint,gripNote,slide,controlIn} from "./browser-kit.mjs";

const wanted=part=>!process.env.SMOKE_PARTS||process.env.SMOKE_PARTS===part;
const CLOSER="已拉近，再點一次操作",closer=[];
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
  await page.locator(".grip-bar").waitFor({state:"visible",timeout:5000});await arrived(page); // the head turns if the bar would cover it
  said.push(await page.locator(".grip-bar strong").textContent(),await text(page,"targetInfo"));expected.push(control.label,"");
  const at=await gripPoint(page,view,control.id,state);
  if(!at.clear||at.hit!=="world")return {got:"behind the interface at "+at.x+", "+at.y,expected:"free"};
  const move=async(steps,run)=>{
    await page.evaluate(()=>{document.querySelector(".grip-bar p").textContent="";});await run();
    await page.waitForFunction(()=>document.querySelector(".grip-bar p").textContent!=="",null,{timeout:5000}).catch(()=>{});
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
    if(current.view!==id){await view(page,id);current.view=id;}
    const state=await prepare(page),p=await modelPoint(page,id,control.id,control.motion.angle?.(state));
    if(p.hit!=="world")continue; // off screen or under the interface in this layout: try the next listed view
    const tap=()=>touch?page.touchscreen.tap(p.x,p.y):page.mouse.click(p.x,p.y);
    await tap();
    if(control.grip){current.view=null;return moveSelected(page,control,id,state,touch);} // the head may have turned
    let got=await answer(page);
    if(touch&&got===CLOSER){
      closer.push(control.label);current.view=null;
      await page.evaluate(()=>{document.querySelector("#targetInfo").textContent="";});await arrived(page);
      await tap();got=await answer(page);
    }
    return {got,expected:answerOf(control.label,operate(state,control.id))};
  }
  return {got:"not visible in "+control.views.join(", "),expected:"visible"};
}
/** The position names marked as current, and the angle of a drawn knob. */
const drawn=(page,control)=>page.evaluate(({id,dial})=>{
  const names=[...document.querySelectorAll(`[data-control="${id}"][data-position]`)].filter(b=>b.getAttribute("aria-pressed")==="true").map(b=>+b.dataset.position);
  const turned=document.querySelector(`[data-control="${id}"]:not([data-position]) .turns`).style.transform.match(/rotate\((.*)deg/);
  return JSON.stringify([names,dial?Number(turned?.[1]):null]);
},{id:control.id,dial:["dial","dimmer"].includes(shapeOf(control))});
const shouldDraw=(control,state)=>JSON.stringify([shapeOf(control)==="dimmer"?[]:[control.position(state)],
  ["dial","dimmer"].includes(shapeOf(control))?clockwise(control.motion,control.motion.angle(state)):null]);
async function clickInPanel(page,control){
  const state=await prepare(page);await system(page,control.group);
  const clear=()=>page.evaluate(()=>{document.querySelector("#targetInfo").textContent="";});
  if(control.stepper){
    await page.locator(`[data-adjust="${control.target}"][data-delta="${control.step}"]`).click();
    const got=await answer(page),expected="FCU："+adjustFcu(state,control.target,control.step);
    if(got!==expected)return {got,expected};
    await clear();
  }
  if(control.positions){
    // Each name sets its position (for a dimmer − and + go one level); the control itself goes to the next one.
    const last=control.positions.length-1,now=control.position(state),turned=shapeOf(control)==="dimmer";
    const index=turned?now+(now<last?1:-1):now===last?0:last;
    await page.locator(turned?`[data-turn="${control.id}"] >> nth=${index>now?1:0}`:controlIn(control.id,index)).click();
    const got=await answer(page),expected=answerOf(control.label,selectPosition(state,control.id,index));
    if(got!==expected)return {got,expected};
    const seen=await drawn(page,control),right=shouldDraw(control,state);
    if(seen!==right)return {got:"drawn "+seen,expected:right};
    await clear();
  }
  await page.locator(controlIn(control.id)).click();
  return {got:await answer(page),expected:answerOf(control.label,operate(state,control.id))};
}
// The panel must also be right between the taps: at the size of the layout and, for phones, upright, on its side and small.
const PANEL_SIZES={desktop:[[1280,800]],phone:[[412,780],[870,380],[360,640]],landscape:[[915,412]]};
/** What is wrong with the drawn panel: touch areas, buttons larger than what is drawn, names that touch something. */
const panelFaults=page=>page.evaluate(async()=>{
  const bad=[],box=e=>e.getBoundingClientRect(),middle=r=>[(r.left+r.right)/2,(r.top+r.bottom)/2],round=n=>n.toFixed(1);
  const apart=(a,b)=>Math.max(a.left-b.right,b.left-a.right,a.top-b.bottom,b.top-a.bottom);
  for(const tab of document.querySelectorAll("[data-tab]")){
    tab.click();const plate=document.querySelector(`[data-panel="${tab.dataset.tab}"]`);
    for(const el of plate.querySelectorAll("button")){
      if(el.matches("[data-press]")&&!el.offsetParent)continue; // the copy of a button is there only where that button is not, see ui.mjs; no control of the aircraft is one
      const r=box(el),what=[tab.dataset.tab,el.dataset.control||el.dataset.turn||el.dataset.adjust,el.textContent].join(" ");
      if(r.width<43.99||r.height<43.99)bad.push(what+": smaller than 44 px, "+r.width+" x "+r.height); // rounding, while the panel rises
      if(el.matches(".korry")&&r.bottom-box(el.lastElementChild).bottom>2)bad.push(what+": "+round(r.bottom-box(el.lastElementChild).bottom)+" px of empty plate press it");
    }
    for(const control of plate.querySelectorAll(".control:has(.name)")){
      const words=[...control.querySelectorAll(".name span")],knob=control.matches(".dial")&&control.querySelector(".body .base");
      for(const [i,word] of words.entries()){
        const name=word.parentElement,what=[tab.dataset.tab,name.dataset.control,word.textContent].join(" ");
        name.scrollIntoView({block:"center",inline:"center"});
        const w=box(word),[x,y]=middle(w),leaf=box(name.closest(".plate")),edge=Math.min(w.left-leaf.left,leaf.right-w.right);
        if(edge<8)bad.push(what+": "+round(edge)+" px from the edge of the plate");
        // A finger that lands a little beside the middle of the word still means this word.
        for(const [dx,dy] of [[0,0],[-6,-13],[6,-13],[-6,13],[6,13]])
          if(!name.contains(document.elementFromPoint(x+dx,y+dy)))bad.push(what+": a tap "+dx+", "+dy+" px from its middle misses it");
        for(const other of words.slice(i+1))if(apart(w,box(other))<4)bad.push(what+": "+round(apart(w,box(other)))+" px from "+other.textContent);
        if(!knob)continue;
        const [cx,cy]=middle(box(knob)),near=Math.hypot(Math.max(w.left-cx,cx-w.right,0),Math.max(w.top-cy,cy-w.bottom,0));
        if(near<28)bad.push(what+": "+round(near-24.5)+" px from the scale around the knob");
        const over=control.querySelector("[data-column=over] span"); // a line leads up to it, between the other two names
        if(over&&over!==word&&Math.max(w.left-cx,cx-w.right)<3.99)bad.push(what+": covers the line to "+over.textContent); // 4 by design; less by rounding, while the panel rises
      }
    }
  }
  return bad;
});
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
      // The library is given up after half a minute of attempts, see download.mjs.
      await flat.waitForFunction(()=>document.querySelector("#loadStatus").dataset.phase==="error",null,{timeout:60000});
      await sheet(flat,"systems");
      for(const [width,height] of PANEL_SIZES[name]){
        await flat.setViewportSize({width,height});
        assert.deepEqual(await panelFaults(flat),[],name+" panel at "+width+"x"+height);
      }
      await flat.setViewportSize(options.viewport);
      // Without power the windows over the FCU knobs are dark, as in the 3D cockpit.
      const windows=()=>flat.locator("[data-panel=fcu] output").evaluateAll(all=>all.map(o=>getComputedStyle(o).color==="rgba(0, 0, 0, 0)"));
      assert.deepEqual(await windows(),[true,true,true],"FCU windows of the cold aircraft");
      await prepare(flat);assert.deepEqual(await windows(),[false,false,false],"FCU windows with ground power");
      console.log(name,"panel: names, touch areas and buttons are in order at",PANEL_SIZES[name].map(s=>s.join("x")).join(", "));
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
