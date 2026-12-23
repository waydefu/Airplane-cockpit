import {open} from './browser.mjs';import fs from 'node:fs';
const S='WORK/reuse/',{b,p,bad}=await open('file://'+S+'build/probe.html');
try{await p.evaluate(()=>Promise.race([done,new Promise((_,n)=>setTimeout(()=>n(Error('70 s')),70000))]));
for(const [name,f] of [['a plain',()=>{}],['b range 1',()=>{lab.ways.near=.5;}],['c range 1',()=>{lab.ways.near=1;}],['d no coverage',()=>{lab.ways.near=.1;for(const m of lab.cockpit.cutOut)m.alphaToCoverage=false,m.needsUpdate=true;}],['e coverage back, blended',()=>{for(const m of lab.cockpit.cutOut){m.alphaToCoverage=true;m.needsUpdate=true;m.blending=lab.THREE.CustomBlending;m.blendSrc=201;m.blendDst=200;}}],['f blended alpha max',()=>{for(const m of lab.cockpit.cutOut)m.blendEquationAlpha=lab.THREE.MaxEquation;}],['g back',()=>{lab.cockpit.asHoles(false);}]]){
  await p.evaluate(f);const n=name[0]+'x';await p.evaluate(n=>lab.shot({way:'plain',name:n,view:'overhead'}),n);
  const u=await p.evaluate(n=>lab.png(n,760,430,310,60,4),n);fs.writeFileSync(S+'shots/'+n+'.png',Buffer.from(u.split(',')[1],'base64'));console.log(name,JSON.stringify(await p.evaluate(n=>lab.compare('ax',n,[760,370,310,300]),n)));}
console.log(await p.evaluate(()=>JSON.stringify([...lab.cockpit.cutOut].map(m=>[m.name,m.alphaTest,m.side,m.transparent,m.polygonOffset]))));
}catch(e){console.log(e.message.slice(0,400));}console.log(bad.slice(0,5).join('\n'));await b.close();
