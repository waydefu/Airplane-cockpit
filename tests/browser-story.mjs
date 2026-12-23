// SPDX-License-Identifier: GPL-2.0-only
// Plays the whole demonstration in the page: from the cold aircraft along the guide to two running engines and
// flaps 1, then the shutdown; and the mistakes people make. Only visible buttons are pressed.
//   SMOKE_LAYOUT=desktop|phone (default: both)   SMOKE_PARTS=guide,mistakes (default: both)
import assert from "node:assert/strict";
import {STEPS} from "../src/guide.mjs";
import {controlById} from "../src/controls.mjs";
import {PUMP_BUTTONS} from "../src/controls-fuel.mjs";
import {browser,errors,LAYOUTS,wantedLayouts,enter,expectReady,sheet,part,system,text,stateOf,controlIn,skip} from "./browser-kit.mjs";

const told=page=>text(page,"targetInfo");
const rowOf=(page,id)=>page.locator(`[data-service="${id}"] em`);
async function set(page,tab,id,position){
  await system(page,tab);
  await page.locator(controlIn(id,position)).click();
  return told(page);
}
async function call(page,id){await part(page,"ground","services");await page.locator(`[data-service="${id}"]`).click();return told(page);}
async function until(page,test,what,seconds=200){
  for(let t=0;t<seconds;t+=5){if(await test())return;await skip(page,5);}
  assert.fail(what+" did not happen within "+seconds+" s");
}
// An upright phone shows less to the sides than these buttons lie apart: the guide has to lead the picture to them.
const BY_HAND=[...PUMP_BUTTONS,"BeaconLtSwtch"];
/** Puts the panel away, asks the guide again and presses the real button inside its ring. Then the panel is back. */
async function pressInCockpit(page,id){
  await page.locator("#sheetClose").click();await page.locator("#coachGo").click();
  const ring=page.locator(".guide-mark"),{label}=controlById(id);await ring.waitFor({state:"visible",timeout:5000});await page.waitForTimeout(400);
  const box=await ring.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
  assert.equal(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.id,[x,y]),"world",label+" cannot be reached at "+Math.round(x)+", "+Math.round(y));
  await page.touchscreen.tap(x,y);await page.waitForTimeout(300);assert.ok((await told(page)).startsWith(label+" → "),label+": "+await told(page));
  await sheet(page,"systems");
}
/**
 * Presses the guide's button, then the one it highlights. The panel stays open; byHand: some of them in the cockpit
 * instead. Returns the number of steps taken. waited: gets the words of the guide and the state of the alignment whenever
 * there is nothing to press.
 */
async function followGuide(page,{byHand=false,waited=[]}={}){
  let taken=0;const pressed=new Set();
  for(let waits=0;waits<60;){
    await page.waitForFunction(()=>!document.querySelector("#coach.is-done")||/^逐步引導完成/.test(document.querySelector("#coachText").textContent));
    if(!await page.locator("#coach").isVisible())return taken;
    const words=await text(page,"coachText");
    if(/^逐步引導完成/.test(words)){
      if(byHand)assert.equal(pressed.size,BY_HAND.length,"pressed in the cockpit");
      await page.locator("#coachFold").click();assert.equal(await page.locator("#coach").isVisible(),false);return taken;}
    if(!await page.locator("#coachGo").isVisible()){waits++;waited.push(words+" / "+await text(page,"irsReadout"));await skip(page,6);continue;}
    await page.locator("#coachGo").click();
    const next=page.locator(".is-next");
    assert.equal(await next.count(),1,words+": exactly one highlighted button");
    const id=byHand&&await next.getAttribute("data-control");
    if(BY_HAND.includes(id)){await pressInCockpit(page,id);pressed.add(id);}else await next.click();
    taken++;
    assert.ok(!/尚未|不能|拒絕/.test(await told(page)),words+": "+await told(page));
  }
  assert.fail("the guide keeps waiting: "+await text(page,"coachText"));
}
const parts={
  async guide(page,layout){
    await sheet(page,"systems");const waited=[],taken=await followGuide(page,{byHand:layout==="phone",waited});
    assert.equal(taken,STEPS.length+5); // one step asks for all six fuel pumps
    assert.equal(await text(page,"enginesReadout"),"2/2 慢車");assert.equal(await text(page,"powerReadout"),"AC POWER");
    assert.equal(await text(page,"apuReadout").then(t=>/OFF|STOPPING|冷卻/.test(t)),true);
    // The units went on aligning meanwhile. Nobody had to wait for them, and they are not called ready before they are.
    assert.ok(waited.some(words=>/^APU 啟動中.*校準 \d:\d\d$/.test(words)),"the APU was started during the alignment: "+waited);
    assert.ok(!waited.some(words=>/慣性/.test(words)),"nothing waits for the alignment: "+waited);
    const [,minutes,seconds]=(await text(page,"irsReadout")).match(/^校準 (\d):(\d\d)$/)||[];
    if(minutes)await skip(page,Number(minutes)*60+Number(seconds));assert.equal(await text(page,"irsReadout"),"3/3 NAV");
    await until(page,async()=>await stateOf(page,"FlapsLever")==="1","flaps in position",60);
    // Doors stay shut while engines run.
    await part(page,"ground","doors");await page.locator('[data-door="cargoFwd"]').click();assert.match(await told(page),/引擎運轉中/);
    // Shutdown: the last generator takes the power with it, but the crew has left the ground cable connected.
    await set(page,"elec","ExtPwrBtn");
    await set(page,"eng","Lcutoff");assert.match(await told(page),/切斷燃油/);await set(page,"eng","Rcutoff");
    assert.equal(await text(page,"enginesReadout"),"停轉中");
    await until(page,async()=>await text(page,"enginesReadout")==="OFF","engines at rest",120);
    assert.equal(await text(page,"powerReadout"),"AC POWER");
    console.log("  guide:",taken,"steps, engines started and stopped");
  },
  async mistakes(page){
    await set(page,"elec","BatteryBtn1");await set(page,"elec","ExtPwrBtn");
    // ENG MASTER without the mode selector, then without air.
    assert.match(await set(page,"eng","Rcutoff"),/IGN\/START/);await skip(page,5);assert.equal(await text(page,"enginesReadout"),"OFF");
    await set(page,"eng","Rcutoff");await set(page,"eng","eng_mode",2);await set(page,"eng","Rcutoff");await skip(page,15);
    assert.equal(await stateOf(page,"Rcutoff"),"啟動失敗");
    await set(page,"eng","Rcutoff");assert.equal(await stateOf(page,"Rcutoff"),"關閉");
    // A vehicle in the danger area.
    await call(page,"loadForward");await skip(page,3);
    assert.match(await set(page,"eng","Rcutoff"),/未淨空.*前貨艙裝載機/);
    await call(page,"clearance");await until(page,async()=>/已許可/.test(await rowOf(page,"clearance").textContent()),"clearance");
    // Flaps without hydraulic pressure stay where they are; the electric pump moves them on.
    assert.match(await set(page,"hyd","FlapsLever",1),/不會動/);
    await skip(page,20);const flaps=()=>stateOf(page,"FlapsLever");
    assert.equal(await flaps(),"1（未到位）");
    // The APU is switched off in the middle of a start.
    await set(page,"apu","APUMasterBtn");await set(page,"apu","APUStartBtn");await skip(page,67);await set(page,"apu","APUBleedBtn");await skip(page,3);
    await set(page,"eng","Rcutoff");await skip(page,15);assert.match(await text(page,"enginesReadout"),/^N2 /);
    await set(page,"apu","APUMasterBtn");await skip(page,10);await system(page,"eng");
    assert.equal(await stateOf(page,"Rcutoff"),"啟動失敗");
    await set(page,"eng","Rcutoff");await skip(page,60);
    // From here the guide must still lead to the end.
    await system(page,"guide");await page.locator("#coachToggle").click();
    await followGuide(page);assert.equal(await text(page,"enginesReadout"),"2/2 慢車");
    await system(page,"hyd");await until(page,async()=>await flaps()==="1","flaps in position",60);
    console.log("  mistakes: explained, and recovered with the guide");
  }
};
const wanted=process.env.SMOKE_PARTS?.split(",")||Object.keys(parts);
try{
  for(const layout of wantedLayouts())for(const name of wanted){
    const begun=Date.now(),page=await enter(LAYOUTS[layout],{coach:name==="guide"});
    await expectReady(page);await page.locator("#netStatus").waitFor({state:"hidden",timeout:60000}); // until then the guide may make room for that line
    await parts[name](page,layout);await page.close();
    console.log(layout,name,"passed in",((Date.now()-begun)/1000).toFixed(1)+" s");
  }
  assert.deepEqual(errors,[],"browser page errors");
}finally{await browser.close();}
