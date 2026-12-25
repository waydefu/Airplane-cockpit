// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {initialState,operate,advance} from "../src/sim.mjs";
import {legend,stateText,nextStep,STEPS,clockText,isDark,taipeiHours,hourOf,benchmarkVerdict} from "../src/guide.mjs";
import {isNight} from "../src/environment-logic.mjs";
import {follow} from "./aircraft-kit.mjs";
import {sanitize,DEFAULTS} from "../src/ui.mjs";
test("legends follow the dark-cockpit rule",()=>{
  const s=initialState();
  assert.deepEqual(legend(s,"BatteryBtn1"),{text:"OFF",tone:"white"});
  assert.deepEqual(legend(s,"ExtPwrBtn"),{text:"AVAIL",tone:"green"});
  operate(s,"BatteryBtn1");operate(s,"ExtPwrBtn");
  assert.equal(legend(s,"BatteryBtn1").text,"");assert.equal(stateText(s,"BatteryBtn1"),"自動");
  assert.deepEqual(legend(s,"ExtPwrBtn"),{text:"ON",tone:"blue"});
});
test("guide walks through the whole demo and ends",()=>{
  const s=initialState();let guard=0,step;
  while((step=nextStep(s))){
    assert.ok(++guard<=STEPS.length+13, // the pump step takes six presses, the crew as many, the signs three
      "guide must not stall at "+(step.id||step.service));
    for(let i=0;i<1500&&nextStep(s)?.waiting;i++)advance(s,1);
    assert.equal(nextStep(s).waiting,false);step=nextStep(s);
    follow(s,step);
  }
  assert.deepEqual(s.load.aboard,{passengers:144,bagsForward:62,bagsAft:82,trolleys:4,fuel:5000});assert.deepEqual([s.ground.startClearance,s.beacon],[true,false]);
  assert.ok(s.engines.every(e=>e.phase==="off")&&!s.externalPower&&s.apuBleed&&s.ir.every(mode=>mode===1));
});
test("clock text and Taipei time",()=>{
  assert.equal(clockText(17.5),"17:30");assert.equal(clockText(24),"00:00");assert.equal(clockText(0),"00:00");
  assert.equal(taipeiHours(new Date("2026-12-22T20:15:00Z")),4.25);
  assert.equal(hourOf("18.7"),18.7);assert.equal(hourOf("now",new Date("2026-12-22T20:20:00Z")),4.25);
  assert.equal(hourOf("now",new Date("2026-12-22T15:58:00Z")),0,"two minutes to midnight is 0, which the slider has; 24 it has not");
});
test("the panel is dark when it is dark outside",()=>{
  for(let hours=0;hours<24;hours+=.25)assert.equal(isDark(hours),isNight(hours),clockText(hours));
});
test("stored settings are validated",()=>{
  assert.deepEqual(sanitize(null),sanitize(DEFAULTS));
  const s=sanitize({tier:"ultra",time:99,weather:"snow",fps:"yes",volume:{master:-3,atc:"x",cockpit:.2}});
  assert.equal(s.tier,"auto");assert.equal(s.time,23.99);assert.equal(s.weather,"clear");assert.equal(s.fps,false);
  assert.equal(s.marksSeen,false);assert.equal(sanitize({marksSeen:"yes"}).marksSeen,false);assert.equal(sanitize({marksSeen:true}).marksSeen,true);
  assert.deepEqual(s.volume,{master:0,cockpit:.2,ambient:.6,atc:.9,chatter:.6});
});
test("benchmark verdict does not flatter",()=>{
  assert.equal(benchmarkVerdict({samples:10,avgFps:60,p1Fps:60}),"樣本太少，請重新測試");
  assert.equal(benchmarkVerdict({samples:1200,avgFps:59.8,p1Fps:55}),"穩定 60 幀");
  assert.equal(benchmarkVerdict({samples:1200,avgFps:59,p1Fps:30}),"接近 60 幀，偶爾掉幀");
  assert.equal(benchmarkVerdict({samples:1200,avgFps:40,p1Fps:30}),"未達 60 幀");
});
test("the bar of the selected control shares no class name with what the panels draw",()=>{
  const read=name=>fs.readFileSync(new URL("../src/"+name,import.meta.url),"utf8"),words=text=>new Set([...text.matchAll(/class="([^"$]+)"|(?:element|el)\("\w+", ?"([^"]+)"/g)].flatMap(m=>(m[1]||m[2]).split(" ")));
  const own=words(read("grip-panel.mjs")),others=words(["control-panel.mjs","ground-panel.mjs"].map(read).join(""));
  assert.ok(own.has("grip-bar")&&others.has("grip"));assert.deepEqual([...own].filter(name=>others.has(name)),[],"the style sheet would size both");
});
