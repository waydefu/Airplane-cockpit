// SPDX-License-Identifier: GPL-2.0-only
// 去看: every procedure in the list of the countdown has a place from where it can be seen, and a way back from there.
import test from "node:test";
import assert from "node:assert/strict";
import {SERVICES} from "../src/ground-services.mjs";
import {hintFor} from "../src/look-hints-logic.mjs";
import {createLookAway} from "../src/look-away.mjs";
import {views} from "../src/views.mjs";
import {outsideViews} from "../src/views-outside.mjs";

test("everything in the list has a view that exists and a line about what is to be seen there",()=>{
  for(const id of ["apu","inertial","engine1","engine2",...SERVICES.map(({id})=>id)]){
    const hint=hintFor(id);assert.ok(hint,id);assert.ok(hint.view in views||hint.view in outsideViews,id+": "+hint.view);
    assert.ok(hint.text.length>=6&&hint.text.length<=24,hint.text);
  }
  assert.equal(hintFor("something"),null);
});
test("the way back leads to where the user was, however often they look elsewhere, and is gone once they choose a view",async()=>{
  const went=[],offers=[],said=[];let at="captain";
  const away=createLookAway({now:()=>at,go:async id=>{went.push(id);at=id;},offer:on=>offers.push(on),say:text=>said.push(text)});
  assert.equal(away.back(),false,"nothing to go back from");
  await away.look({view:"main",text:"看這裡"});await away.look({view:"outTerminal",text:"看這裡"});assert.deepEqual([went,offers.at(-1)],[["main","outTerminal"],true]);
  assert.deepEqual(said,["看這裡","看這裡"]);
  assert.equal(away.back(),true);assert.equal(went.at(-1),"captain");assert.equal(offers.at(-1),false);assert.equal(away.back(),false);
  await away.look({view:"main",text:"看這裡"});away.forget();assert.equal(offers.at(-1),false);assert.equal(away.back(),false);
  at="main";const before=offers.length;await away.look({view:"main",text:"看這裡"});assert.equal(offers.length,before,"already there");
});
test("a view that cannot be reached offers no way back",async()=>{
  const offers=[],said=[],away=createLookAway({now:()=>"captain",go:async()=>{},offer:on=>offers.push(on),say:text=>said.push(text)});
  await away.look({view:"outTerminal",text:"看這裡"});assert.deepEqual(offers.filter(Boolean),[]);assert.equal(away.back(),false);
});
