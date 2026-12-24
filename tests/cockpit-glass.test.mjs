// SPDX-License-Identifier: GPL-2.0-only
// The flight deck windows from outside: their outline, what stands behind them, and what is lit in there.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {registerHooks} from "node:module";
import {CORNERS,INSIDE,PANES,deckLights,panesOf} from "../src/cockpit-glass-logic.mjs";
import {MIRROR_TOP} from "../src/environment-logic.mjs";
import {initialState} from "../src/sim.mjs";
import {onGroundPower,press} from "./aircraft-kit.mjs";

// The unit tests run without three.js. The glass only needs its boxes for numbers here: these do nothing.
const names=["Vector2","Vector3","Vector4","Matrix4","Color","ShaderMaterial"],three="data:text/javascript,"+encodeURIComponent(
  names.map(n=>`export class ${n}{constructor(o){if(o?.fragmentShader)Object.assign(this,o);}set(){return this;}}`).join("")+"export const FrontSide=0,DoubleSide=2;");
registerHooks({resolve:(name,context,next)=>name==="three"?{url:three,shortCircuit:true}:next(name,context)});
const THREE=await import(three),{createCockpitGlass}=await import("../src/cockpit-glass.mjs"),{createOutsideMaterial,createOutsideUniforms}=await import("../src/outside-material.mjs");

// The left panes of aircraft.glb in centimetres, going round: windshield, sliding window, fixed window.
const OUTLINES=[
  [[-93.4,41.8,2.3],[-89.7,38.8,15.7],[-46.8,43.5,87.3],[-43.2,45.8,89.6],[-4.5,90.5,78.6],[-4.9,91.3,76.2],[-49,86.5,2.4]],
  [[-38.2,47,94],[-36.1,41.8,98.8],[13,31.9,132.1],[30.6,31.9,139],[33.3,34.6,138.2],[33.3,86.6,103.3],[29.7,90.3,98.9],[-.9,90.2,82.6]],
  [[38.3,34.7,140],[41,31.9,142.8],[91.8,31.9,160.6],[94.9,33.8,160.4],[96.2,38.6,157.8],[96.3,76.5,134.2],[82.2,90.2,120.1],[41.4,90.3,104.2],[38.3,86.7,105.4]]
].map(o=>o.map(p=>p.map(x=>x/100)));
const fan=o=>o.slice(2).flatMap((p,i)=>[o[0],o[i+1],p]);
const other=list=>list.map(([x,y,z])=>[x,y,-z]);
const inside=(pane,p)=>Math.min(...pane.edges.map(e=>e[0]*p[0]+e[1]*p[1]+e[2]*p[2]+e[3]));
const cockpit=JSON.parse(fs.readFileSync(new URL("../public/assets/a320/cockpit.opt.json",import.meta.url),"utf8"));

test("the panes of the left side come out of the triangles in order, whatever the order of those",()=>{
  const triangles=OUTLINES.map(fan),shuffled=[...triangles[2],...other(triangles[0]),...triangles[0].slice(9),...triangles[1],...other(triangles[1]),...triangles[0].slice(0,9)];
  const panes=panesOf(shuffled);assert.equal(panes.length,PANES);
  panes.forEach((pane,i)=>{
    assert.equal(pane.edges.length,CORNERS);assert.ok(Math.abs(Math.hypot(...pane.normal)-1)<1e-9);
    const [x,y,z]=pane.normal;assert.ok(x<0&&y>0&&z>0,"it faces forwards, up and to the left");
    assert.ok(inside(pane,pane.middle)>.2,"the middle is well inside");
    for(const p of OUTLINES[i]){
      assert.ok(Math.abs(inside(pane,p))<.012,"every corner lies on the edge");
      assert.ok(Math.abs(p[0]*x+p[1]*y+p[2]*z-pane.distance)<.02,"and on the plane");
      assert.ok(inside(pane,p.map((v,k)=>pane.middle[k]+(v-pane.middle[k])*1.2))<-.01,"beyond it is outside");
    }
  });
  assert.ok(panes[0].middle[0]<panes[1].middle[0]&&panes[1].middle[0]<panes[2].middle[0]);
});
test("glass that is not that of an A320 is refused",()=>{
  assert.throws(()=>panesOf(fan(OUTLINES[0])),/1 panes/);assert.throws(()=>panesOf([]),/0 panes/);
});
test("what stands behind the glass is where the flight deck has it",()=>{
  const part=name=>cockpit.parts.find(p=>p.name===name),{screens,seats,panel,shield}=INSIDE;
  ["pfd1.screen","ND.screen","uecam.screen"].forEach((name,i)=>{
    const {min,max}=part(name);
    assert.ok(Math.abs((min[2]+max[2])/2-screens.z[i])<.015,name);assert.ok(Math.abs((min[1]+max[1])/2-screens.y)<.015,name);
    assert.ok(panel>min[0]&&panel<max[0],name);
  });
  const seat=cockpit.statics.find(s=>s.material==="fabric2:opaque"),floor=cockpit.statics.find(s=>s.material==="carpet2:opaque");
  for(const [at,half] of seats)for(let k=0;k<2;k++)assert.ok(at[k]-half[k]>seat.min[k]-.02&&at[k]+half[k]<seat.max[k]+.02,"inside the box of the seats");
  assert.ok(Math.abs(floor.max[1]+INSIDE.planes[0][1])<.01);
  assert.ok(shield.end>panel&&shield.from+shield.rise*shield.end>screens.y+screens.half,"the glareshield covers the displays");
});
test("only what has power is lit behind the glass",()=>{
  const cold=initialState();cold.dome=2;cold.lights.flood=1;
  assert.deepEqual(deckLights(cold),{dome:0,flood:0,screens:0});
  const s=onGroundPower();s.dome=0;s.lights.flood=0;assert.deepEqual(deckLights(s),{dome:0,flood:0,screens:1});
  s.dome=1;s.lights.flood=.4;assert.deepEqual(deckLights(s),{dome:.5,flood:.4,screens:1});
  press(s,"ExtPwrBtn");assert.equal(deckLights(s).screens,0,"on batteries the displays are dark");assert.equal(deckLights(s).dome,.5);
});
test("the picture of the surroundings is read as high as it was painted",()=>{
  const build=fs.readFileSync(new URL("../scripts/build-terrain.mjs",import.meta.url),"utf8");
  assert.ok(build.includes("/H*"+MIRROR_TOP+")*RAD"));
});

/** What is left of GLSL once the preprocessor has seen #define, #ifdef, #ifndef, #if, #elif, #else and #endif. */
function preprocessed(source,defines){
  const known=new Set(Object.keys(defines)),open=[],kept=[];
  const holds=text=>text.split("||").some(x=>{const name=/^\s*defined\s*\(?\s*(\w+)\s*\)?\s*$/.exec(x);assert.ok(name,"a condition this test cannot read: "+text);return known.has(name[1]);});
  for(const line of source.split("\n")){
    const [,word,rest]=/^\s*#\s*(\w+)\s*(.*)$/.exec(line)||[],on=()=>open.every(x=>x.now),start=now=>open.push({now,done:now}),top=open.at(-1);
    if(word==="ifdef")start(known.has(rest.split(/\s/)[0]));else if(word==="ifndef")start(!known.has(rest.split(/\s/)[0]));else if(word==="if")start(holds(rest));
    else if(word==="elif"){top.now=!top.done&&holds(rest);top.done||=top.now;}else if(word==="else"){top.now=!top.done;top.done=true;}
    else if(word==="endif")open.pop();else if(on()){if(word==="define")known.add(/^\w+/.exec(rest)[0]);kept.push(line);}
  }
  assert.equal(open.length,0);return kept.join("\n");
}
test("the glass reads no more pictures at once than every phone allows",()=>{
  const glass=createCockpitGlass({mirror:{},lamp:2,tier:"low"}),lamps=[1,2].map(()=>new THREE.Vector3());
  const {fragmentShader,defines}=createOutsideMaterial({surface:true,lamps,special:glass.special},createOutsideUniforms()),text=preprocessed(fragmentShader,defines);
  const names=[...text.matchAll(/uniform\s+(?:(?:high|medium|low)p\s+)?[iu]?sampler\w+\s+([^;]+);/g)].flatMap(m=>m[1].split(",").map(x=>x.trim()));
  for(const name of ["shadowMap","uSky","uMirror","uThrough2"])assert.ok(names.includes(name),name);
  assert.equal(new Set(names).size,names.length);
  // three.js counts the two pictures with the places of the parts (BatchedMesh) along with them, though the vertex shader reads those.
  names.push("batchingTexture","batchingIdTexture");assert.ok(names.length<=16,names.length+" pictures, WebGL 2 promises 16: "+names);
  assert.ok(!/texture2D\((through|light|fill|high|uFront)/.test(text),"no mipmap level guessed from the neighbouring point");
});
test("only the better steps of the picture quality follow several rays",()=>{
  const glass=createCockpitGlass({mirror:{},lamp:1,tier:"medium"}),rays=()=>glass.special.uniforms.deckRays.value;
  assert.equal(rays(),2);glass.setTier("low");assert.equal(rays(),1);glass.setTier("high");assert.equal(rays(),4);
});
