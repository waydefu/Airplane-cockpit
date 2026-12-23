// SPDX-License-Identifier: GPL-2.0-only
// The shape of the aircraft against the published dimensions, from the source model to the finished file.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {PUBLISHED,checkDimensions,measure} from "../scripts/aircraft/dimensions.mjs";
import {loadObjects} from "../scripts/aircraft/model.mjs";
import {OUTLINE_ERROR,roundOff} from "../scripts/aircraft/round.mjs";
import {fit,fitHinge} from "../src/aircraft-fit.mjs";
import {AIRCRAFT_PARTS} from "../src/aircraft-parts.mjs";
import {AIRCRAFT_BOXES,CHOCKS,ENGINE} from "../src/ground-layout.mjs";

const NOSE=-2.329; // world x of the nose
const asset=name=>fileURLToPath(new URL("../public/assets/"+name,import.meta.url)),temp=fs.mkdtempSync(path.join(os.tmpdir(),"a320-shape-"));
test.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
const inside="vendor/flightgear-a320/Models/Fuselage/res/",files=["A320-216.ac","CFMLEAP1A.ac"];
execFileSync("tar",["-xzf",asset("a320/flightgear-source.tar.gz"),"-C",temp,...files.map(f=>inside+f)],{stdio:"ignore"});
const faces=list=>list.map(o=>({name:o.name,faces:o.faces.map(f=>f.refs.map(r=>o.verts[r[0]]))}));
const upstream=loadObjects(path.join(temp,inside),{fitted:false}),fitted=loadObjects(path.join(temp,inside));
const meta=JSON.parse(fs.readFileSync(asset("aircraft/aircraft.json")));

test("the table records how far the upstream model is from the published dimensions",()=>{
  const m=measure(faces(upstream));
  assert.ok(PUBLISHED.length>=29);
  for(const d of PUBLISHED){assert.ok(d.source&&d.name,d.id);assert.ok(Math.abs((m[d.id]-d.metres)*100-d.upstream)<=.6,`${d.id}: ${((m[d.id]-d.metres)*100).toFixed(1)} cm`);}
  assert.throws(()=>checkDimensions(m),/engineFront/);
});
test("the fitted shape has every published dimension within 5 cm; engines, landing gear and doors within 3 cm",()=>{
  checkDimensions(measure(faces(fitted)));
  for(const d of PUBLISHED)assert.ok(d.limit<=(/^(engine|nacelle|fan$|plug|primary|track|gear|wheel|noseGear|mainTyre|noseTyre|door|cargo)/.test(d.id)?.03:.05),d.id);
});
test("the published model is the fitted one",()=>{
  for(const d of PUBLISHED)assert.ok(Math.abs(meta.dimensions[d.id]-d.metres)<=d.limit,d.id+" "+meta.dimensions[d.id]);
});
test("points that parts share in the upstream model still meet, and hinges move with their parts",()=>{
  // Groups that move in different ways; the rest of the aircraft is one group.
  const rigid=/^(NLG(?!Aft|Foreward)|MLG(?!GearDoor)|SideStay|Pylon|.*LEAP|GuideVanes)/,key=p=>p.map(x=>Math.round(x*2000)).join(),seen=new Map();let shared=0;
  for(const o of upstream)if(!rigid.test(o.name))for(const p of o.verts){
    const now=fit(o.name,p),was=seen.get(key(p));if(!was)seen.set(key(p),{name:o.name,p,now});
    else if(was.name!==o.name){shared++;const moved=now.map((x,i)=>x-p[i]-was.now[i]+was.p[i]);assert.ok(Math.hypot(...moved)<.004,`${o.name} and ${was.name} come apart by ${Math.hypot(...moved)} at ${p}`);}
  }
  assert.ok(shared>100,"only "+shared);
  for(const p of AIRCRAFT_PARTS)assert.ok(Math.abs(Math.hypot(...p.axis)-1)<1e-9,p.id);
  const wheel=fit("NLGWheels",[2.856,-3.62,0]),leg=fit("NLGSlidingTubeAxle",[2.856,-3.62,0]);assert.deepEqual(wheel,leg);
  const h=fitHinge("FanLEAPL",[9.741,-2.235,5.631],[1,0,0]);assert.ok(Math.abs(h.pivot[2]-5.75)<1e-9&&h.axis[0]===1);
});
test("each wing has five slats that move by themselves, four of them outboard of the engine",()=>{
  for(const side of ["L","R"]){
    const range=n=>{const z=fitted.filter(o=>o.name==="Slat"+side+n).flatMap(o=>o.faces.flatMap(f=>f.refs.map(r=>Math.abs(o.verts[r[0]][2]))));return [z.reduce((a,b)=>Math.min(a,b)),z.reduce((a,b)=>Math.max(a,b))];};
    const all=[1,2,3,4,5].map(range);
    for(let k=1;k<5;k++)assert.ok(all[k][0]>all[k-1][0]&&all[k][1]>all[k-1][1],side+(k+1));
    assert.ok(all[0][1]<5.75&&all[1][0]>5.75,"the engine is between slats 1 and 2");
    assert.deepEqual(AIRCRAFT_PARTS.filter(p=>p.id.startsWith("Slat"+side)).map(p=>p.id),[1,2,3,4,5].map(n=>"Slat"+side+n));
  }
});
test("rounding brings an outline below a pixel at three metres and tears nothing",()=>{
  // A tyre-like ring of 20 corners between two flat ends.
  const at=k=>{const a=k/20*2*Math.PI;return [Math.cos(a)*.584,Math.sin(a)*.584];},corner=(k,z,n)=>({p:[...at(k%20),z],n:n||[...at(k%20).map(x=>x/.584),0],uv:[k,z]}),list=[];
  for(let k=0;k<20;k++){
    const [a,b,c,d]=[corner(k,0),corner(k+1,0),corner(k+1,.4),corner(k,.4)];list.push({corners:[a,b,c]},{corners:[a,c,d]});
    for(const z of [0,.4])if(k&&k<19)list.push({corners:[corner(0,z,[0,0,z?1:-1]),corner(k,z,[0,0,z?1:-1]),corner(k+1,z,[0,0,z?1:-1])]});
  }
  const worst=triangles=>{let w=0;for(const {corners} of triangles)corners.forEach((a,k)=>{const b=corners[(k+1)%3];if(Math.abs(a.p[2]-b.p[2])<1e-9&&Math.hypot(...a.p.slice(0,2))>.583&&Math.hypot(...b.p.slice(0,2))>.583&&a.n[2]===0)w=Math.max(w,.584-Math.hypot((a.p[0]+b.p[0])/2,(a.p[1]+b.p[1])/2));});return w;};
  const closed=triangles=>{const e=new Map();for(const {corners} of triangles)corners.forEach((a,k)=>{const id=[a,corners[(k+1)%3]].map(c=>c.p.map(x=>Math.round(x*1e6)).join()).sort().join("|");e.set(id,(e.get(id)||0)+1);});return [...e.values()].every(n=>n===2);};
  assert.ok(closed(list)&&worst(list)>.007);
  const round=roundOff(list,{at:[0,0,0],direction:[0,0,1]});
  assert.ok(OUTLINE_ERROR<.0023);assert.ok(worst(round)<=OUTLINE_ERROR,"error "+worst(round));assert.ok(closed(round),"open edges");
  assert.ok(round.length<list.length*4,round.length+" triangles");
});
test("chocks, danger areas and the outline for vehicles stand where the engines and wheels are",()=>{
  const m=Object.fromEntries(PUBLISHED.map(d=>[d.id,d.metres]));
  assert.ok(Math.abs(ENGINE.inletX-NOSE-m.engineFront)<.02);assert.ok(Math.abs(ENGINE.z-m.engineSide)<.01);assert.ok(Math.abs(ENGINE.outerZ-m.engineSide-m.nacelleWidth/2)<.02);
  const middle=z=>{const c=CHOCKS.filter(c=>Math.sign(c.z)===z);return [(c[0].x+c[1].x)/2,c[0].z,Math.abs(c[1].x-c[0].x)/2];};
  const [nx]=middle(0),[mx,mz,gap]=middle(1);
  assert.ok(Math.abs(nx-NOSE-m.noseGear)<.02);assert.ok(Math.abs(mx-nx-m.wheelbase)<.03);assert.ok(Math.abs(mz*2-m.track)<.03);
  assert.ok(Math.abs(gap-m.mainTyre/2)<.02,"chocks touch the tyre");
  for(const p of [[ENGINE.inletX+.3,-2.2,m.engineSide+1.28],[mx,-3.9,m.gearWidth/2-.01],[nx,-3.9,0]])assert.ok(AIRCRAFT_BOXES.some(b=>[0,1,2].every(k=>p[k]>=b[2*k]&&p[k]<=b[2*k+1])),"outside every box: "+p);
});
