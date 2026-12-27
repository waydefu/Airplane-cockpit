// SPDX-License-Identifier: GPL-2.0-only
// The shadow of the floodlights on the ground at night, and the soft shade where something stands on it.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {CLOUDY,CONTACTS,SPOT,contactShade,writeContacts} from "../src/outside-contact-logic.mjs";
import {FLOOD_SHADOW,WEATHERS,cloudShade,floodShadow,lampsOnGround} from "../src/environment-logic.mjs";
import {CHOCKS,CONES,VEHICLES,VEHICLE_IDS,placeVehicle} from "../src/ground-layout.mjs";
import {initialState} from "../src/sim.mjs";
import {poseMatrix,poseOf} from "../src/pose-logic.mjs";

/** The strength of the lamps on the ground, as relight() in environment.mjs has it. .043 to .085: how bright the sky lights the ground in the picture from night to dusk, as measured in a browser. */
const lampOnGround=(hours,low=0)=>Math.max(lampsOnGround(hours,.07),low*.35);

test("by day the lamps throw no shadow, not even in rain or fog when they are lit",()=>{
  for(let hours=6.5;hours<=17.5;hours+=.25)for(const low of [0,.4,.55])assert.equal(floodShadow(lampOnGround(hours,low)),0,hours+" h");
  assert.equal(floodShadow(lampOnGround(21)),1);
});
test("in the shadow of the nearest mast the others still light the ground",()=>{
  assert.ok(FLOOD_SHADOW.nearest>=.5&&FLOOD_SHADOW.nearest<=.7);
  // It comes with the evening, not at once when the shadow map changes from the sun to the mast.
  let last=0;for(let hours=17;hours<=21;hours+=1/60){const now=floodShadow(lampOnGround(hours));assert.ok(now>=last&&now-last<.1);last=now;}
});
test("the shader dims only the floodlit picture, with one reading of the map on small phones and five on others",()=>{
  const shader=fs.readFileSync(new URL("../src/environment-outside.mjs",import.meta.url),"utf8"); // it needs three.js, which is not here
  assert.match(shader,/;n\*=lampReaches\(vPos\);/);assert.doesNotMatch(shader,/l\.rgb\*=[^;]*lampReaches/);
  const [,few,many]=/float lampReaches[^]*?if\(lampFine<\.5\)([^;]*);\s*else\{([^}]*)\}/.exec(shader),reads=text=>text.split("texture(shadowMap").length-1;
  assert.equal(reads(few),1);assert.equal(reads(many),5);
});
test("on both sides of the edge between the picture of the ground and the pavement the same share of the floodlight is left",()=>{
  const read=name=>fs.readFileSync(new URL("../src/"+name,import.meta.url),"utf8"),pavement=read("pavement.mjs");
  assert.match(pavement,/#ifdef OUTSIDE\s+flood\*=lampReaches\(vPos\);[^\n]*\n\s*#endif\s+vec3 light=levelLight\(vPos\.xz\)\+flood;/);
  assert.match(pavement,/\$\{LIVE_SHADOW\}/);assert.doesNotMatch(pavement,/float lampReaches/,"one function for both, not a copy");
  // Both materials get what it reads, the number of readings included.
  assert.match(pavement,/\.\.\.outsideGroundUniforms\(shared\)/);assert.match(read("environment-outside.mjs"),/return \{shadowMap,shadowMatrix,shadowTexel,shadowFromLamp,lampFine,shine,shineMap\}/);
});
test("the floodlight falls to nothing with the distance, by one function on both sides of that edge, without a reading more",()=>{
  const read=name=>fs.readFileSync(new URL("../"+name,import.meta.url),"utf8"),outside=read("src/environment-outside.mjs"),ground=read("src/environment-shaders.mjs"),pavement=read("src/pavement.mjs");
  const [,light]=/export const FLOOD_LIGHT=\/\*glsl\*\/`([^]*?)`;/.exec(outside);
  assert.doesNotMatch(light,/texture/);assert.match(light,/near\+=1\.-smoothstep\(0\.,/);assert.match(light,/\*\(1\.-smoothstep\(200\.,400\.,front\)\)/);
  for(const text of [ground,pavement]){assert.match(text,/\$\{FLOOD_LIGHT\}/);assert.doesNotMatch(text,/vec3 floodLight/,"one function for both, not a copy");}
  // The picture is lit by 1.6*uLamp, the pavement by uLamp: the same light at the edge.
  assert.match(ground,/n=mix\(texture2D\(uNight,vUv\)\.rgb,floodLight\(vPos\.xz\)\/1\.6,toPavement\(vPos\.xz,uReach\)\)/);assert.match(ground,/n\*\(1\.6\*uLamp\)/);
  assert.match(pavement,/vec3 flood=floodLight\(vPos\.xz\)\*uLamp;/);assert.doesNotMatch(pavement,/uLamp\*vApron/);
  // The masts stand where the model of the airport has them.
  const masts=/^export const MASTS=.*$/m.exec(read("scripts/build-terrain.mjs"))[0],near=/NEAR_MASTS=\[(.*?)\]\.map/.exec(outside)[1].match(/\[[\d.,]+\]/g);
  assert.equal(near.length,5);for(const mast of near)assert.ok(masts.includes(mast),mast);
});

const parked=initialState(),still={toScene:{elements:poseMatrix(poseOf(parked.motion),new Float64Array(16))}};
const places=VEHICLE_IDS.map(id=>placeVehicle(id,undefined,{}));
const write=(state=parked,ship=still,vehicles=places)=>{const out=new Float32Array(CONTACTS*SPOT);writeContacts(out,{state,ship,boxes:vehicles?.map(place=>({place}))});
  return Array.from({length:CONTACTS},(_,i)=>[...out.subarray(i*SPOT,(i+1)*SPOT)]).filter(s=>s[6]>0).map(([x,z,heading,half,side,soft,strength])=>({x,z,heading,half,side,soft,strength}));};
const at=(list,x,z,most=.12)=>list.some(s=>Math.hypot(s.x-x,s.z-z)<most);

test("what stands on the ground has a soft shade where it touches it",()=>{
  const list=write();
  for(const [x,z] of [[2.74,.25],[2.74,-.25],[15.38,3.34],[15.38,4.27],[15.38,-3.34],[15.38,-4.27]])assert.ok(at(list,x,z),"tyre "+[x,z]);
  for(const c of CHOCKS)assert.ok(at(list,c.x,c.z),"chock");
  for(const [x,z] of CONES)assert.ok(at(list,x,z),"cone "+[x,z]);
  const v=places[VEHICLE_IDS.indexOf("stairs")],turn=v.heading*Math.PI/180;
  for(const [x,z] of [[3.1,1.15],[3.1,-1.15],[-2.6,1.15],[-2.6,-1.15]])assert.ok(at(list,v.x+x*Math.cos(turn)-z*Math.sin(turn),v.z+x*Math.sin(turn)+z*Math.cos(turn)),"foot of the stairs");
  assert.ok(list.every(s=>s.strength<=.601&&s.soft>=.05),"never black, never a hard edge");
});
test("under clouds the soft shade shows by day as well, in the sun it leaves that to the shadow",()=>{
  for(const w of ["cloudy","rain","fog"])assert.ok(contactShade(0,cloudShade(WEATHERS[w].overcast,60))>.75,w);
  for(const w of ["clear","few","scattered","broken"])assert.equal(contactShade(0,cloudShade(WEATHERS[w].overcast,60)),0,w);
  assert.equal(cloudShade(1,-5),0,"at night the lamps rule");for(const night of [0,.5,1])assert.equal(contactShade(night,0),floodShadow(night),"night stays as it was");
  let last=0;for(let el=-5;el<=60;el+=.25){const now=cloudShade(.75,el);assert.ok(now>=last&&now-last<.05);last=now;}
  assert.ok(.6*CLOUDY.shade<=.85,"the strongest place is never black");
  // Below people and vehicles it is wider and deeper then, but never black.
  assert.ok(CLOUDY.wider>.2&&CLOUDY.wider<.6);assert.ok(.62+CLOUDY.deeper<=.85);
  assert.match(fs.readFileSync(new URL("../src/ground-lines.mjs",import.meta.url),"utf8"),/CLOUDY\.wider[^]*CLOUDY\.deeper/);
});
test("the shade goes with what throws it",()=>{
  const cones=list=>CONES.filter(([x,z])=>at(list,x,z)).length,chocks=list=>CHOCKS.filter(c=>at(list,c.x,c.z)).length;
  const cleared={...parked,ground:{...parked.ground,startClearance:true}};assert.ok(cones(write(cleared))<CONES.length&&cones(write(cleared))>0);
  const away={...parked,departure:{...parked.departure,stage:"pushback",chocks:false}};assert.equal(cones(write(away)),0);assert.equal(chocks(write(away)),0);
  const pose={...poseOf(parked.motion),u:parked.motion.u+300},rolled={toScene:{elements:poseMatrix(pose,new Float64Array(16))}},list=write(away,rolled);
  assert.ok(!at(list,2.74,.25,1));assert.ok(list.length>=6);
  const up={toScene:{elements:poseMatrix({...pose,height:3},new Float64Array(16))}};
  assert.ok(write(away,up).length<list.length-5,"no shade of tyres in the air");assert.ok(!write(away,{toScene:{elements:poseMatrix({...pose,height:40},new Float64Array(16))}}).some(s=>s.half>6),"nor of the belly high above");
  assert.equal(chocks(write(parked,still,null)),0,"before the crew has arrived there is nothing of it");
});
