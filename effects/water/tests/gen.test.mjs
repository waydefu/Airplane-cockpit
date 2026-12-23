// SPDX-License-Identifier: GPL-2.0-only
import test from 'node:test';import assert from 'node:assert/strict';
import * as g from '../src/city/gen.mjs';import {PLANES,BLOB} from '../src/city/data.mjs';import {towerMesh,CREDITS} from '../src/city/city.mjs';import {planesOf} from '../src/lib/cull.mjs';import {camera} from '../src/lib/camera.mjs';
const p=await g.unpack(PLANES,BLOB),land=await g.makeLand(p),streets=g.makeStreets(p,land),paths=g.makePaths(streets,land);
test('ground: airport flat at zero, hills north, river at the right places',()=>{
  assert.ok(Math.abs(land.ground(0,0))<.01);assert.ok(Math.abs(land.ground(...g.fromRunway(-1300,-300)))<1);
  let top=0;for(let x=-3000;x<3000;x+=80)for(let z=-15000;z<-8000;z+=80)top=Math.max(top,land.ground(x,z));assert.ok(top>850&&top<1200,'highest '+top);
  let wet=0;for(let z=-1700;z<-500;z+=20)wet+=land.water(0,z);assert.ok(wet>2,'Keelung river north of the runway');assert.equal(land.water(0,0),0);
});
test('streets: real ones, no street on the runway, lamps counted',()=>{
  const real=streets.filter(s=>s.real);assert.ok(real.length>18600);assert.ok(real.reduce((a,s)=>a+s.lamps,0)>138000);
  const on=streets.filter(s=>{for(let i=0;i<s.pts.length;i+=2){const [a,b]=g.toRunway(s.pts[i],s.pts[i+1]);if(Math.abs(a+60)<1300&&Math.abs(b+300)<40)return true;}return false;});assert.equal(on.length,0);
});
test('runway frame and back',()=>{const [x,z]=g.fromRunway(123,-45),[a,b]=g.toRunway(x,z);assert.ok(Math.hypot(a-123,b+45)<1e-9);});
test('buildings: asked number, none on runway or taxiways, tiles cover all, same every time',async()=>{
  const o={count:8000,clutter:2000},b=await g.makeBuildings(p,land,streets,o),c=await g.makeBuildings(p,land,streets,o);assert.deepEqual(new Uint8Array(b.data),new Uint8Array(c.data));
  assert.equal(b.groups.flat().reduce((a,t)=>a+t.count,0),b.count);const I=new Int16Array(b.data);
  for(let i=0;i<b.count;i++){const [u,v]=g.toRunway(I[i*8]/2,I[i*8+1]/2);assert.ok(!(Math.abs(u+60)<1330&&v>-400&&v<(Math.abs(u+20)<550?90:-155)),`box ${i} at ${u|0},${v|0}`);}
});
test('cars stay inside their path; nothing uploaded beyond the texture',()=>{const c=g.makeCars(streets,500);for(let i=0;i<500;i++)assert.ok(c.data[i*5]+c.data[i*5+1]<=paths.width*paths.rows);});
test('without data the town is made up, not empty',async()=>{const l=await g.makeLand(null),s=g.makeStreets(null,l);assert.ok(s.length>500,'streets '+s.length);const q=g.makePaths(s,l);assert.ok(q.count>0);const b=await g.makeBuildings(null,l,s,{count:3000,clutter:0});assert.ok(b.count>2500);});
test('view planes: ahead is seen, behind is not',()=>{const c=camera({x:0,y:300,z:0,heading:0},{yaw:0,pitch:0,fov:50},2),F=planesOf(c.viewProjection),inside=q=>F.every(f=>f[0]*q[0]+f[1]*q[1]+f[2]*q[2]+f[3]>0);assert.ok(inside([0,300,-3000]));assert.ok(!inside([0,300,3000]));});
test('landmark: finite, 508 m, credits complete',()=>{const m=towerMesh();assert.ok(m.every(Number.isFinite));let h=0;for(let i=1;i<m.length;i+=8)h=Math.max(h,m[i]);assert.equal(h,508);assert.ok(/128270/.test(CREDITS[0])&&/151936/.test(CREDITS[0])&&/178729/.test(CREDITS[0])&&/WorldCover/.test(CREDITS[1]));});
test('every exported name is one the one-file builder finds',async()=>{const fs=await import('node:fs');for(const f of ['gen','shaders','data','city']){const u=new URL('../src/city/'+f+'.mjs',import.meta.url),found=[...fs.readFileSync(u,'utf8').matchAll(/^export (?:async function|function|const|class) (\w+)/gm)].map(m=>m[1]).sort(),real=Object.keys(await import(u)).filter(k=>k!=='default').sort();assert.deepEqual(found,real,f);}});
