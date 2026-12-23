// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {CONTROLS,CONTROL_GROUPS,ENCODER_BY_TARGET,controlById,controlOfPart,legend,stateText} from "../src/controls.mjs";
import {KINDS} from "../src/controls-kit.mjs";
import {initialState,operate} from "../src/sim.mjs";
import {SAMPLES} from "../src/audio-samples.mjs";
import {views} from "../src/views.mjs";
import {outsideViews} from "../src/views-outside.mjs";

const asset=name=>JSON.parse(fs.readFileSync(new URL("../public/assets/a320/"+name,import.meta.url),"utf8"));

test("every entry is complete and names things that exist",()=>{
  const groups=new Set(CONTROL_GROUPS.map(g=>g.id)),meshes=new Set(asset("cockpit-manifest.json").parts.map(p=>p.name));
  assert.equal(new Set(CONTROLS.map(c=>c.id)).size,CONTROLS.length,"ids are unique");
  assert.equal(new Set(CONTROLS.map(c=>c.label)).size,CONTROLS.length,"labels are unique");
  for(const c of CONTROLS){
    assert.match(c.help,/^[^。]+。$/,c.id+" needs one plain sentence");
    assert.ok(c.group===undefined||groups.has(c.group),c.id+" group");
    assert.ok(c.views.length&&c.views.every(v=>v in views),c.id+" views");
    assert.ok(SAMPLES[c.sound]&&!SAMPLES[c.sound].loopEnd,c.id+" sound");
    assert.ok(c.motion.kind in KINDS,c.id+" kind");
    assert.ok(c.motion.kind==="button"||c.motion.kind==="encoder"||c.motion.range.length===2,c.id+" motion");
    for(const mesh of [c.id,...(c.parts||[]),...Object.keys(c.lamps||{})])assert.ok(meshes.has(mesh),mesh+" is not in the source model");
    for(const lamp of Object.keys(c.lamps||{}))assert.equal(controlOfPart(lamp),c.id);
  }
  for(const g of CONTROL_GROUPS)assert.ok(CONTROLS.some(c=>c.group===g.id),"empty tab "+g.id);
});
test("every control answers in both directions, cold and powered, and stays inside its range",()=>{
  for(const powered of [false,true])for(const c of CONTROLS)for(const direction of [1,-1]){
    const s=initialState();if(powered)operate(s,"ExtPwrBtn");
    for(let i=0;i<8;i++){
      const message=operate(s,c.id,direction);assert.ok(typeof message==="string"&&message.length>2,c.id);assert.equal(s.last,message);
      assert.equal(typeof legend(s,c.id).text,"string");assert.equal(typeof stateText(s,c.id),"string");
      if(c.motion.angle){const a=c.motion.angle(s),[low,high]=c.motion.range;assert.ok(a>=low&&a<=high,c.id+" turns to "+a);}
    }
  }
});
test("controls without a function say so and spring back",()=>{
  for(const c of CONTROLS){
    const s=initialState();operate(s,"ExtPwrBtn");
    const before=structuredClone(s),message=operate(s,c.id);
    assert.equal(c.motion.denied,!!c.unavailable,c.id);
    if(!c.unavailable)continue;
    assert.match(message,/尚未實作/);assert.match(c.help,/尚未實作/);
    assert.deepEqual({...s,last:""},{...before,last:""},c.id+" must not change anything");
  }
});
test("lookups",()=>{
  assert.equal(controlById("BatteryBtn1").label,"BAT 1");assert.equal(controlById("toString"),null);
  assert.equal(controlOfPart("BatteryBtn11F"),"BatteryBtn1");assert.equal(controlOfPart("eng_mode.mark"),"eng_mode");
  assert.equal(controlOfPart("alt-sel-mode"),null);assert.equal(controlOfPart("fd_leather"),null);
  for(const [target,c] of Object.entries(ENCODER_BY_TARGET))assert.ok(target in initialState()&&c.step>0);
});
test("the page itself lists no controls or views: they come from the tables",()=>{
  const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
  assert.doesNotMatch(html,/data-control=|data-adjust=|data-tab=(?!"guide")|data-view=/);
  const css=fs.readFileSync(new URL("../styles.css",import.meta.url),"utf8");
  for(const [picker,table] of [["map",views],["map-outside",outsideViews]]){
    const places=css.match(new RegExp("\\."+picker+"\\{[^}]*grid-template-areas:([^;}]*)"))[1];
    for(const v of Object.values(table))assert.match(places,new RegExp("\\b"+v.area+"\\b"),v.title+" has no place in the view picker");
  }
});
