// SPDX-License-Identifier: GPL-2.0-only
// The traced light of the windows on the panels of the flight deck: the file, the rules, and the script that makes it.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createHash} from "node:crypto";
import * as C from "../src/cabin-light-logic.mjs";
import {computeLight,FRAGMENT_MAIN,FRAGMENT_PARS} from "../src/materials-logic.mjs";
import {interiorLight} from "../src/environment-logic.mjs";
import {buildBvh,traceScene,posesOf,turn} from "../scripts/bake-surface.mjs";
import {createProgress,statusText} from "../src/progress-logic.mjs";
import {plates,quiet,soften,windowTriangles} from "../scripts/bake-cabin-light.mjs";

const at=name=>new URL("../public/assets/a320/"+name,import.meta.url),sha256=b=>createHash("sha256").update(b).digest("hex");
const skyAt=(hours,weather)=>{const l=interiorLight(hours,weather);return computeLight({...l,skyColor:l.ambientColor,skyIntensity:l.ambientIntensity,night:l.isNight}).sky[1];};

test("the picture belongs to the model and to the list of panels, and stays small",()=>{
  const info=JSON.parse(fs.readFileSync(at("cabin-light.json"),"utf8")),picture=fs.readFileSync(at("cabin-light.webp"));
  assert.equal(info.modelHash,sha256(fs.readFileSync(at("cockpit.opt.glb"))),"cockpit.opt.glb changed: run scripts/bake-cabin-light.mjs again");
  assert.equal(info.sha256,sha256(picture));assert.equal(info.bytes,picture.length);
  assert.deepEqual(info.panels,JSON.parse(JSON.stringify(C.PANELS)),"PANELS changed: run scripts/bake-cabin-light.mjs again");assert.deepEqual(info.size,[...C.PICTURE]);
  assert.ok(picture.length<200e3,"download "+picture.length);assert.ok(C.PICTURE[0]*C.PICTURE[1]*4<3e6,"memory");
  assert.ok(info.sources.every(s=>/GPL-2\.0/.test(s.licence)));
});
test("every panel has its own place in the picture",()=>{
  C.PANELS.forEach(({at:[x,y],size:[w,h]},i)=>{
    assert.ok(x>=0&&y>=0&&x+w<=C.PICTURE[0]&&y+h<=C.PICTURE[1]);
    for(const o of C.PANELS.slice(i+1))assert.ok(x+w+2<=o.at[0]||o.at[0]+o.size[0]+2<=x||y+h+2<=o.at[1]||o.at[1]+o.size[1]+2<=y,"two points between them, so that no light leaks over");
  });
});
test("a point finds its panel by place and direction",()=>{
  const name=(p,n)=>C.PANELS[C.panelAt(p,n)]?.name;
  assert.equal(name([.0,.957,.1],[.363,-.932,0]),"overhead");assert.equal(name([.0,.957,.1],[0,0,1]),undefined,"the side of a knob there");
  assert.equal(name([.2,-.138,0],[0,1,0]),"rear pedestal");assert.equal(name([.2,-.05,0],[0,1,0]),undefined,"the top of a lever above it");
  assert.equal(name([-.55,.2,.4],[.958,.288,0]),"main panel");assert.equal(name([-.38,.48,.2],[.954,.3,0]),"glareshield");
});
test("it is there in daylight only: dusk and night stay as they were",()=>{
  for(const w of ["clear","cloudy"]){assert.equal(C.cabinDay(skyAt(11,w)),1,w);assert.equal(C.cabinDay(skyAt(21.5,w)),0);assert.equal(C.cabinDay(skyAt(18.6,w)),0);}
  let last=C.cabinDay(skyAt(12,"clear"));for(let h=12;h<=20;h+=1/60){const now=C.cabinDay(skyAt(h,"clear"));assert.ok(Math.abs(now-last)<.06,"no jump at "+h);last=now;}
});
test("the cabin stays as bright as it was, but what gets little light is dark",()=>{
  // Light that arrives and the brightness the panels had before, both read from a full trace and from pictures at 11:00 under clouds.
  for(const [light,sky,was] of [[.0279,1,.36],[.1143,1,.72],[.0101,1,.19]])assert.ok(Math.abs(C.cabinShare(light,sky)/was-1)<.15,[light,C.cabinShare(light,sky),was].join());
  assert.ok(C.cabinShare(.03,1)>2.9*C.cabinShare(.0035,1)*.99);
});
test("shader: same numbers, one reading, nothing two minus signs could spoil",()=>{
  assert.equal((C.CABIN_PARS.match(/\btexture\w*\(/g)||[]).length,1);assert.doesNotMatch(C.CABIN_PARS+C.CABIN_VERTEX_PARS,/--/);
  // What the vertex shader hands over, put into the sums of the fragment shader, gives the place in the picture and the height that the rules give.
  const sets=[...C.CABIN_VERTEX_PARS.matchAll(/vSfRim=vec4\((.*?)\);vSfUp=vec4\((.*?)\);\s*vSfAt=vec3\((.*?)\)/g)].slice(-C.PANELS.length).map(m=>m.slice(1).map(x=>x.split(",").map(Number)));
  assert.equal(sets.length,C.PANELS.length);
  C.PANELS.forEach(({normal:n,axis,from,at,size,low,high},i)=>{
    const [rim,up,place]=sets[i],h=low+.4*(high-low),p=[0,0,from[0]+30.5*C.TEXEL];p[axis]=from[1]+20.5*C.TEXEL;p[1-axis]=(h-n[axis]*p[axis])/n[1-axis];
    assert.deepEqual(rim,[...at,at[0]+size[0],at[1]+size[1]]);assert.equal(place[2],axis);
    assert.ok(Math.abs(p[2]/C.TEXEL+place[0]-at[0]-30.5)<.01&&Math.abs(p[axis]/C.TEXEL+place[1]-at[1]-20.5)<.01);assert.ok(Math.abs(p[0]*up[0]+p[1]*up[1]-up[2]-.4)<.002);
  });
  for(const x of [C.CABIN.gain,C.CABIN.ground,C.CABIN.bounce])assert.ok(C.CABIN_PARS.includes(String(x)));
  for(const text of [FRAGMENT_PARS,FRAGMENT_MAIN])assert.match(text,/#ifdef SF_CABIN[^]*#endif/);
});
test("the script: touching triangles are one plate, small ones do not count, the upper one wins",()=>{
  const panel={normal:[0,1,0],axis:0,from:[0,0],size:[50,50],at:[0,0],low:-.05,high:.05};
  const square=(x,z,s,y)=>[x,y,z,x,y,z+s,x+s,y,z,x+s,y,z,x,y,z+s,x+s,y,z+s],corners=[...square(0,0,.1,0),...square(.02,.02,.01,.01)];
  const flat=plates({corners,panel});assert.ok(flat.height.every(h=>Math.abs(h)<1e-6),"the button is no plate");assert.deepEqual([...flat.normals.subarray(0,3)],[0,1,0]);
  const two=plates({corners:[...corners,...square(0,0,.08,.02)],panel});assert.ok(Math.abs(two.height[0]-.02)<1e-6&&Math.abs(two.height[49*50+49])<1e-6);
});
test("the script: blur keeps an even field, and the windows look outwards from both sides",()=>{
  const weight=Float32Array.from({length:400},(_,i)=>i%7?1:0),even=soften(new Float32Array(400).fill(.3),weight,20,20,3);assert.ok(even.every(v=>Math.abs(v-.3)<1e-5));
  const w=windowTriangles();assert.equal(w.length,14);assert.ok(w.at(-1).upto>2.8&&w.at(-1).upto<3.2,"square metres");
});
test("the script: grain goes, the edge of a shadow stays",()=>{
  const W=40,H=20,noisy=Float32Array.from({length:W*H},(_,i)=>(i%W<20?.3:.6)+((i*7919)%13/12-.5)*.04),clean=quiet(noisy,W,H),spread=(a,test)=>{const v=a.filter((_,i)=>test(i%W));return Math.max(...v)-Math.min(...v);};
  assert.ok(spread(clean,x=>x<18)<.5*spread(noisy,x=>x<18));assert.ok(clean[5*W+20]-clean[5*W+19]>.25);
});
test("lamps that are lit by day add their light here as well",()=>{
  const l=interiorLight(12,"cloudy"),at=more=>computeLight({...l,skyColor:l.ambientColor,skyIntensity:l.ambientIntensity,...more}),off=at({}),on=at({dome:1,flood:1});
  assert.ok(on.lamps[1]>off.lamps[1]+.02);assert.ok(Math.abs((on.cabin[1]-off.cabin[1])-(on.lamps[1]-off.lamps[1]))<1e-9);assert.match(FRAGMENT_MAIN,/cabinE\([^;]*uSfLamps/);
});
test("a missing picture is said, with a way to try again, and does not hold up the cockpit",()=>{
  const p=createProgress();p.done("surfaces");p.fail("light",new Error("503"),()=>{});assert.match(statusText(p).text,/面板上的窗光/);assert.equal(statusText(p).action,"retry");
  const text=fs.readFileSync(new URL("../src/materials.mjs",import.meta.url),"utf8");assert.doesNotMatch(text,/await (light|needCabin|asked)/);
});
test("the script: the face of a turned control looks where the control has turned to",()=>{
  // A level plate that turns about z. Seen from straight above, the ray must meet it at a right angle to the turned face.
  const mover={id:"x",axis:[0,0,1],pivot:[0,0,0],centre:[0,0,0],radius:2,from:40,to:40,bvh:buildBvh(Float32Array.from([-1,0,-1,-1,0,1,1,0,-1,1,0,-1,-1,0,1,1,0,1]))};
  const scene={fixed:buildBvh(Float32Array.from([9,9,9,9,9,10,9,10,9])),movers:[mover]},hit={},n=turn(posesOf(mover)[0],0,1,0),place=[];
  for(const x of [-.2,.2]){assert.ok(traceScene(scene,x,1,0,0,-1,0,0,hit));place.push([x,1-hit.t]);}
  const [a,b]=place,along=[b[0]-a[0],b[1]-a[1]];assert.ok(Math.abs(along[0]*n[0]+along[1]*n[1])<1e-5,"at a right angle to the surface: "+n);
});
