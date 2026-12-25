// SPDX-License-Identifier: GPL-2.0-only
// Plays the whole demonstration in the page: from the cold aircraft along the guide, with everybody on board, until it may be
// pushed back; two running engines and flaps 1, then the shutdown; and the mistakes people make. Only visible buttons are pressed.
//   SMOKE_LAYOUT=desktop|phone (default: both)   SMOKE_PARTS=guide,fast,crew,real,mistakes (default: all)
import assert from "node:assert/strict";
import {STEPS} from "../src/guide.mjs";
import {controlById} from "../src/controls.mjs";
import {PUMP_BUTTONS} from "../src/controls-fuel.mjs";
import {browser,errors,LAYOUTS,wantedLayouts,enter,expectReady,sheet,part,system,text,stateOf,controlIn,skip,goOn,hurry} from "./browser-kit.mjs";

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
 * there is nothing to press. fast: nothing skips the time where the page offers to wait in fast time; that is pressed.
 */
async function followGuide(page,{byHand=false,waited=[],fast=false}={}){
  let taken=0;const pressed=new Set();
  for(let waits=0;waits<120;){
    await goOn(page);
    const chip=page.locator("#waitChip");
    if(await page.locator("#coach").isHidden()&&await page.locator("#timeBox.is-alone").isVisible()){ // only the countdown is there
      if(await page.locator("#timeBox.is-ready:not(.leads-on)").isVisible()){await page.waitForTimeout(500);continue;} // something else is done: said for a moment
      const what=await text(page,"waitName")+" "+await text(page,"waitTime");waits++;waited.push(what+" / "+await text(page,"irsReadout"));
      if(fast&&!/引擎/.test(what)){
        const begun=Date.now();await hurry(page);await page.waitForFunction(()=>document.querySelector("#timeBox.leads-on")||!document.querySelector("#waitSpeed").textContent,null,{timeout:120000}); // passengers for a quarter of an hour
        console.log("  waited in fast time:",what,((Date.now()-begun)/1000).toFixed(1)+" s");
      }else await skip(page,40);
      assert.equal(await chip.isVisible(),true,"the countdown is gone after "+what);continue;
    }
    if(!await page.locator("#coach").isVisible())return taken;
    const words=await text(page,"coachText");
    if(/^飛機準備好了/.test(words)){
      if(byHand)assert.equal(pressed.size,BY_HAND.length,"pressed in the cockpit");
      await page.locator("#coachFold").click();assert.equal(await page.locator("#coach").isVisible(),false);return taken;}
    if(!await page.locator("#coachGo").isVisible()){waits++;await skip(page,40);continue;}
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
/** What comes after the guide, by hand at the stand: both engines, then the APU off and flaps 1. */
async function startBoth(page){
  await set(page,"eng","eng_mode",2);
  for(const [id,count] of [["Rcutoff","1/2 慢車"],["Lcutoff","2/2 慢車"]]){
    assert.doesNotMatch(await set(page,"eng",id),/尚未|不能|未淨空/);await until(page,async()=>(await text(page,"enginesReadout"))===count,id+" at idle",120);
  }
  await set(page,"eng","eng_mode",1);await set(page,"apu","APUBleedBtn");await set(page,"apu","APUMasterBtn");await set(page,"hyd","FlapsLever",1);
}
const parts={
  async guide(page,layout){
    await sheet(page,"systems");const waited=[],taken=await followGuide(page,{byHand:layout==="phone",waited});
    assert.equal(taken,STEPS.length+13); // one step asks for six of the crew, one for six fuel pumps, one for three signs, one for three turns of a knob; one is only waiting
    assert.equal(await text(page,"enginesReadout"),"OFF","they start during the push-back");assert.match(await page.locator("#departBar").innerText(),/開始後推/);
    await startBoth(page);
    assert.equal(await text(page,"enginesReadout"),"2/2 慢車");assert.equal(await text(page,"powerReadout"),"AC POWER");
    assert.equal(await text(page,"apuReadout").then(t=>/OFF|STOPPING|冷卻/.test(t)),true);
    // The units went on aligning meanwhile. Nobody had to wait for them, and they are not called ready before they are.
    assert.ok(waited.some(words=>/校準 \d:\d\d$/.test(words)),"they load during the alignment: "+waited);
    assert.ok(!waited.some(words=>/^慣導/.test(words)),"nothing waits for the alignment: "+waited);
    const [,minutes,seconds]=(await text(page,"irsReadout")).match(/^校準 (\d):(\d\d)$/)||[];
    if(minutes)await skip(page,Number(minutes)*60+Number(seconds));assert.equal(await text(page,"irsReadout"),"3/3 NAV");
    await until(page,async()=>await stateOf(page,"FlapsLever")==="1","flaps in position",60);
    // Doors stay shut while engines run.
    await part(page,"ground","doors");await page.locator('[data-door="cargoFwd"]').click();assert.match(await told(page),/引擎運轉中/);
    // Shutdown: the last generator takes the power with it. The crew brings the ground cable back before.
    await call(page,"power");await until(page,async()=>/外部電源線已接妥/.test(await rowOf(page,"power").textContent()),"ground power",90);await set(page,"elec","ExtPwrBtn");
    await set(page,"eng","Lcutoff");assert.match(await told(page),/切斷燃油/);await set(page,"eng","Rcutoff");
    assert.equal(await text(page,"enginesReadout"),"停轉中");
    await until(page,async()=>await text(page,"enginesReadout")==="OFF","engines at rest",120);
    assert.equal(await text(page,"powerReadout"),"AC POWER");
    console.log("  guide:",taken,"steps, engines started and stopped");
  },
  // The same with the fast time of the page. First the alignment, for which nobody has to wait, then what the guide waits for.
  async fast(page){
    await sheet(page,"systems");for(const id of ["BatteryBtn1","BatteryBtn2","ExtPwrBtn"])await set(page,"elec",id);await set(page,"exterior","NavLogoLtSwtch",1);
    for(const i of [1,2,3])await set(page,"irs","IR"+i+"ModeKnb",1);
    // It is there with the panel closed as well, and the two reports of the time agree.
    await page.locator("#sheetClose").click();await page.locator("#waitChip").waitFor({state:"visible"});await page.waitForTimeout(700);
    if(process.env.SMOKE_PICTURES)await page.screenshot({path:process.env.SMOKE_PICTURES+"/story-time-"+page.viewportSize().width+".png"});
    const [what,left,status]=await page.evaluate(()=>["waitName","waitTime","irsReadout"].map(id=>document.getElementById(id).textContent)); // at the same moment
    assert.match(what+left,/^慣導\d:\d\d$/);assert.equal(status,"校準 "+left);
    const begun=Date.now();await hurry(page,"慣導");
    await page.waitForFunction(()=>document.querySelector("#irsReadout").textContent==="3/3 NAV",null,{timeout:90000});
    console.log("  5:31 of alignment took",((Date.now()-begun)/1000).toFixed(1)+" s");
    assert.match(await told(page),/時間回到 ×1/);await page.waitForFunction(()=>document.querySelector("#waitName").textContent==="慣導好了",null,{timeout:3000});
    await sheet(page,"systems");await followGuide(page,{fast:true});
    assert.equal(await text(page,"irsReadout"),"3/3 NAV");
    // The bar of the departure takes the place of the guide, and nothing is missing any more.
    const bar=page.locator("#departBar"),asked=[];await bar.waitFor({state:"visible",timeout:30000});
    for(let i=0;i<30&&!/開始後推/.test(await bar.innerText());i++){
      const go=bar.getByRole("button",{name:"帶我去",exact:true});if(!await go.isVisible()){await skip(page,5);continue;}
      await go.click();const next=page.locator(".is-next");
      await next.waitFor({state:"visible",timeout:5000}).catch(async()=>assert.fail("nothing is highlighted for: "+await bar.innerText()));
      asked.push(await next.getAttribute("data-control"));await page.waitForTimeout(450);await next.click();await page.waitForTimeout(450);
    }
    assert.match(await bar.innerText(),/開始後推/,"asked for "+asked);assert.deepEqual(asked,[],"the guide has left something out");
  },
  // The guide, then the bar until the crew works at the nose: nothing that dazzles shines beside them. browser-depart.mjs has the lights of the way.
  async crew(page){
    // Tried on the empty stand: allowed, but the guide has it put back before it calls somebody to the nose.
    assert.match(await set(page,"exterior","StrobeLtSwtch",2),/→ ON.*先試/);await followGuide(page);
    await system(page,"exterior");assert.equal(await page.locator(controlIn("StrobeLtSwtch",1)).getAttribute("aria-pressed"),"true","STROBE is back in AUTO");await page.locator("#sheetClose").click();
    const bar=page.locator("#departBar"),said=()=>bar.innerText();
    const press=async name=>{await page.waitForTimeout(450);await bar.getByRole("button",{name,exact:true}).click();await page.waitForTimeout(300);};
    const ready=async()=>{
      const asked=new Set();
      for(let i=0;i<40&&!/開始後推/.test(await said());i++){
        if(!/帶我去/.test(await said())){await skip(page,30);continue;}
        await press("帶我去");const next=page.locator(".is-next");await next.waitFor({state:"visible",timeout:5000});asked.add(await next.getAttribute("data-control"));await next.click();await page.waitForTimeout(300);
      }
      assert.match(await said(),/開始後推/);return [...asked];
    };
    await bar.waitFor({state:"visible",timeout:30000});assert.deepEqual(await ready(),[],"the guide has asked for all lights and signs of the stand");
    // The headset person has checked the stand and is still there.
    assert.match(await set(page,"exterior","TurnoffLtSwtch",1),/先不要開：地勤在機頭前/);await page.locator("#sheetClose").click();await press("開始後推");
    for(const [id,position] of [["NoseLtSwtch",1],["TurnoffLtSwtch",1],["LandingLtSwtch",2],["StrobeLtSwtch",2]]){
      assert.match(await set(page,"exterior",id,position),/先不要開：.*眼睛/,id);await page.waitForTimeout(400);assert.equal(await page.locator(controlIn(id,position)).getAttribute("aria-pressed"),"false",id);
    }
    console.log("  crew: nothing dazzles them");
  },
  // Nothing is skipped and nothing runs fast: the first steps up to the pumps, and an APU started by hand meanwhile, as long as they take.
  async real(page){
    const begun=Date.now(),clock=()=>(Date.now()-begun)/1000;await sheet(page,"systems");
    const step=async()=>{await page.waitForFunction(()=>document.querySelector("#coachGo").offsetHeight||document.querySelector("#timeBox.leads-on"),null,{timeout:120000});await goOn(page);await page.locator("#coachGo").click();await page.locator(".is-next").click();};
    for(let i=0;i<5;i++)await step();
    const [first,at]=[await text(page,"irsReadout"),clock()];for(let i=5;i<13;i++)await step(); // two units and the six calls
    await page.waitForFunction(()=>document.querySelector("#coachText").textContent.includes("燃油泵"),null,{timeout:6000}); // the pause ends by itself
    await set(page,"apu","APUMasterBtn");await set(page,"apu","APUStartBtn");const started=clock();assert.match(await told(page),/APU/);
    for(let i=0;i<PUMP_BUTTONS.length;i++)await step();
    assert.match(await text(page,"waitTime"),/^\d+:\d\d$/);assert.equal(await text(page,"waitSpeed"),"","real time");
    await page.waitForFunction(()=>/AVAIL/.test(document.querySelector("#apuReadout").textContent),null,{timeout:120000});const took=clock()-started;assert.ok(took>60&&took<85,"the APU took "+took.toFixed(1)+" s");
    // The last unit was switched on some seconds after the first.
    const seconds=t=>{const [,m,s]=t.match(/(\d):(\d\d)/);return m*60+ +s;},passed=seconds(first)-seconds(await text(page,"irsReadout"));
    assert.ok(passed>clock()-at-30&&passed<=clock()-at+3,"the alignment went on by "+passed+" s of "+(clock()-at).toFixed(1));
    console.log("  APU",took.toFixed(1)+" s, the first steps",clock().toFixed(1)+" s");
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
    await followGuide(page);await startBoth(page);
    await system(page,"hyd");await until(page,async()=>await flaps()==="1","flaps in position",60);
    console.log("  mistakes: explained, and recovered with the guide");
  }
};
const wanted=process.env.SMOKE_PARTS?.split(",")||Object.keys(parts);
try{
  for(const layout of wantedLayouts())for(const name of wanted){
    const begun=Date.now(),page=await enter(LAYOUTS[layout],{coach:name!=="mistakes"});
    await expectReady(page);await page.locator("#netStatus").waitFor({state:"hidden",timeout:60000}); // until then the guide may make room for that line
    await parts[name](page,layout);await page.close();
    console.log(layout,name,"passed in",((Date.now()-begun)/1000).toFixed(1)+" s");
  }
  assert.deepEqual(errors,[],"browser page errors");
}finally{await browser.close();}
