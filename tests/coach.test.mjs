// SPDX-License-Identifier: GPL-2.0-only
// What the strip of the guide says: where to press, when a step is ticked, and what is being waited for.
import test from "node:test";
import assert from "node:assert/strict";
import {END,LOOK_MS,achieved,answerOf,doneText,isHere,phrases,quietNow,tabOf,whereTexts} from "../src/coach-logic.mjs";
import {CONTROLS,CONTROL_GROUPS,controlById} from "../src/controls.mjs";
import {boardAll} from "../src/load-logic.mjs";
import {STEPS,nextStep,stepList} from "../src/guide.mjs";
import {adjustFcu,advance,initialState,operate,requestService,selectPosition} from "../src/sim.mjs";
import {follow,run} from "./aircraft-kit.mjs";

const CLOSED={page:null,tab:"elec"},words=(step,panel)=>{const {verb,goal,place}=whereTexts(step,panel);return [verb,step.label,goal,place].filter(Boolean).join(" ");};
/** Every state the guide asks something in, or waits in, from the cold aircraft to the end. */
function walk(visit){
  const s=initialState();let step;
  for(let i=0;i<3000&&(step=nextStep(s));i++){
    visit(s,step);
    if(step.waiting)advance(s,1);else follow(s,step);
  }
  assert.equal(nextStep(s),null);
}
test("the place of a control: closed, on another page, and on its own tab",()=>{
  const s=initialState(),first=nextStep(s);
  assert.equal(words(first,CLOSED),"按 BAT 1 頂板");
  assert.equal(words(first,{page:"settings",tab:"elec"}),"按 BAT 1 頂板・「電力」分頁");
  assert.equal(words(first,{page:"systems",tab:"fuel"}),"按 BAT 1 頂板・「電力」分頁");
  assert.equal(words(first,{page:"systems",tab:"elec"}),"按 BAT 1 頂板・就在這一頁");
  assert.equal(isHere(first,{page:"settings",tab:"elec"}),false);
  for(const id of ["BatteryBtn1","BatteryBtn2","ExtPwrBtn"])operate(s,id);
  assert.equal(words(nextStep(s),CLOSED),"撥 NAV & LOGO 到 1 頂板");operate(s,"NavLogoLtSwtch");
  assert.equal(words(nextStep(s),CLOSED),"轉 IR 1 到 NAV 頂板");
  const crew={service:"clearance",label:"淨空並許可開車"};
  assert.equal(words(crew,{page:"ground",part:"services"}),"按 淨空並許可開車 就在這一頁");assert.equal(words(crew,{page:"ground",part:"doors"}),"按 淨空並許可開車 「地勤」面板");
});
test("every step says what to press by the name on the panel, where it is and why, and fits the strip",()=>{
  walk((s,step)=>{
    assert.ok(step.label&&step.why&&step.text,JSON.stringify(step));
    assert.doesNotMatch(words(step,{page:"systems",tab:"guide"}),/undefined|null/);
    if(step.id){
      const control=controlById(step.id);assert.equal(step.label,control.panelLabel||control.label);
      assert.ok(CONTROL_GROUPS.some(g=>g.id===tabOf(step)),step.id+" is on a tab of the panel");
      if(control.positions)assert.equal(step.goal,control.positions[step.position]);
    }
    assert.ok(step.why.length<=24,"too long for one or two lines: "+step.why);
  });
});
test("progress is only told where the state knows it, and only grows",()=>{
  let last=0,known=0;
  walk((s,step)=>{
    if(!step.waiting){assert.equal(step.share,null);last=0;return;}
    if(step.share===null)return;
    known++;assert.ok(step.share>=0&&step.share<=1.02,step.text+" "+step.share);
    if(step.id==="APUBleedBtn"){assert.ok(step.share>=last);last=step.share;}
  });
  assert.ok(known>20);
});
test("a step is ticked once it is done, and only by doing it",()=>{
  const s=initialState(),first=nextStep(s);
  operate(s,"ExtPwrBtn");assert.equal(achieved(first,nextStep(s),"ExtPwrBtn",s),false,"another button");
  operate(s,"BatteryBtn1");const second=nextStep(s);assert.equal(achieved(first,second,"BatteryBtn1",s),true);
  operate(s,"BatteryBtn1");assert.equal(achieved(second,nextStep(s),"BatteryBtn1",s),false,"a step back is no success");
  assert.equal(achieved(null,first,null,s),false);assert.equal(achieved(second,second,null,s),false);
});
test("turned to the wrong position, a knob gets no tick",()=>{
  const s=initialState();for(const id of ["BatteryBtn1","BatteryBtn2","ExtPwrBtn","NavLogoLtSwtch"])operate(s,id);
  const before=nextStep(s);selectPosition(s,"IR1ModeKnb",2);assert.equal(achieved(before,nextStep(s),"IR1ModeKnb",s),false);
  selectPosition(s,"IR1ModeKnb",1);assert.equal(achieved(before,nextStep(s),"IR1ModeKnb",s),true);
});
test("something set back on the way is no tick for the step that has to wait for it",()=>{
  const s=initialState();operate(s,"BatteryBtn1");operate(s,"BatteryBtn2");
  const before=nextStep(s);operate(s,"BusTieBtn");const detour=nextStep(s);
  assert.equal(detour.id,"BusTieBtn");assert.equal(achieved(before,detour,"BusTieBtn",s),false);
  operate(s,"BusTieBtn");assert.equal(achieved(detour,nextStep(s),"BusTieBtn",s),true);
});
test("the crew has been told, which is not the same as done",()=>{
  let seen=0;
  walk((s,step)=>{
    if(step.service!=="clearance"||step.waiting)return;
    const after=structuredClone(s);requestService(after,"clearance");run(after,1);
    assert.equal(nextStep(after).waiting,true);assert.equal(achieved(step,nextStep(after),"clearance",after),true);
    assert.match(doneText(step),/^已通知地勤/);seen++;
  });
  assert.equal(seen,1);
});
test("calling the crew is one task with six calls: a tick once the vehicles have been told, and one for the answer to the purser",()=>{
  let ticks=0,asked=0;const called=[];
  walk((s,step)=>{
    if(!step.waiting&&step.service==="boarding"){assert.match(step.text,/^座艙長：/);asked++;const after=structuredClone(s);follow(after,step);if(achieved(step,nextStep(after),step.service,after))ticks++;return;}
    if(step.waiting||!/^呼叫地勤/.test(step.text))return;
    const after=structuredClone(s);follow(after,step);called.push(step.service);if(achieved(step,nextStep(after),step.service,after))ticks++;
  });
  assert.deepEqual([called,asked,ticks],[["stairs","fuelling","loadForward","loadAft","catering"],1,2]);
});
test("the list has every step, its ticks and the present one",()=>{
  const s=initialState();assert.equal(stepList(s).filter(l=>l.done).length,0,"nothing is ticked before anything was done, although the APU is off");
  operate(s,"BatteryBtn1");const list=stepList(s);
  assert.equal(list.length,STEPS.length);assert.deepEqual(list.map(l=>l.now).indexOf(true),1);
  assert.deepEqual(list.slice(0,3).map(l=>l.done),[true,false,false]);assert.ok(list.every(l=>l.text));
  walk(state=>Object.assign(s,state));follow(s,nextStep(s));assert.ok(nextStep(s)||stepList(s).every(l=>l.done));
});
test("an answer names its control once, and a knob has the same name in the guide, the panel, its bar and its answer",()=>{
  assert.equal(answerOf("BAT 1","BAT 1 → AUTO"),"BAT 1 → AUTO");assert.equal(answerOf("APU START","APU START：模擬啟動程序"),"APU START：模擬啟動程序");
  assert.equal(answerOf("APU BLEED","APU 尚未就緒"),"APU BLEED：APU 尚未就緒");
  for(const {id,label} of CONTROLS)for(const powered of [false,true]){
    const s=initialState();if(powered)operate(s,"ExtPwrBtn");
    const said=answerOf(label,operate(s,id));assert.ok(said.startsWith(label),said);
    const rest=said.slice(label.length);assert.match(rest,/^(：| → | 尚未)/,said);assert.ok(!rest.startsWith("："+label),said);
  }
  for(const id of ["IR1ModeKnb","IR2ModeKnb","IR3ModeKnb"]){
    const {label,panelLabel}=controlById(id);assert.equal(label,"IR "+id[2]);assert.equal(panelLabel||label,label);
    assert.ok(selectPosition(initialState(),id,1).startsWith(label+" → NAV"));
  }
});
test("a line breaks between phrases, and nothing is lost by it",()=>{
  assert.deepEqual(phrases("打開 ENG MASTER 2，啟動 2 號引擎，約需 1 分鐘"),["打開 ENG MASTER 2，","啟動 2 號引擎，","約需 1 分鐘"]);
  walk((s,step)=>assert.equal(phrases(step.text).join(""),step.text));
});
test("after the last step the strip says so, with the count of the last step",()=>{
  assert.equal(END.index+1,STEPS.length);assert.match(END.text,/可以後推/);assert.match(END.why,/開始後推/);
});
test("after each step the strip says where to look, short enough to read in the pause",()=>{
  assert.ok(LOOK_MS>=3500&&LOOK_MS<=5000);
  walk((s,step)=>{if(!step.waiting)assert.ok(step.look.length>=8&&step.look.length<=30,step.label+": "+step.look);});
});
test("the six pumps are one task: one tick, once all of them are on",()=>{
  let ticks=0,presses=0;
  walk((s,step)=>{
    if(step.waiting||!/燃油泵/.test(step.text))return;
    const after=structuredClone(s);follow(after,step);presses++;if(achieved(step,nextStep(after),step.id,after))ticks++;
  });
  assert.deepEqual([presses,ticks],[6,1]);
});
test("while something is waited for the strip is away; ready calls once, and the next step comes when it is asked for",()=>{
  const wait={index:8,id:"APUBleedBtn",waiting:true,waits:"apu"},step={index:8,id:"APUBleedBtn",waiting:false,waits:""},on={isGoing:id=>id==="apu",finished:()=>"APU 好了"};
  assert.equal(quietNow("",null,wait,on),"waiting");
  assert.equal(quietNow("",null,wait,{...on,isGoing:()=>false}),"","it needs the user: the strip says why");
  assert.equal(quietNow("waiting",wait,step,on),"ready");
  assert.equal(quietNow("waiting",wait,step,{...on,finished:()=>""}),"","not done: the strip says what to do");
  assert.equal(quietNow("ready",step,step,on),"ready");assert.equal(quietNow("ready",step,step,{...on,pressed:"Gen1Btn"}),"");
  assert.equal(quietNow("ready",step,{...step,index:9},on),"");assert.equal(quietNow("",step,step,on),"");assert.equal(quietNow("waiting",wait,null,on),"");
});
test("the guide may go on ahead of a step that waits, and come back: each is ticked for itself",()=>{
  const s=boardAll(initialState());for(const id of ["BatteryBtn1","BatteryBtn2","ExtPwrBtn","NavLogoLtSwtch","IR1ModeKnb","IR2ModeKnb","IR3ModeKnb","APUMasterBtn"])operate(s,id);
  const start=nextStep(s);operate(s,"APUStartBtn");let step=nextStep(s);assert.equal(achieved(start,step,"APUStartBtn",s),true);
  adjustFcu(s,"altitude",5000-s.altitude);for(let i=0;i<5;i++){follow(s,step);step=nextStep(s);}
  // The last pump leads back to the step that waits, or to that step once the APU is there.
  for(const ready of [false,true]){
    const now=structuredClone(s);if(ready)run(now,70);const last=nextStep(now,step.index);assert.equal(last.many,true);
    follow(now,last);const after=nextStep(now,last.index);assert.equal(after.waiting,!ready);assert.ok(after.index<last.index);assert.equal(achieved(last,after,last.id,now),true);
  }
  // Without power the guide goes back as well, and nothing is ticked.
  const before=nextStep(s);operate(s,"ExtPwrBtn");assert.equal(achieved(before,nextStep(s,before.index),"ExtPwrBtn",s),false);
});
