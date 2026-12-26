// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {bindFullscreen} from "../src/fullscreen.mjs";

const later=()=>new Promise(next=>setTimeout(next));
function phone({mode="standalone",agent="Android 15",can=true,refuses=false}={}){
  const all={page:[],button:[]},notes=[],page={fullscreenElement:null,documentElement:{},exitFullscreen:async()=>{page.fullscreenElement=null;},addEventListener:(_,f)=>all.page.push(f)};let asked=0;
  if(can)page.documentElement.requestFullscreen=async()=>{asked++;if(refuses)throw new Error("no");page.fullscreenElement=page.documentElement;};
  const button={hidden:false,addEventListener:(_,f)=>all.button.push(f)},view={navigator:{userAgent:agent},matchMedia:q=>({matches:q==="(display-mode: "+mode+")"})};
  bindFullscreen({button,notify:n=>notes.push(n),page,view});
  return {page,button,notes,get asked(){return asked;},async touch(){for(const f of all.page)f();await later();},async press(){let stopped=false;for(const f of all.button)f({stopPropagation(){stopped=true;}});if(!stopped)await this.touch();await later();}};
}
test("the icon on the home screen asks for the whole screen",()=>{
  assert.equal(JSON.parse(fs.readFileSync(new URL("../public/manifest.webmanifest",import.meta.url),"utf8")).display,"fullscreen");
  const p=phone({mode:"fullscreen"});assert.equal(p.button.hidden,true,"nothing left to do");
});
test("an older icon gets it with the first touch, and again after the phone took it away",async()=>{
  const p=phone();assert.equal(p.asked,0,"not without a touch");await p.touch();assert.ok(p.page.fullscreenElement);await p.touch();assert.equal(p.asked,1);
  p.page.fullscreenElement=null;await p.touch();assert.equal(p.asked,2);
});
test("whoever leaves it by the button is left alone",async()=>{
  const p=phone();await p.touch();await p.press();assert.equal(p.page.fullscreenElement,null);await p.touch();assert.equal(p.asked,1);await p.press();assert.ok(p.page.fullscreenElement);
});
test("a refusal is not repeated by itself, but the button tells it",async()=>{
  const p=phone({refuses:true});await p.touch();await p.touch();assert.equal(p.asked,1);assert.deepEqual(p.notes,[]);await p.press();assert.equal(p.notes.length,1);
});
test("in a browser tab, on a computer and on an iPhone nothing happens by itself",async()=>{
  for(const p of [phone({mode:"browser"}),phone({agent:"Windows"})]){await p.touch();assert.equal(p.asked,0);assert.equal(p.button.hidden,false);}
  const p=phone({can:false,agent:"iPhone"});assert.equal(p.button.hidden,true);await p.touch();
});
