// SPDX-License-Identifier: GPL-2.0-only
// 帶我去 of the departure bar: there, back again when nothing is left to press, and never against the user.
import test from "node:test";
import assert from "node:assert/strict";
import {createLead} from "../src/departure-lead.mjs";
import {refusedAt} from "../src/grip-logic.mjs";
import {controlById} from "../src/controls.mjs";
import {lightRefusal} from "../src/lights-order-logic.mjs";
import {initialState} from "../src/sim.mjs";

function setUp(view="captain",panel=null){
  const at={view,panel},did=[],timers=[];let need="StrobeLtSwtch",away=true;
  const lead=createLead({now:()=>({...at}),show(id){at.view=controlById(id).views[0];at.panel="systems";did.push("show "+id);},go(id){at.view=id;did.push("go "+id);},
    close(){at.panel=null;did.push("close");},clear:id=>did.push("clear "+id)},run=>timers.push(run));
  const update=(top=300)=>lead.update({need,isDone:()=>!need,isAway:()=>away,top});
  return {at,did,lead,update,wants(id){need=id;update();},stands(){away=false;},pass(){for(const run of timers.splice(0))run();}};
}
test("after the last switch the panel goes and the picture is where the user was",()=>{
  const p=setUp("firstOfficer");p.lead.to("StrobeLtSwtch");p.wants("LandingLtSwtch");p.lead.to("LandingLtSwtch");p.pass();assert.equal(p.at.view,"apu","something is still missing");
  p.wants(undefined);assert.equal(p.at.view,"apu","not before the switch has been seen to move");p.pass();assert.deepEqual(p.at,{view:"firstOfficer",panel:null});
});
test("who was at the overhead panel already sees the way ahead once the aircraft goes, but stays there on the stand",()=>{
  const p=setUp("apu");p.lead.to("StrobeLtSwtch");p.wants(undefined);p.pass();assert.equal(p.at.view,"captain");
  const q=setUp("apu");q.stands();q.lead.to("StrobeLtSwtch");q.wants(undefined);q.pass();assert.deepEqual(q.at,{view:"apu",panel:null});
});
test("whoever has gone elsewhere, had the panel open, or is asked for more is left alone",()=>{
  const p=setUp();p.lead.to("StrobeLtSwtch");p.at.view="pedestal";p.wants(undefined);p.pass();assert.deepEqual(p.at,{view:"pedestal",panel:"systems"});
  const open=setUp("captain","systems");open.lead.to("StrobeLtSwtch");open.wants(undefined);open.pass();assert.deepEqual(open.at,{view:"captain",panel:"systems"});
  const more=setUp();more.lead.to("StrobeLtSwtch");more.wants(undefined);more.wants("NoseLtSwtch");more.pass();assert.equal(more.at.view,"apu");more.wants(undefined);more.pass();assert.equal(more.at.view,"captain");
  const never=setUp();never.wants(undefined);never.pass();assert.deepEqual(never.did,[]);
});
test("a control under the bar is uncovered once, and only in a view that shows it",()=>{
  const p=setUp("overhead");p.update();p.update();assert.deepEqual(p.did,["clear StrobeLtSwtch"]);
  p.update(250);assert.equal(p.did.length,2,"the bar has grown");p.at.view="captain";p.update(250);assert.equal(p.did.length,2);
});
test("the bar of a control knows which position was refused, and that the reason has gone",()=>{
  const s=initialState(),{grip}=controlById("NoseLtSwtch"),refusal=(id,i)=>lightRefusal(s,id,i);s.departure.stage="afterStart";
  const text=grip.select(s,1);assert.match(text,/先不要開/);const at=refusedAt("NoseLtSwtch",grip,text,refusal);assert.equal(at,1);
  s.departure.seconds=20;assert.equal(refusal("NoseLtSwtch",at),"");assert.equal(refusedAt("NoseLtSwtch",grip,"NOSE → TAXI",refusal),-1);assert.equal(refusedAt("NoseLtSwtch",grip,"",refusal),-1);
});
test("whatever the user does after the last switch ends the way back",()=>{
  const after=act=>{const p=setUp();p.lead.to("StrobeLtSwtch");p.wants(undefined);act(p);const was={...p.at};p.pass();p.update();p.pass();assert.deepEqual(p.at,was);return p;};
  after(p=>{p.lead.touched();p.at.panel="ground";});                       // another panel
  after(p=>{p.at.panel="ground";});                                        // even if nobody has said so
  after(p=>{p.lead.touched();});                                           // another switch of the same panel, or the picture turned by hand
  after(p=>{p.lead.down(1);p.lead.touched();});                            // a finger is dragging
  const next=after(p=>p.lead.touched());next.at.view="captain";next.at.panel=null;next.wants("NoseLtSwtch");next.lead.to("NoseLtSwtch");next.wants(undefined);next.pass();
  assert.deepEqual(next.at,{view:"captain",panel:null},"the next time it goes back again");
});
test("touching what is asked for does not end it, and a finger that is still down is waited for",()=>{
  const p=setUp();p.lead.to("StrobeLtSwtch");p.lead.touched();p.lead.down(1);p.wants(undefined);p.pass();assert.equal(p.at.view,"apu","the finger is still on the switch");
  p.lead.up(1);p.pass();assert.deepEqual(p.at,{view:"captain",panel:null});
});
