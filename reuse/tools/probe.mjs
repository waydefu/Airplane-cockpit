import {open} from './browser.mjs';import fs from 'node:fs';
const S='WORK/reuse/',T=Date.now(),{b,p,bad}=await open('file://'+S+'build/probe.html'),say=(...x)=>console.log(((Date.now()-T)/1000).toFixed(1),...x.map(v=>typeof v==='string'?v:JSON.stringify(v)));
const lab=(f,...a)=>p.evaluate(([f,a])=>lab[f](...a),[f,a]),save=async(n,...a)=>{const u=await lab('png',n,...a);fs.writeFileSync(S+'shots/'+n.replace(/\W/g,'-')+(u.startsWith('data:image/png')?'.png':'.jpg'),Buffer.from(u.split(',')[1],'base64'));};
try{
  say(await p.evaluate(()=>Promise.race([done,new Promise((_,n)=>setTimeout(()=>n(Error('70 s')),70000))])));
  for(const v of ['captain','main','overhead','outside','side'])say('share',v,await lab('shares',v));
  say(await p.evaluate(()=>{const n=[];lab.cockpit.model.traverse(o=>{if(o.isMesh&&o.visible&&o.layers.mask!==1)n.push(o.name+' '+o.layers.mask+' '+(o.material.name||o.material.type));});return n;}));
  const run=async(id,o,ways=['reuse','layers'])=>{const base='plain '+id;say(base,await lab('shot',{...o,from:null,way:'plain',name:base}));await save(base);for(const w of ways){const n=w+' '+id;say(n,await lab('shot',{...o,way:w,name:n}),await lab('compare',base,n));await save(n);if(w===ways[0]){await lab('diff',base,n,'diff '+id);await save('diff '+id);if(w==='reuse')say(await lab('strips'));}}};
const P=[640,285,800,300],D=[735,405,230,112],on=async(a,b)=>say('   panel',await lab('compare',a,b,P),'PFD+ND',await lab('compare',a,b,D));
  await run('still',{});await on('plain still','reuse still');await on('plain still','layers still');
  const T={yaw:-1.33,pitch:.4,from:[0,0]};await run('turned',T);await on('plain turned','reuse turned');await on('plain turned','layers turned');
  await p.evaluate(()=>lab.ways.soft(true));say('soft',await lab('shot',{...T,way:'reuse',name:'soft'}));await on('plain turned','soft');await save('soft');await p.evaluate(()=>lab.ways.soft(false));
  await run('far',{yaw:5,pitch:-2.5,from:[0,0]},['layers']);await on('plain far','layers far');
  await p.evaluate(()=>lab.night(21));await run('night',T);await on('plain night','reuse night');await run('night still',{},['layers']);
  await p.evaluate(()=>lab.night(12));await run('overhead',{view:'overhead'});await run('zoom',{zoom:4,pitch:-4,yaw:10},['layers']);await run('zoom turned',{zoom:4,pitch:-4,yaw:10,from:[9,-4,4]},['layers']);await run('side',{view:'side'},['layers']);
  const big=[2796,1257];for(const [id,o] of [['sharp still',{}],['sharp turned',T]]){const n=id;say(n,await lab('shot',{...o,way:'sharp',w:big[0],h:big[1],outside:[1371,617],name:n}));await save(n);say(await lab('shot',{...o,from:null,way:'plain',w:big[0],h:big[1],name:'plain '+n}),await lab('compare','plain '+n,n,P.map(x=>Math.round(x*2796/1828))));await save('plain '+n);}
}catch(e){say('FAIL',e.message.slice(0,300));}
console.log(bad.slice(0,12).join('\n'));await b.close();
