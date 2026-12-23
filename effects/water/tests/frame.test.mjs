// SPDX-License-Identifier: GPL-2.0-only
// The whole frame with every sample against a GL that only pretends: JavaScript errors, shader compile errors, things not freed.
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {spawnSync} from 'node:child_process';
import {fake} from './fake-gl.mjs';import {createFrame} from '../src/lib/frame.mjs';import city from '../src/city/city.mjs';import sky from '../src/sky/sky.mjs';import cards from '../src/sky/sky-cheap.mjs';import {weather} from '../src/weather/weather.mjs';import {OLD,NEW,CHANGES,FURTHER} from '../src/lib/tune.mjs';
globalThis.requestAnimationFrame??=f=>setTimeout(()=>f(performance.now()));
const have=spawnSync('glslangValidator',['-v']).status===0;
test('all samples together and alone, every weather, no exception, everything freed, every shader compiles',{timeout:170000},async()=>{
  const f=fake(),bad=[],frame=await createFrame({canvas:{width:320,height:144,getContext:()=>f.gl},onProblem:(...a)=>bad.push(a.map(x=>x?.stack||x).join(' '))}),W=weather();
  frame.setCockpit(true);frame.render(1/60);const c=frame.bytes().cockpit;assert.ok(c.texture>137e6&&c.texture<142e6,String(c.texture));assert.equal(frame.counters.calls>=39,true);assert.ok(Math.abs(frame.counters.triangles-316000)<15000,String(frame.counters.triangles));frame.set(NEW);frame.render(1/60,2);frame.rest();await frame.use([]);frame.set(OLD);const before={...f.alive};
  for(const [level,amount] of [['normal',.25],['ultra',1]]){
    const ids=await frame.use([city,sky,W].map(kind=>({kind,level,amount})));assert.deepEqual(ids,['city','sky','weather']);
    for(const show of [null,['city'],['sky'],['weather'],['city','weather']])for(const w of ['clear','rain','storm','fog']){frame.show(show);frame.world.set({weather:w,hours:20,settle:true});frame.place.id=w==='clear'?'mid':w==='fog'?'high':'stand';for(const t of [OLD,NEW]){frame.set(t);frame.render(1/60);frame.render(1/60);}}
    frame.split=.5;frame.render(1/60);frame.split=null;for(const c of [...CHANGES,...FURTHER]){frame.set({...OLD,...c.set});frame.render(1/60,2);}frame.set(OLD);
    frame.show(null);frame.burst(2);frame.rest();for(const i of frame.samples){i.made.dispose();assert.equal(i.ctx.left,0,i.kind.id);}
    await frame.use([]);
  }
  await frame.use([{kind:cards,level:'normal',amount:1}]);frame.render(1/60);await frame.use([]);
  for(const k of Object.keys(before))assert.equal(f.alive[k],before[k],k+' left');assert.deepEqual(bad,[]);assert.ok(f.draws>300);
  if(have){const d=fs.mkdtempSync(path.join(os.tmpdir(),'glsl-'));let n=0;for(const s of f.sources){const [v,p]=s.split('\u0000'),a=path.join(d,n+'.vert'),b=path.join(d,n+++'.frag');fs.writeFileSync(a,v);fs.writeFileSync(b,p);const r=spawnSync('glslangValidator',['-l',a,b],{encoding:'utf8'});if(r.status)bad.push(r.stdout.split('\n').filter(l=>/ERROR/.test(l)).slice(0,3).join('\n'));}fs.rmSync(d,{recursive:true});assert.deepEqual(bad,[]);console.log(n,'programs compiled');}else console.log('glslangValidator not found: shaders not compiled');
});
