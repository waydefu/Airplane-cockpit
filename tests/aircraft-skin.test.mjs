// SPDX-License-Identifier: GPL-2.0-only
// The skin seen from close by: the lining of the inlets, rows of rivets, and signs of use.
import test from "node:test";
import assert from "node:assert/strict";
import {FAN} from "../scripts/aircraft/engine.mjs";
import {surfaceOf} from "../scripts/aircraft/model.mjs";
import fs from "node:fs";
import {wear} from "../scripts/aircraft/wear.mjs";
import {AIRCRAFT_PARTS,RIVETED} from "../src/aircraft-parts.mjs";
import {BODY,FILM,LIP,LIP_FAR,RIVET,RIVETS,WING} from "../src/outside-rivets-logic.mjs";
import {PAINT} from "../src/outside-shine-logic.mjs";
import {COWL} from "../src/access-parts.mjs";

const PLAIN=Object.assign([1,1,1],{material:"white"});
/** One ring of an inlet, two triangles between each pair of neighbours; the first corner of every other one lies at the rear. */
function ring(object,from,to,radius,inwards){
  const [,y,z]=COWL.centres[/R$/.test(object)?1:0],out=[],at=(x,k)=>{const a=k/24*2*Math.PI,c=Math.cos(a),s=Math.sin(a),turn=inwards?-1:1;return {p:[x,y+c*radius,z+s*radius],n:[0,c*turn,s*turn],uv:[0,0]};};
  for(let k=0;k<24;k++)out.push([at(from,k),at(to,k),at(from,k+1)],[at(to,k),at(to,k+1),at(from,k+1)]);
  return out.map(corners=>({object,texture:"engine-leap1a.png",colour:PLAIN,corners}));
}
test("a ring of the inlet is lining all round, not every other triangle",()=>{
  for(const object of ["EngineLEAPL","EngineLEAPR"]){
    // The last ring in front of the fan of the upstream model, across the place where the lining ends.
    const made=new Set(ring(object,FAN[0]-.02,FAN[0]+.22,.98,true).map(t=>surfaceOf(t).join()));
    assert.equal(made.size,1,[...made].join(" and "));assert.ok([...made][0].startsWith(Math.round(.62*255)+",0"));
    for(const t of ring(object,FAN[0]-.02,FAN[0]+.22,1.2,false))assert.equal(surfaceOf(t)[0],Math.round(PAINT.was*255),"the outside of the cowl is painted");
    for(const t of ring(object,FAN[0]+.3,FAN[0]+.5,.98,true))assert.equal(surfaceOf(t)[0],Math.round(PAINT.was*255),"behind the fan nothing changes");
  }
});
const read=name=>fs.readFileSync(new URL("../"+name,import.meta.url),"utf8");
const patch=(object,p,n=[0,1,0],texture="Fuse-Main.png")=>({object,texture,colour:PLAIN,corners:[0,1,2].map(k=>({p:[p[0]+.01*(k===1),p[1],p[2]+.01*(k===2)],n,uv:[0,0]}))});
test("only skin of metal has rivets: composite parts, the fairing and the fin have none",()=>{
  const kind=(...a)=>surfaceOf(patch(...a))[1];
  assert.equal(kind("Fuselage",[6,.6,1.9],[0,.3,.95]),RIVETED.body);assert.equal(kind("Cargo1",[5.8,-1.3,-1.4]),RIVETED.body);assert.equal(kind("Wings",[15,-.6,8]),RIVETED.wing);
  assert.equal(kind("EngineLEAPL",[9.3,-1,5.75],[0,1,0],"engine-leap1a.png"),RIVETED.lip);
  for(const [object,p] of [["Fuselage",[12,-1.9,1]],["Fuselage",[31,5,0]],["Rudder",[33,5,0]],["Radome",[-1.8,-.6,.5]],["DoorL1",[2.7,.5,1.9]]])
    assert.equal(kind(object,p),RIVETED.none,object+" at "+p);
  for(const [object,p] of [["Hstabs",[33,.8,3]],["FlapL1",[17,-.8,4]],["AileronL",[19,0,14]],["SpoilerL2",[16,-.5,7]]])assert.equal(kind(object,p),RIVETED.film,object+": only a film of dirt");
  assert.ok(Math.max(...Object.values(RIVETED))/255<.02,"still told apart from metal by the shader");
});
test("frames lie between the cabin windows, ribs between the covers of the tank",()=>{
  // Middles of the windows that livery.mjs finds in the upstream drawing, metres aft.
  const windows=[3.740,4.279,5.895,8.046,9.658,11.275,13.556,14.118,16.361,18.605,20.854,23.097,25.315];
  for(const x of windows){const [at,pitch]=x<BODY.middle?BODY.front:BODY.rear,t=(x-at)/pitch;assert.ok(Math.abs(t-Math.round(t))*pitch<.05,"a frame crosses the window at "+x);}
  for(const [x,z] of [[12.94,3.075],[13.83,5.21],[14.21,6.125],[14.675,7.24],[14.91,7.79],[15.45,9.075],[16.31,11.11],[17.35,13.55]]){
    const r=z+WING.rear[0]*x,[,from,pitch]=WING.ribs.find(([until])=>r<until),t=(r-from)/pitch;assert.ok(Math.abs(t-Math.round(t))*pitch<.12,"a rib crosses the cover at "+x);
    assert.ok(Math.abs(x-WING.rear[0]*z-WING.covers[0]-WING.covers[1]*z)<.06,"no stringer over the cover at "+x);
  }
  assert.ok(LIP[0]>9.22&&LIP[1]<COWL.front);
});
test("rivets cost no reading of a picture, and nothing at the qualities below the highest",()=>{
  assert.doesNotMatch(RIVETS,/texture|sampler|uniform/);
  assert.match(read("src/outside-material.mjs"),/if\(shine>1\.5\)\{vec3 step_=fwidth\(vRest\.xyz\);if\(riveted>0&&coat>\.5\)base\.rgb\*=1\.-rivets\(/);
  assert.match(read("src/outside-material.mjs"),/#ifdef RIVETS\nvarying vec4 vRest;\n\$\{RIVETS\}\n#endif/,"nor are they compiled there");assert.match(read("src/aircraft.mjs"),/restPlaces:rest,rivets:tier==="high"/);
  assert.match(read("src/aircraft.mjs"),/if\(id==="high"\)material\.defines\.RIVETS=1;else delete material\.defines\.RIVETS;material\.needsUpdate=true;/,"nor after a visit to the highest quality");
  assert.ok(RIVET.to<=.05&&RIVET.from<RIVET.to&&RIVET.to<BODY.beside[1]/2,"gone before two rows share a pixel");
});
test("rows and film on the wing are as strong as the maintainer chose them, the rings of an inlet fainter from afar",()=>{
  // Jump of the picture against the skin without any of this: at most 1.10 in every view but the wing from two metres away, where 1.24 is accepted:
  // chosen from pictures of both on 2026-12-28. Whoever changes these numbers has to measure again.
  assert.deepEqual([RIVET.tone,RIVET.soil,RIVET.from,RIVET.to],[.34,.085,.016,.05]);assert.deepEqual([FILM.lines,FILM.tone,FILM.from,FILM.to],[21,.13,.010,.035]);
  assert.ok(LIP_FAR.from>=.004&&LIP_FAR.less<.5,"heads of an inlet are not touched where they can be told apart");
});
test("rivets and film travel with flaps and doors: their place is that of the part at rest",()=>{
  const material=read("src/outside-material.mjs");
  assert.match(material,/vRest=vec4\(transformed\*rest\.w\+rest\.xyz,normalize\(objectNormal\)\.y\)/);assert.match(material,/rivets\(riveted,vRest\.xyz,vRest\.w,step_\)/);
  // The texture is filled where a part gets its first matrix, that of the file, and nowhere else.
  assert.equal(read("src/aircraft.mjs").match(/image\.data\.set\(\[\.\.\.mesh\.matrixWorld\.elements\.slice\(12,15\),scale\]/g).length,1);
  assert.ok(AIRCRAFT_PARTS.length<250,"every part has its pixel, see MOST");
});
test("a clean aircraft of a few years: marks stay faint, and lie where dirt gathers",()=>{
  const worn=(object,p,n)=>{const out=[166,171,176],t=patch(object,p,n);wear(t,p,n,out);return (513-out[0]-out[1]-out[2])/3;},mean=(object,x0,x1,y,z0,z1,n)=>{let s=0,most=0,k=0;for(let i=0;i<40;i++)for(let j=0;j<40;j++){const w=worn(object,[x0+(x1-x0)*i/39,y,z0+(z1-z0)*j/39],n);s+=w;k++;most=Math.max(most,w);}return {mean:s/k,most};};
  const front=mean("Wings",13.2,13.4,-.5,7.5,8.5,[0,1,0]),rear=mean("SpoilerL3",15.95,16.4,-.5,7.5,8.5,[0,1,0]),side=mean("Fuselage",18,24,.9,1.9,1.9,[0,.4,.9]),belly=mean("Fuselage",17,23,-2.1,-.4,.4,[0,-1,0]);
  assert.ok(rear.mean>front.mean+3,`wing ${front.mean} to ${rear.mean}`);assert.ok(belly.mean>side.mean+4,`fuselage ${side.mean}, belly ${belly.mean}`);
  for(const [name,{mean,most}] of Object.entries({front,rear,side,belly}))assert.ok(mean<26&&most<70,name+" "+mean+" "+most);
});
