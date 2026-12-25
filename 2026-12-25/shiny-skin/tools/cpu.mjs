import {readFileSync as rd,readdirSync as ls} from 'node:fs';
// node rig.mjs PORT OUTDIR NAME...
import {createRequire} from "node:module";import fs from "node:fs";
const {chromium}=createRequire("/opt/node-tools/node_modules/")("playwright");
const src=process.env.SRC;
const kit=await import(src+"/tests/aircraft-kit.mjs"),sim=await import(src+"/src/sim.mjs"),dep=await import(src+"/src/depart-script-logic.mjs"),dl=await import(src+"/src/departure-logic.mjs");
const mo=await import(src+"/src/motion-logic.mjs");
const sel=(s,...a)=>{for(const [id,p] of a)sim.selectPosition(s,id,p);return s;};
const allOn=s=>{for(const id of ["BeaconLtSwtch","TurnoffLtSwtch","WingLtSwtch"]){const k={BeaconLtSwtch:()=>s.beacon,TurnoffLtSwtch:()=>s.exteriorLights.turnoff,WingLtSwtch:()=>s.exteriorLights.wing}[id];if(!k())kit.press(s,id);}
  sel(s,["NavLogoLtSwtch",1],["StrobeLtSwtch",2],["LandingLtSwtch",2],["LandingLtRSwtch",2],["NoseLtSwtch",2]);kit.run(s,3);return s;};
const at=place=>{const s=dep.aircraftAt(place,{ready:structuredClone(ready),user:dep.createFollower(),prepare:f=>dl.setWeather(f.departure,"scattered")});return s;};
let ready;const get=()=>ready||=dep.readyAircraft();
const stand=(f=x=>x)=>()=>f(kit.onGroundPower()),nav=s=>sel(s,["NavLogoLtSwtch",1]);
export const SHOTS={
 side:{time:10,from:stand(),p:[9,-1.2,27],t:[13,-.3,0],fov:42},
 sideClose:{time:10,from:stand(),p:[4.5,-.6,9.5],t:[9.5,-.2,1.9],fov:46},
 nose:{time:Number(process.env.DUSK||17),from:stand(),p:[-9.5,-1.6,8.5],t:[2.2,-.1,0],fov:36},
 night:{time:21,from:stand(nav),p:[-14,-.4,20],t:[9,-.8,0],fov:42},
 nightClose:{time:21,from:stand(nav),p:[4.5,-.6,9.5],t:[9.5,-.2,1.9],fov:46},
 rain:{time:10,weather:"rain",from:stand(),p:[-12,-1.4,19],t:[9,-1.4,0],fov:42},
 rainNight:{time:21,weather:"rain",from:stand(allOn),p:[-20,-1.6,15],t:[6,-1.6,0],fov:42},
 lip:{time:10,from:stand(),p:[5.6,-1.7,8.6],t:[9.2,-2.15,5.9],fov:36},
 lipNight:{time:21,from:stand(nav),p:[5.6,-1.7,8.6],t:[9.2,-2.15,5.9],fov:36},
 strut:{time:10,from:stand(),p:[0.6,-3.0,2.2],t:[2.8,-2.9,0],fov:26},
 mainStrut:{time:10,from:stand(),p:[13.2,-2.9,8.2],t:[15.6,-3,3.8],fov:30},
 frames:{time:10,from:stand(),p:[7.4,.7,4.0],t:[8.3,.45,1.9],fov:34},
 gear:{time:10,from:stand(),p:[-1.2,-2.6,3.4],t:[2.9,-2.6,0],fov:40},
 runway:{time:16,at:"lineUp",p:[8,-3.05,9],t:[-24,-3.75,-1],fov:46},
 runwayDown:{time:12,at:"roll100",p:[4,-1.9,6],t:[-3,-3.8,3],fov:46},
 runwayNightWet:{time:21,weather:'rain',at:'roll100',p:[-34,-1.6,9],t:[4,-1.4,0],fov:36},
 runwayWet:{time:15,weather:"rain",at:"lineUp",p:[24,-2.4,12],t:[-10,-3.2,-1],fov:46},
 apron:{time:10,from:stand(),p:[-9,-2.2,7],t:[-1,-3.75,1.5],fov:50},
 apronLow:{time:21,from:stand(nav),p:[-15,-2.9,6],t:[10,-3.4,2],fov:46},
 above:{time:12,from:stand(),p:[-26,16,30],t:[10,-2,0],fov:46},
 aboveRunway:{time:12,at:"lineUp",p:[24,14,12],t:[-70,-4,-2],fov:50}
};
// SRC=… node duel.mjs TIER ROUNDS PORT_BEFORE PORT_AFTER shot… : both versions in one browser, picture by picture in turn
const make=q=>{if(q.at)get();const s=q.at?at(q.at):q.from();if(q.rot)while(s.motion.pitch<q.rot)mo.advanceMotion(s,.02);if(q.lamps0)for(const i of ['LandingLtSwtch','LandingLtRSwtch','NoseLtSwtch'])sel(s,[i,0]);if(q.all)allOn(s);if(q.dark)for(const [i,p] of [['LandingLtSwtch',0],['LandingLtRSwtch',0],['NoseLtSwtch',0]])sel(s,[i,p]);if(q.dark&&s.exteriorLights.turnoff)kit.press(s,'TurnoffLtSwtch');if(q.off)sel(s,['NavLogoLtSwtch',0]);return s;};
const [,,tier,rounds,pb,pa,...names]=process.argv,setup=async({W,H,state,time,TIER})=>{
  const load=n=>import(new URL("src/"+n,document.baseURI)),THREE=await import("three"),[{createEnvironment},{createOutside},{createTextures},{createProgress},{createViewerPose},{poseOf},tug]=await Promise.all(["environment.mjs","outside.mjs","textures.mjs","progress-logic.mjs","viewer-pose.mjs","pose-logic.mjs","tug.mjs"].map(load));
  const canvas=document.createElement("canvas"),r=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});r.autoClear=false;r.setPixelRatio(1);r.setSize(320,180);r.outputColorSpace=THREE.SRGBColorSpace;r.toneMapping=THREE.ACESFilmicToneMapping;r.toneMappingExposure=1.2;r.info.autoReset=false;
  let s=state;const runner={jumps:0,seconds:0,share:1,before:{},frame(){},jumped(){runner.jumps++;}};poseOf(s.motion,runner.before);
  const cam=new THREE.PerspectiveCamera(35,W/H,.25,60000),craft=createViewerPose({far:cam,canvas,getState:()=>s,runner});
  const progress=createProgress(),tex=createTextures({renderer:r,workers:2}),env=createEnvironment({renderer:r,tier:TIER,textures:tex,progress,craft,ship:craft.ship});env.setTime(time);env.setWeather("scattered");void env.pave(await load("pavement.mjs"));await tex.ready();
  const out=createOutside({renderer:r,tier:TIER,environment:env,pictures:tex,progress,craft});out.leave(tug);
  cam.position.set(-16,1,-20);cam.lookAt(12,0,0);
  void env.load(new AbortController().signal);await out.load();out.setState(s);out.setActive(true);tex.levels?.go?.("outside");
  let stamp=0;const step=dt=>{stamp+=dt*1000;runner.seconds+=dt;const moved=craft.step(stamp);out.hold(cam);craft.look(false);env.update(dt,craft.camera,craft.outlook);out.update(dt,craft.outlook,moved);};
  const draw=()=>{craft.look(false);r.info.reset();out.beforePicture(craft.camera);r.clear();r.render(out.scene,craft.camera);};
  const t0=performance.now();while(performance.now()-t0<40000){step(.1);draw();await new Promise(q=>setTimeout(q,30));if(performance.now()-t0>7000&&!progress.loading.filter(x=>x.id!=="outside").length)break;}
  if(progress.loading.length)console.log("F still loading "+progress.loading.map(x=>x.id));r.setSize(W,H);
  globalThis.film={out,env,THREE,time(){r.setSize(854,480);const g=r.getContext(),px=new Uint8Array(4),a=performance.now();draw();g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,px);return performance.now()-a;},async creep(i){r.setSize(W,H);cam.position.x-=.03;cam.position.z+=.01;cam.updateMatrixWorld();runner.seconds+=1e-4;craft.step(stamp+=1);out.hold(cam);draw();return canvas.toDataURL('image/png');},async shot({state,time,p,t,fov,flash,weather,lorry,bare,measure,abl=[]}){for(const n of ['aircraft','lamp-stars']){const o=out.scene.getObjectByName(n);if(o)o.traverse(x=>{x.layers.set(bare?5:0);});}env.setAmbientMotion(false);env.setWeather(weather||'scattered');
    if(state){s=state;poseOf(s.motion,runner.before);runner.jumped();out.setState(s);}env.setTime(time);
    cam.position.set(...p);cam.fov=fov;cam.updateProjectionMatrix();cam.lookAt(...t);cam.updateMatrixWorld();
    r.setSize(160,90);for(let i=0;i<60;i++){step(i<56?.1:.05);if(i%6===0)draw();await new Promise(q=>setTimeout(q,25));}
    // wait for a flash of the strobe
    if(flash){const m=out.scene.getObjectByName("lamp-stars"),c=()=>{out.beforePicture(craft.camera);return m.visible?m.geometry.instanceCount:0;};let most=0;for(let i=0;i<90;i++){step(.02);most=Math.max(most,c());}for(let i=0;i<200&&c()<most;i++)step(.02);console.log("F stars",most,c());}
    if(lorry){const {createTrafficBoxes:cb}=await import(new URL('src/traffic-logic.mjs',document.baseURI)),{freeOfBoxes:fb}=await import(new URL('src/lamp-sight-logic.mjs',document.baseURI)),bx=cb(env.traffic);let i=0;for(;i<4000;i++){env.traffic.move(.25);if(fb(lorry,p,bx.follow())===0)break;}for(let k=0;k<4;k++)step(.1);console.log('F lorry',i);}
    r.setSize(W,H);step(.001);draw();if(flash)draw();const info={calls:r.info.render.calls,tris:r.info.render.triangles};
    if(measure){const g=r.getContext(),px=new Uint8Array(4),one=()=>{const a=performance.now();draw();g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,px);return performance.now()-a;};r.setSize(854,480);one();one();const ts=Array.from({length:measure},one).sort((a,b)=>a-b);info.ms=+ts[measure>>1].toFixed(0);info.min=+ts[0].toFixed(0);info.textures=r.info.memory.textures;const all={};out.scene.traverse(o=>{for(const m of [o.material].flat())for(const k of ['uFine','shine'])if(m?.uniforms?.[k])(all[k]||=new Set()).add(m.uniforms[k]);});
    const was=new Map();for(const k in all)for(const u of all[k])was.set(u,u.value);const got=abl.map(()=>[]);
    for(let n=0;n<measure+1;n++)abl.forEach((o,i)=>{for(const k in o)for(const u of all[k]||[])u.value=o[k];const t=one();if(n)got[i].push(t);for(const [u,v] of was)u.value=v;});
    abl.forEach((o,i)=>info[JSON.stringify(o).replace(/["{}]/g,'')||'as it is']=+got[i].sort((a,b)=>a-b)[got[i].length>>2].toFixed(0));}
    const blob=await new Promise(q=>canvas.toBlob(q,"image/png"));return new Promise(q=>{const f=new FileReader();f.onload=()=>q([f.result.split(",")[1],info]);f.readAsDataURL(blob);});}};
};
const old=new Set(ls('/proc'));
const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const pages=await Promise.all([pb,pa].map(async port=>{const p=await b.newPage({viewport:{width:640,height:360}});p.on("pageerror",e=>console.log("ERR",e.message));p.on("console",m=>{if(/^ERROR|Shader Error/.test(m.text()))console.log(m.text().slice(0,300));});
  await p.goto(`http://127.0.0.1:${port}/`,{waitUntil:"domcontentloaded"});await p.evaluate(setup,{W:854,H:480,TIER:tier,state:make(SHOTS[names[0]]),time:SHOTS[names[0]].time});return p;}));
const gpu=ls('/proc').filter(x=>/^\d+$/.test(x)).filter(x=>!old.has(x)).find(x=>{try{const c=rd(`/proc/${x}/cmdline`,'utf8');return c.includes('--type=gpu-process')&&rd(`/proc/${x}/stat`,'utf8').split(') ')[1].split(' ')[0]!=='Z';}catch{return false;}});
const cpu=()=>{const a=rd(`/proc/${gpu}/stat`,'utf8').split(') ')[1].split(' ');return 10*(+a[11]+ +a[12]);};
const mid=a=>a.sort((x,y)=>x-y)[a.length>>1],low=a=>a.sort((x,y)=>x-y)[a.length>>2];
for(const n of names){const q=SHOTS[n],t=[[],[]];await Promise.all(pages.map(p=>p.evaluate(q=>film.shot(q),{...q,from:0,state:make(q)})));
  for(const p of pages)await p.evaluate(()=>{film.time();film.time();});
  for(let i=0;i<+rounds;i++)for(const k of i%2?[0,1]:[1,0]){const a=cpu();await pages[k].evaluate(()=>film.time());t[k].push(cpu()-a);}
  const cut=a=>{a.sort((x,y)=>x-y);const k=a.length>>2,c=a.slice(0,a.length-k);return c.reduce((x,y)=>x+y,0)/c.length;};console.log(n,...t.map(cut));}
await b.close();
