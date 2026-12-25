// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createHash} from "node:crypto";
import {AIRCRAFT_PARTS,partOfObject,writePartPose,FLAPS_FULL,SLATS_FULL} from "../src/aircraft-parts.mjs";
import {createMotion,lampLevels,BLUR} from "../src/aircraft-logic.mjs";
import {modelInputs} from "../scripts/aircraft/inputs.mjs";
import {LAMPS} from "../src/aircraft-lamps.mjs";
import {nameOfFixed} from "../src/aircraft-names.mjs";
import {DOOR_IDS} from "../src/doors-logic.mjs";
import {exteriorLighting} from "../src/exterior-lights-logic.mjs";
import {SPOILERS} from "../src/flight-controls-logic.mjs";
import {initialState} from "../src/sim.mjs";
import {OPENINGS} from "../scripts/aircraft/openings.mjs";
import {unpackGlb} from "../src/ktx2-logic.mjs";

const file=name=>fs.readFileSync(new URL("../public/assets/"+name,import.meta.url)),sha=b=>createHash("sha256").update(b).digest("hex");
const meta=JSON.parse(file("aircraft/aircraft.json")),glb=file("aircraft/aircraft.glb");
const equipment=file("aircraft/equipment.glb"); // what lies under covers, fetched when one opens
const listOf=async glb=>{const plain=Buffer.from((await unpackGlb(new Uint8Array(glb))).buffer);return JSON.parse(plain.subarray(20,20+plain.readUInt32LE(12)).toString("utf8"));};
const gltf=await listOf(glb),later=await listOf(equipment);
const node=(id,from=gltf)=>from.nodes.find(n=>n.name===id);
const state=change=>{const s=initialState();change?.(s);return s;};
const part=id=>AIRCRAFT_PARTS.find(p=>p.id===id);
const STILL={fan:[0,0],disc:[0,0],blur:[0,0],wiper:[0,0]};
const pose=(id,s,motion=STILL)=>writePartPose(part(id),s,motion,{});

test("the model is the audited one and was built from the audited source",()=>{
  assert.equal(meta.sourceSha256,sha(file("a320/flightgear-source.tar.gz")),"run scripts/build-aircraft.mjs again");
  assert.equal(meta.sha256,sha(glb));assert.equal(meta.bytes,glb.length);
  assert.equal(meta.equipment.sha256,sha(equipment));assert.equal(meta.equipment.bytes,equipment.length);
  assert.ok(!meta.stats.draft,"a draft must not be published");
  assert.equal(meta.inputs,modelInputs(),"the scripts or the table of parts changed: run scripts/build-aircraft.mjs again");
});
test("every movable part is in the model, with the hinge of the table",()=>{
  const ids=waits=>AIRCRAFT_PARTS.filter(p=>!!p.later===waits).map(p=>p.id).sort();
  assert.deepEqual(meta.parts,ids(false),"run scripts/build-aircraft.mjs again");assert.deepEqual(meta.equipment.parts,ids(true),"run scripts/build-aircraft.mjs again");
  assert.deepEqual(later.nodes.map(n=>n.name).sort(),ids(true));
  for(const p of AIRCRAFT_PARTS){
    const n=node(p.id,p.later?later:gltf);assert.ok(n,p.id);
    n.translation.forEach((x,i)=>assert.ok(Math.abs(x-p.pivot[i])<1e-6,p.id+" has another hinge in the model: build again"));
    assert.ok(Math.abs(Math.hypot(...p.axis)-1)<1e-9,p.id);assert.ok(p.name&&p.text,p.id);
    assert.equal(partOfObject(p.id),p);
  }
  assert.equal(new Set(AIRCRAFT_PARTS.map(p=>p.id)).size,AIRCRAFT_PARTS.length);
});
test("the model stays within its budget",()=>{
  // With everything under the covers fetched as well, although that is on the GPU only once somebody has opened one.
  const {textureBytes}=meta.stats,both=name=>meta.stats[name]+meta.equipment.stats[name];
  assert.ok(glb.length<=4e6,"download "+glb.length);assert.ok(glb.length+equipment.length<=4e6);
  assert.ok(both("triangles")<=2e5);assert.ok(textureBytes+both("geometryBytes")<=28e6,"GPU "+(textureBytes+both("geometryBytes")));
  // One draw per material, plus lamp glare and pools of light.
  assert.ok(gltf.materials.length+2<=55);
  assert.ok(!later.images?.length&&later.materials.every(m=>gltf.materials.some(n=>n.name===m.name)),"the equipment uses the pictures of the aircraft");
});
test("the skin still meets the frame of every opening, and no seal lies on it",()=>{
  // Measured by the build on the triangles, millimetres: a skin bent alone stands up to 13 mm off the frames.
  assert.deepEqual(Object.keys(meta.joints.gaps),OPENINGS);
  for(const [id,gap] of Object.entries(meta.joints.gaps))assert.ok(gap<=1,id+": "+gap+" mm");
  assert.equal(meta.joints.seals,0,"a seal stands out by "+meta.joints.seals+" mm");
});
test("with the gear up its doors are as bright as the skin around them",()=>{
  // The picture shows them as they hang open on the ground, up to 1.8 times as bright; this is the second value they carry.
  assert.deepEqual(Object.keys(meta.shutDoors).sort(),["MLGWingDoorL1","MLGWingDoorL2","MLGWingDoorR1","MLGWingDoorR2","NLGAftDoorL","NLGAftDoorR"]);
  for(const [id,[door,skin]] of Object.entries(meta.shutDoors))assert.ok(door/skin>.8&&door/skin<1.25,id+": "+door+" beside "+skin);
});
test("neither the model nor its files name an airline, a registration or a brand",()=>{
  const words=/N680AW|SE-ROJ|scandinavian|\bSAS\b|eva ?air|china ?airlines|starlux|tigerair|mandarin|uni ?air|lufthansa|easyjet|mobil|skydrol/i;
  assert.doesNotMatch(JSON.stringify([gltf,later,meta])+fs.readdirSync(new URL("../public/assets/aircraft/",import.meta.url)).join(),words);
  for(const p of AIRCRAFT_PARTS)assert.doesNotMatch(p.name+p.text,words);
});
test("each fixed object of the model has a name and an explanation",()=>{
  const point={x:15,y:0,z:3};
  for(const list of Object.values(meta.ranges)){
    let next=0;
    for(const {object,start,count} of list){
      assert.equal(start,next,object);next=start+count;
      const {name,text}=nameOfFixed(object,point);
      assert.ok(name&&text&&name!=="機體",object+" has no name of its own");
    }
  }
  assert.match(partOfObject("Radome").name,/雷達罩/);
  assert.match(nameOfFixed("Wings",{x:16,y:-.5,z:-8}).name,/右機翼/);
});
test("poses follow the actual position, never the lever",()=>{
  const selected=state(s=>{s.flapLever=4;s.speedBrakeLever=1;});
  for(const id of ["FlapL1","FlapR2","SlatL1","SpoilerL3"]){const p=pose(id,selected);assert.equal(Math.abs(p.angle)+Math.abs(p.x)+Math.abs(p.y),0,id);}
  const out=state(s=>{s.flaps=FLAPS_FULL;s.slats=SLATS_FULL;s.spoilers=SPOILERS.map(p=>p.speedBrake);});
  assert.equal(pose("FlapL1",out).angle,-pose("FlapR1",out).angle);assert.ok(pose("FlapL1",out).x>.2&&pose("FlapL1",out).y<0);
  assert.equal(Math.abs(pose("SlatR2",out).angle),SLATS_FULL);
  assert.equal(pose("SpoilerL3",out).angle,40);assert.equal(pose("SpoilerL1",out).angle,0);
  const half=state(s=>{s.flapLever=4;s.flaps=9.1;s.slats=12.4;});
  assert.ok(Math.abs(Math.abs(pose("FlapL2",half).angle)-9.1)<1e-9);
});
test("each door of the simulator moves something outside",()=>{
  for(const door of DOOR_IDS){
    const moved=AIRCRAFT_PARTS.filter(p=>p.door===door).filter(p=>{const q=writePartPose(p,state(s=>{s.doors[door]=1;}),STILL,{});return Math.abs(q.angle)+Math.abs(q.x)+Math.abs(q.z)>0;});
    assert.ok(moved.length,door);
  }
});
test("drawn motion follows the state a quarter of a second behind and never runs ahead",()=>{
  const m=createMotion(),i=m.parts.indexOf(part("FlapL1"));
  m.setState(state());m.update(.016);assert.equal(m.update(.016),false,"a parked aircraft needs no new pictures");
  m.setState(state(s=>{s.flaps=.3;}));let last=0;
  for(let t=0;t<.4;t+=.016){m.update(.016);const a=Math.abs(m.poses[i].angle);assert.ok(a>=last-1e-9&&a<=.3+1e-9);last=a;}
  assert.ok(Math.abs(last-.3)<1e-9);assert.equal(m.moving,false);assert.equal(m.update(.016),false);
});
test("a lamp that follows a switch takes its time and turns back from where it is",()=>{
  const m=createMotion(),i=m.parts.indexOf(part("LightWingL")),out=state(s=>{s.exteriorLights.landing[0]=1;});
  m.setState(state());m.update(.1);m.setState(out);m.update(.5);
  const middle=m.poses[i].angle;assert.ok(middle>0&&middle<45);
  m.setState(state());m.update(.001);assert.ok(Math.abs(m.poses[i].angle-middle)<2);
  for(let k=0;k<60;k++)m.update(.1);assert.equal(m.poses[i].angle,0);
});
test("fans turn with N1 and change to the blurred disc; calm mode keeps still",()=>{
  const turning=state(s=>{s.engines[0].n1=20;}),slow=state(s=>{s.engines[0].n1=1;});
  const m=createMotion();m.setState(slow);assert.equal(m.update(.02),true);
  assert.ok(m.visible(part("FanLEAPL"))&&!m.visible(part("FanSpinningLEAPL")));
  assert.notEqual(m.poses[m.parts.indexOf(part("FanLEAPL"))].angle,0);assert.equal(Math.abs(m.poses[m.parts.indexOf(part("FanLEAPR"))].angle),0);
  m.setState(turning);for(let i=0;i<20;i++)m.update(.02);
  assert.ok(!m.visible(part("FanLEAPL"))&&m.visible(part("FanSpinningLEAPL"))&&m.visible(part("FanLEAPR")));
  const calm=createMotion({calm:true});calm.setState(turning);calm.update(.3);assert.equal(calm.update(.02),false);
});
test("a fan turns at the published speed: 3856 rpm at 100 % N1",()=>{
  const m=createMotion(),i=m.parts.indexOf(part("FanLEAPL"));m.setState(state(s=>{s.engines[0].n1=2;}));m.update(.001);
  const from=m.poses[i].angle;m.update(.1);assert.ok(Math.abs(Math.abs(m.poses[i].angle-from)-.02*3856/60*360*.1)<1e-6);
});
test("the blurred disc comes forward through the blades, so neither appears nor disappears at once",()=>{
  const m=createMotion(),disc=part("FanSpinningLEAPL"),blades=part("FanLEAPL"),i=m.parts.indexOf(disc),at=n1=>{m.setState(state(s=>{s.engines[0].n1=n1;}));for(let k=0;k<20;k++)m.update(.02);return m.poses[i].x;};
  assert.ok(at(BLUR[0]-.1)>.3&&!m.visible(disc));const middle=at((BLUR[0]+BLUR[1])/2);
  assert.ok(middle>.1&&middle<.3&&m.visible(disc)&&m.visible(blades));assert.equal(Math.abs(at(BLUR[1])),0);assert.equal(m.visible(blades),false);
});
test("every door and number of the state is followed",()=>{
  const m=createMotion();m.setState(state());m.update(.3);
  m.setState(state(s=>{for(const id of DOOR_IDS)s.doors[id]=1;s.spoilers=[1,2,3,4,5];}));for(let k=0;k<20;k++)m.update(.02);
  for(const id of DOOR_IDS)assert.ok(m.parts.some((p,i)=>p.door===id&&Math.abs(m.poses[i].angle)+Math.abs(m.poses[i].x)+Math.abs(m.poses[i].z)>0),id);
  assert.deepEqual([1,2,3,4,5].map(n=>m.poses[m.parts.indexOf(part("SpoilerR"+n))].angle),[1,2,3,4,5]);
});
test("a wiper finishes its sweep after it is switched off",()=>{
  const on=state(s=>{s.batteries=[true,true];s.wipers=[1,0];}),off=state(s=>{s.batteries=[true,true];}),m=createMotion(),i=m.parts.indexOf(part("WindshildWiperL"));
  m.setState(on);m.update(.4);assert.ok(Math.abs(m.poses[i].angle)>10);
  m.setState(off);let n=0;while(m.update(.05)&&n<200)n++;
  assert.ok(n<60);assert.ok(Math.abs(m.poses[i].angle)<1e-9);
});
test("lamps show what really shines: nothing without power, beacon and strobe flash",()=>{
  const all=s=>{s.exteriorLights={navLogo:1,strobe:2,wing:true,landing:[2,2],nose:2,turnoff:true};s.beacon=true;};
  const levels=(s,t,calm=false)=>Object.fromEntries([...lampLevels(exteriorLighting(s),{cabin:false,cockpit:false,calm},t,new Float32Array(LAMPS.length))].map((x,i)=>[LAMPS[i],x]));
  const dark=levels(state(s=>{s.batteries=[false,false];s.externalPower=false;all(s);}),.05);
  assert.ok(Object.values(dark).every(x=>x===0));
  const lit=state(s=>{s.batteries=[true,true];s.externalConnected=s.externalPower=true;all(s);});
  assert.equal(levels(lit,.05).beaconTop,1);assert.equal(levels(lit,.3).beaconTop,0);assert.equal(levels(lit,.3,true).beaconTop,1);
  assert.ok(levels(lit,.3).navRed&&levels(lit,.3).landingLeft&&levels(lit,.3).taxi===1&&levels(lit,.3).takeoff===1);
  const taxi=levels(state(s=>{s.batteries=[true,true];s.externalConnected=s.externalPower=true;all(s);s.exteriorLights.nose=1;}),.3);assert.ok(taxi.taxi===1&&taxi.takeoff===0,"TAXI lights one of the two");
  const flashes=Array.from({length:6000},(_,i)=>levels(lit,i/100).beaconTop).filter((x,i,a)=>x&&!a[i-1]).length;
  assert.ok(flashes>=40&&flashes<=100,"flashes a minute: "+flashes);
});
