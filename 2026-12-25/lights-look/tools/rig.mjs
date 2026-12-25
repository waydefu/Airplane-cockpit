// node rig.mjs PORT OUTDIR NAME...
import {createRequire} from "node:module";import fs from "node:fs";
const {chromium}=createRequire("/opt/node-tools/node_modules/")("playwright");
const src=process.env.SRC||"REPO";
const kit=await import(src+"/tests/aircraft-kit.mjs"),sim=await import(src+"/src/sim.mjs"),dep=await import(src+"/src/depart-script-logic.mjs"),dl=await import(src+"/src/departure-logic.mjs");
const mo=await import(src+"/src/motion-logic.mjs");
const sel=(s,...a)=>{for(const [id,p] of a)sim.selectPosition(s,id,p);return s;};
const allOn=s=>{for(const id of ["BeaconLtSwtch","TurnoffLtSwtch","WingLtSwtch"]){const k={BeaconLtSwtch:()=>s.beacon,TurnoffLtSwtch:()=>s.exteriorLights.turnoff,WingLtSwtch:()=>s.exteriorLights.wing}[id];if(!k())kit.press(s,id);}
  sel(s,["NavLogoLtSwtch",1],["StrobeLtSwtch",2],["LandingLtSwtch",2],["LandingLtRSwtch",2],["NoseLtSwtch",2]);kit.run(s,3);return s;};
const at=place=>{const s=dep.aircraftAt(place,{ready:structuredClone(ready),user:dep.createFollower(),prepare:f=>dl.setWeather(f.departure,"scattered")});return s;};
let ready;const get=()=>ready||=dep.readyAircraft();
const stand=(f=x=>x)=>()=>f(kit.onGroundPower()),nav=s=>sel(s,["NavLogoLtSwtch",1]);
export const SHOTS={
 front:{time:21,from:stand(allOn),p:[-31,-2.0,2.2],t:[6,-.6,0],fov:32},
 front34:{time:21,from:stand(allOn),p:[-26,-2.4,14],t:[4,-.8,0],fov:38},
 windows:{time:21,from:stand(nav),p:[3.5,-.2,9.5],t:[8.5,.4,1.9],fov:34},
 winnear:{time:21,from:stand(nav),p:[7.6,.55,4.6],t:[8.2,.45,1.9],fov:34},
 windark:{time:21,from:()=>sim.initialState(),p:[3.5,-.2,9.5],t:[8.5,.4,1.9],fov:34},
 side:{time:21,from:stand(nav),p:[4,1,34],t:[14,.5,0],fov:44},
 nose:{time:21,from:stand(s=>{s.dome=2;return nav(s);}),p:[-7,.9,4.6],t:[.3,.35,.2],fov:30},
 nosedim:{time:21,from:stand(s=>{s.dome=1;return nav(s);}),p:[-7,.9,4.6],t:[.3,.35,.2],fov:30},
 noseflood:{time:21,from:stand(s=>{s.dome=0;s.lights.flood=1;s.lights.pedestalFlood=1;return nav(s);}),p:[-7,.9,4.6],t:[.3,.35,.2],fov:30},
 nosescreens:{time:21,from:stand(s=>{s.dome=0;s.lights.flood=0;return nav(s);}),p:[-7,.9,4.6],t:[.3,.35,.2],fov:30},
 noseoff:{time:21,from:()=>sim.initialState(),p:[-7,.9,4.6],t:[.3,.35,.2],fov:30},
 tail:{time:21,from:stand(nav),p:[45,2.6,14],t:[33,3.2,0],fov:40},
 tailR:{time:21,from:stand(nav),p:[26,3.4,-16],t:[32.5,3.4,0],fov:40},
 marshal:{time:21,from:()=>{const s=kit.withApuBleed();sim.requestService(s,"clearance");kit.run(s,25);return nav(s);},p:[-21.5,-2.3,8],t:[-14,-2.2,1.6],fov:34},
 watcher:{time:21,at:"pushback:12",p:[-6,-1.2,27],t:[14,-2.6,15],fov:34},
 push:{time:21,at:"pushback:12",p:[-24,4,24],t:[8,-1.6,2],fov:44},
 roll:{time:21,at:"roll100",p:[-34,-2.6,1.5],t:[6,-.6,0],fov:32},
 rollside:{time:21,at:"roll100",p:[-27,-3.0,-5],t:[6,-.8,0],fov:34},
 dawn:{time:5.25,at:"lineUp",all:true,p:[-36,-2.4,-3.2],t:[6,-.4,0],fov:30},
 flash:{time:21,flash:1,at:"roll100",p:[-30,1.5,24],t:[10,0,0],fov:46},
 flashback:{time:21,flash:1,at:"roll100",p:[60,4,-14],t:[14,0,0],fov:40},
 lorry:{time:21,lorry:[2.7,-2.2,.2],from:stand(allOn),p:[-26,-2.4,14],t:[4,-.8,0],fov:38},
 rain:{time:21,weather:"rain",from:stand(allOn),p:[-26,-2.4,14],t:[4,-.8,0],fov:38},
 fog:{time:21,weather:"fog",from:stand(allOn),p:[-26,-2.4,14],t:[4,-.8,0],fov:38},
 taxi:{time:21,at:"taxi",p:[34,9,9],t:[-40,-3,-2],fov:50},
 taxiside:{time:21,at:"taxi",p:[-12,-1.5,16],t:[-2,-1.8,0],fov:50},
 rollback:{time:21,at:"roll100",p:[40,8,8],t:[-60,-3,0],fov:50},
 rollside2:{time:21,at:"roll100",p:[-8,-2.6,14],t:[9,-1,0],fov:46},
 dawn5:{time:5.08,at:"lineUp",all:true,p:[-36,-2.4,-1.2],t:[6,-.4,0],fov:30},
 dawntail:{time:5.08,at:"lineUp",all:true,p:[45,2.6,14],t:[33,3.2,0],fov:40},
 dawntailoff:{time:5.08,at:"lineUp",off:true,p:[45,2.6,14],t:[33,3.2,0],fov:40},
 standfwd:{time:21,from:stand(allOn),p:[14,5,12],t:[-20,-3,-1],fov:50},
 person:{time:21,at:"pushback:12",all:true,p:[7,1.2,7],t:[-14,-3,-1],fov:50},
 personfar:{time:21,at:"pushback:12",p:[7,1.2,7],t:[-14,-3,-1],fov:50},
 parkon:{time:21,at:"stand",all:true,yaw:1,p:[8,4,9],t:[-40,-3,-6],fov:46},
 turnon:{time:21,at:"turn",all:true,p:[16,5,8],t:[-60,-3,-2],fov:44},
 turnoffd:{time:21,at:"turn",off:true,dark:true,p:[16,5,8],t:[-60,-3,-2],fov:44},
 holdon:{time:21,at:"hold",all:true,p:[16,5,8],t:[-60,-3,-2],fov:44},
 holdoff:{time:21,at:"hold",off:true,dark:true,p:[16,5,8],t:[-60,-3,-2],fov:44},
 eye:{time:21,at:'lineUp',all:true,bare:1,p:[1,.6,.5],t:[-60,-3.2,.5],fov:50},
 eyedawn:{time:5.08,at:'lineUp',all:true,bare:1,p:[1,.6,.5],t:[-60,-3.2,.5],fov:50},
 rot3:{time:21,at:'roll100',rot:.058,p:[40,8,8],t:[-60,-3,0],fov:50},
 rot3side:{time:21,at:'roll100',rot:.058,p:[-27,1,20],t:[0,-2,0],fov:48},
 rotate:{time:21,at:'rotate',p:[-27,1,20],t:[0,-2,0],fov:48},
 climb:{time:21,at:'ft2000',p:[-20,-5,7],t:[4,-1,0],fov:34},
 climboff:{time:21,at:'ft2000',lamps0:1,p:[-20,-5,7],t:[4,-1,0],fov:34},
 coupling:{time:21,at:'coupling:56',p:[-28,-2,-12.5],t:[-6,-1.5,0],fov:44},
 day:{time:12,from:stand(allOn),p:[-26,-2.4,14],t:[4,-.8,0],fov:38},
 dayfront:{time:12,from:stand(allOn),p:[-31,-2.0,2.2],t:[6,-.6,0],fov:32}
};
const [,,port,dir,...names]=process.argv,W=Number(process.env.W||1280),H=Number(process.env.H||720);fs.mkdirSync(dir,{recursive:true});
const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const p=await b.newPage({viewport:{width:640,height:360}});p.on("pageerror",e=>console.log("ERR",e.message));p.on("console",m=>{if(/^F /.test(m.text())||m.type()==="error"||/THREE/.test(m.text()))console.log(m.text().slice(0,1500));});
await p.goto(`http://127.0.0.1:${port}/`,{waitUntil:"domcontentloaded"});
const make=q=>{if(q.at)get();const s=q.at?at(q.at):q.from();if(q.rot)while(s.motion.pitch<q.rot)mo.advanceMotion(s,.02);if(q.lamps0)for(const i of ['LandingLtSwtch','LandingLtRSwtch','NoseLtSwtch'])sel(s,[i,0]);if(q.all)allOn(s);if(q.dark)for(const [i,p] of [['LandingLtSwtch',0],['LandingLtRSwtch',0],['NoseLtSwtch',0]])sel(s,[i,p]);if(q.dark&&s.exteriorLights.turnoff)kit.press(s,'TurnoffLtSwtch');if(q.off)sel(s,['NavLogoLtSwtch',0]);return s;};
await p.evaluate(async({W,H,state,time})=>{
  const load=n=>import(new URL("src/"+n,document.baseURI)),THREE=await import("three"),[{createEnvironment},{createOutside},{createTextures},{createProgress},{createViewerPose},{poseOf},tug]=await Promise.all(["environment.mjs","outside.mjs","textures.mjs","progress-logic.mjs","viewer-pose.mjs","pose-logic.mjs","tug.mjs"].map(load));
  const canvas=document.createElement("canvas"),r=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});r.autoClear=false;r.setPixelRatio(1);r.setSize(320,180);r.outputColorSpace=THREE.SRGBColorSpace;r.toneMapping=THREE.ACESFilmicToneMapping;r.toneMappingExposure=1.2;r.info.autoReset=false;
  let s=state;const runner={jumps:0,seconds:0,share:1,before:{},frame(){},jumped(){runner.jumps++;}};poseOf(s.motion,runner.before);
  const cam=new THREE.PerspectiveCamera(35,W/H,.25,60000),craft=createViewerPose({far:cam,canvas,getState:()=>s,runner});
  const progress=createProgress(),tex=createTextures({renderer:r,workers:2}),env=createEnvironment({renderer:r,tier:"high",textures:tex,progress,craft,ship:craft.ship});env.setTime(time);env.setWeather("scattered");void env.pave(await load("pavement.mjs"));await tex.ready();
  const out=createOutside({renderer:r,tier:"high",environment:env,pictures:tex,progress,craft});out.leave(tug);
  cam.position.set(-16,1,-20);cam.lookAt(12,0,0);
  void env.load(new AbortController().signal);await out.load();out.setState(s);out.setActive(true);tex.levels?.go?.("outside");
  let stamp=0;const step=dt=>{stamp+=dt*1000;runner.seconds+=dt;const moved=craft.step(stamp);out.hold(cam);craft.look(false);env.update(dt,craft.camera,craft.outlook);out.update(dt,craft.outlook,moved);};
  const draw=()=>{craft.look(false);r.info.reset();out.beforePicture(craft.camera);r.clear();r.render(out.scene,craft.camera);};
  const t0=performance.now();while(performance.now()-t0<40000){step(.1);draw();await new Promise(q=>setTimeout(q,30));if(performance.now()-t0>7000&&!progress.loading.filter(x=>x.id!=="outside").length)break;}
  if(progress.loading.length)console.log("F still loading "+progress.loading.map(x=>x.id));r.setSize(W,H);
  globalThis.film={out,env,THREE,async shot({state,time,p,t,fov,flash,weather,lorry,bare}){for(const n of ['aircraft','lamp-stars']){const o=out.scene.getObjectByName(n);if(o)o.traverse(x=>{x.layers.set(bare?5:0);});}env.setWeather(weather||'scattered');
    if(state){s=state;poseOf(s.motion,runner.before);runner.jumped();out.setState(s);}env.setTime(time);
    cam.position.set(...p);cam.fov=fov;cam.updateProjectionMatrix();cam.lookAt(...t);cam.updateMatrixWorld();
    r.setSize(160,90);for(let i=0;i<14;i++){step(i<10?.1:.05);if(i%5===0)draw();await new Promise(q=>setTimeout(q,40));}
    // wait for a flash of the strobe
    if(flash){const m=out.scene.getObjectByName("lamp-stars"),c=()=>{out.beforePicture(craft.camera);return m.visible?m.geometry.instanceCount:0;};let most=0;for(let i=0;i<90;i++){step(.02);most=Math.max(most,c());}for(let i=0;i<200&&c()<most;i++)step(.02);console.log("F stars",most,c());}
    if(lorry){const {createTrafficBoxes:cb}=await import(new URL('src/traffic-logic.mjs',document.baseURI)),{freeOfBoxes:fb}=await import(new URL('src/lamp-sight-logic.mjs',document.baseURI)),bx=cb(env.traffic);let i=0;for(;i<4000;i++){env.traffic.move(.25);if(fb(lorry,p,bx.follow())===0)break;}for(let k=0;k<4;k++)step(.1);console.log('F lorry',i);}
    r.setSize(W,H);step(.001);draw();if(flash)draw();const info={calls:r.info.render.calls,tris:r.info.render.triangles};
    const blob=await new Promise(q=>canvas.toBlob(q,"image/png"));return new Promise(q=>{const f=new FileReader();f.onload=()=>q([f.result.split(",")[1],info]);f.readAsDataURL(blob);});}};
},{W,H,state:make(SHOTS[names[0]]),time:SHOTS[names[0]].time});
for(const n of names){const q=SHOTS[n],[png,info]=await p.evaluate(q=>film.shot(q),{...q,from:0,state:make(q)});fs.writeFileSync(`${dir}/${n}.png`,Buffer.from(png,"base64"));console.log(n,JSON.stringify(info));}
await b.close();
