// SPDX-License-Identifier: GPL-2.0-only
// node tools/check.mjs: every shader of the page through the reference GLSL compiler (glslangValidator), without a browser.
import fs from 'node:fs';import {execFileSync} from 'node:child_process';import os from 'node:os';import path from 'node:path';import {fake} from '../tests/fake-gl.mjs';
globalThis.requestAnimationFrame??=f=>setTimeout(()=>f(performance.now()));
const {createFrame}=await import('../src/lib/frame.mjs'),{NEW}=await import('../src/lib/tune.mjs'),city=(await import('../src/city/city.mjs')).default,sky=(await import('../src/sky/sky.mjs')).default,{weather}=await import('../src/weather/weather.mjs');
const f=fake(),problems=[],frame=await createFrame({canvas:{width:320,height:144,getContext:()=>f.gl},onProblem:(...a)=>problems.push(a.map(String).join(' '))});frame.set(NEW);frame.setCockpit(true);await frame.use([city,sky,weather()].map(kind=>({kind,level:'normal',amount:.1})));
frame.world.set({rain:.4,settle:true});frame.render(1/60);frame.set({...NEW,water:false});frame.render(1/60);
const dir=process.argv[2]||fs.mkdtempSync(path.join(os.tmpdir(),'sh-'));fs.mkdirSync(dir,{recursive:true});let n=0,bad=0;
for(const s of f.sources){const id=String(n++).padStart(3,'0');s.split('\0').forEach((t,i)=>{const p=`${dir}/${id}.${i?'frag':'vert'}`;fs.writeFileSync(p,t);try{execFileSync('glslangValidator',[p],{encoding:'utf8',stdio:'pipe'});}catch(e){bad++;const L=t.split('\n'),lines=(e.stdout||'').split('\n').filter(l=>/ERROR: \d/.test(l)).slice(0,4);console.log(p,lines.map(l=>l+'\n    '+(L[Number(/ERROR: \d+:(\d+)/.exec(l)?.[1])-1]||'').slice(0,300)).join('\n'));}});}
console.log(n,'programs,',bad,'texts with errors',problems.join('\n'));process.exit(bad||problems.length?1:0);
