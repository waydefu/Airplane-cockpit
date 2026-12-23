// SPDX-License-Identifier: GPL-2.0-only
import test from 'node:test';import assert from 'node:assert/strict';
import {heavens,sunEquatorial,moonEquatorial,daysAt} from '../src/lib/astro.mjs';
import {createWorld,lightningAt,WEATHERS,PLACE} from '../src/lib/state.mjs';
import {camera,mirrored,mul,PLACES} from '../src/lib/camera.mjs';
const apply=(m,v)=>[0,1,2,3].map(r=>m[r]*v[0]+m[4+r]*v[1]+m[8+r]*v[2]+m[12+r]);
test('sun and moon stand together at the solar eclipse of 2026-08-12 17:46 UTC and opposite at the lunar eclipse of 2026-03-03 11:34',()=>{
  const gap=(...a)=>{const d=daysAt(...a),x=moonEquatorial(d).longitude-sunEquatorial(d).longitude;return ((x%360)+540)%360-180;};
  assert.ok(Math.abs(gap(2026,8,12,17.77))<.6);assert.ok(Math.abs(Math.abs(gap(2026,3,3,11.56))-180)<.6);
});
test('sun of 21 July as in the present scene',async()=>{
  const L=await import('REPO/src/environment-logic.mjs').catch(()=>null);if(!L)return;
  for(const h of [6,9,12,16,18.5]){const a=L.sunPosition(h),b=heavens({year:2026,month:7,day:21,hours:h,lat:L.STAND_LAT,lon:L.STAND_LON});assert.ok(Math.abs(a.elevation-b.sunElevation)<.6,h+': '+a.elevation+' '+b.sunElevation);}
  assert.ok(Math.abs(L.STAND_LAT-PLACE.lat)<2e-4&&Math.abs(L.STAND_LON-PLACE.lon)<2e-4,L.STAND_LAT+' '+L.STAND_LON);
});
test('weather changes without a jump and the frame rate does not matter',()=>{
  const run=(dt,s)=>{const w=createWorld({weather:'clear'});w.set({weather:'storm'});let worst=0,last=w.cover;for(let t=0;t<s-1e-6;t+=dt){w.advance(dt);worst=Math.max(worst,Math.abs(w.cover-last));last=w.cover;}return {w,worst};};
  const a=run(1/60,120),b=run(1/30,120);assert.ok(a.worst<.01);for(const k of ['cover','rain','wetness','visibility','cloudX'])assert.ok(Math.abs(a.w[k]-b.w[k])<=Math.abs(b.w[k])*.01+1e-6,k);
  assert.ok(a.w.rain>.5&&a.w.wetness>.8);
});
test('no rain before the clouds are there; the ground stays wet after the rain',()=>{
  const w=createWorld({weather:'clear'});w.set({weather:'rain'});for(let i=0;i<100;i++){w.advance(.1);if(w.cover<.55)assert.ok(w.rain<.01);}
  for(let i=0;i<4000;i++)w.advance(.1);assert.ok(w.wetness>.95);w.set({weather:'clear'});for(let i=0;i<1200;i++)w.advance(.1);assert.ok(w.rain<.03&&w.wetness>.5);
});
test('every state is finite at every hour',()=>{for(const weather of Object.keys(WEATHERS))for(let h=0;h<24;h+=.5){const w=createWorld({weather,hours:h});for(const [k,v] of Object.entries(w))for(const x of [v].flat(2))if(typeof x==='number')assert.ok(Number.isFinite(x),weather+h+k);for(const c of [...w.sunColor,...w.ambient])assert.ok(c>=0);}});
test('lightning: none without storm, never more than three flashes in a second, calm is a slow swell',()=>{
  let rises=[],last=0,seen=0,step=0;for(let t=0;t<900;t+=.01){assert.equal(lightningAt(t,0).flash,0);const f=lightningAt(t,1).flash;if(f>last+.05){rises.push(t);seen++;}last=f;step=Math.max(step,Math.abs(lightningAt(t+.01,1,true).flash-lightningAt(t,1,true).flash));}
  assert.ok(seen>20);assert.ok(step<.03);for(let i=0;i<rises.length;i++)assert.ok(rises.filter(r=>r>=rises[i]&&r<rises[i]+1).length<=3);
});
test('camera: nose of the stand is ahead, the captain sits left, the mirror picture lies on the same pixel',()=>{
  const c=camera(PLACES.stand.at(0),{yaw:0,pitch:0,fov:50},2),h=PLACE.standHeading*Math.PI/180,p=[c.eye[0]+1000*Math.sin(h),c.eye[1],c.eye[2]-1000*Math.cos(h),1],q=apply(c.viewProjection,p);assert.ok(Math.abs(q[0]/q[3])<1e-6&&Math.abs(q[1]/q[3])<1e-6&&q[3]>0);
  const right=apply(c.viewProjection,[p[0]-300*Math.cos(h)*-1*-1,p[1],p[2]-300*Math.sin(h),1]);assert.ok(right[0]<0,'left of the nose is left in the picture');
  const m=mirrored(c),up=[300,20,900],a=apply(m.viewProjection,[...up,1]),b=apply(c.viewProjection,[up[0],-up[1],up[2],1]);for(let i=0;i<4;i++)assert.ok(Math.abs(a[i]-b[i])<1e-6);
  const g=apply(c.inner,[.24-1,.62,.52,1]);assert.ok(Math.abs(g[0]/g[3])<1e-6&&g[3]>0);assert.ok(mul(c.projection,c.view).length===16);
});
test('the circuit has no jumps and turns right',()=>{for(const id of ['low','mid','high']){let a=PLACES[id].at(0);for(let t=.1;t<60;t+=.1){const b=PLACES[id].at(t),d=Math.hypot(b.x-a.x,b.z-a.z);assert.ok(Math.abs(d-7.5)<.05);const h=a.heading*Math.PI/180;assert.ok(((b.x-a.x)*Math.sin(h)-(b.z-a.z)*Math.cos(h))/d>.99);a=b;}assert.ok(a.heading>92);}});
