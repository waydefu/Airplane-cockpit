// Film tool, not part of the site: the real page with ?depart, a film camera and a film clock.
import {createRequire} from "node:module";import fs from "node:fs";
const {chromium}=createRequire("/opt/node-tools/")("playwright");
const URL_=process.env.REEL_URL||"http://127.0.0.1:8155/";
const swap=(t,a,b)=>{if(!t.includes(a))throw new Error("not found: "+a);return t.replace(a,b);};
// v8: also the switches of the flight deck, and a jump of the clock
export async function reel({width=960,height=402,at="stand",time=5.2,weather=process.env.WEATHER||"scattered",view="outFront",tier="high",settle=60,cold=false,still=false,gpu=true}={}){
  const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--enable-webgl"]});
  const BIG=width>960?[width,height]:null;if(BIG){width=640;height=268;}const RG=process.env.RANGES?JSON.parse(fs.readFileSync(process.env.RANGES)):{};
  const p=await b.newPage({viewport:{width,height},deviceScaleFactor:1,reducedMotion:"no-preference"});
  p.on("pageerror",e=>console.log("ERR",e.message));p.on("console",m=>{if(m.type()==="error"||/^F /.test(m.text()))console.log(m.text().slice(0,300));});
  await p.addInitScript(([time,weather,tier])=>{localStorage.setItem("a320-settings-v1",JSON.stringify({tier,coach:false,marksSeen:true,toolsRest:false,time,weather}));
    const real=requestAnimationFrame.bind(window),drop=cancelAnimationFrame.bind(window),pn=performance.now.bind(performance);let held=false,queue=new Map(),n=1e9,off=0,at=0;
    window.requestAnimationFrame=f=>held?(queue.set(++n,f),n):real(()=>f(performance.now()));window.cancelAnimationFrame=i=>queue.delete(i)||drop(i);performance.now=()=>held?at:pn()+off;
    window.hold=()=>{if(globalThis.film)film.all=true;at=performance.now();held=true;};window.free=()=>{if(globalThis.film)film.all=false;off=at-pn();held=false;for(const f of queue.values())real(()=>f(performance.now()));queue.clear();};
    window.ahead=s=>{if(held)at+=s*1000;else off+=s*1000;};
    window.turn=ms=>{at+=ms;const q=[...queue.values()];queue.clear();for(const f of q)f(at);};},[time,weather,tier]);
  await p.route("**/src/viewer.mjs",async route=>{const r=await route.fetch();let t=await r.text();
    t=swap(t,"  function dispose(){","  globalThis.film={cameras,camera,craft,stage,canvas,getState,renderer,again(){dirty=true;}};\n  function dispose(){");t=swap(t,"governor.sample(gap)","null");t=swap(t,"!limiter.accept(now)","!(globalThis.film?.all||limiter.accept(now))");await route.fulfill({response:r,body:t});});
  await p.route("**/src/viewer-pose.mjs",async route=>{const r=await route.fetch();let t=await r.text();
    t=swap(t,"    look(inside) {","    look(inside) {\n      if (!inside && globalThis.filmPose) globalThis.filmPose(THREE, far, ship, follow, now);");await route.fulfill({response:r,body:t});});
  // the page changes its clouds for others now and then, over many seconds: that is done before the first picture, and not while the camera runs
  await p.route("**/src/sky.mjs",async route=>{const r=await route.fetch();let t=await r.text();t=swap(t,"fade.at+=step;","fade.at+=globalThis.film?.soon?1e4:step;");t=swap(t,"if(!busy&&!next&&!fade)renew(way,flying);","if(!busy&&!next&&!fade&&!globalThis.film?.runs)renew(way,flying);");if(process.env.ONESKY){t=swap(t,"if(tiled!==aim){","if(tiled!==0){tiled=0;redraw=true;}if(false){");}await route.fulfill({response:r,body:t});});
  if(still)await p.route("**/src/marshaller-logic.mjs",async route=>{const r=await route.fetch();let t=await r.text();t=swap(t,"t = (clock + ((index % IDLE.groups) * half) / IDLE.groups) % IDLE.round;","t = 15;");await route.fulfill({response:r,body:t});});
  // once its cable is out, the power unit has no business beside the tractor: the page leaves it there
  if(gpu===false)await p.route("**/src/ground-layout.mjs",async route=>{const r=await route.fetch();let t=await r.text();t=swap(swap(t,"[-5.6, -4.7, 200]","[-5.6, -44.7, 200]"),"[-5.7, -4.72, 200]","[-5.7, -44.72, 200]");await route.fulfill({response:r,body:t});});
  await p.goto(URL_+(cold?'':`?depart&panel=0&at=${at}`));await p.locator("#enterButton").click();
  await p.waitForFunction(()=>["ready","error"].includes(document.querySelector("#loadStatus")?.dataset.phase),null,{timeout:120000});
  await p.evaluate(()=>{
    // pose: {p,t,fov,roll,frame}: ship = in the aircraft; level = goes with it but stays level; scene = stands on the ground
    window.filmPose=(THREE,far,ship,follow,now)=>{const c=window.pose;if(!c)return;const M=new THREE.Matrix4(),e=ship.toScene.elements;
      if(c.frame==="ship")M.copy(ship.toScene);else if(c.frame!=="scene"){const l=Math.hypot(e[0],e[2]);M.makeRotationY(Math.atan2(-e[2]/l,e[0]/l));M.setPosition(e[12],e[13],e[14]);}
      const S=c.aim?ship.toScene:M,P=new THREE.Vector3(...c.p).applyMatrix4(M),T=new THREE.Vector3(...c.t).applyMatrix4(S),k=new THREE.Matrix4().lookAt(P,T,new THREE.Vector3(0,1,0)),q=new THREE.Quaternion().setFromRotationMatrix(k);
      if(c.roll)q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),c.roll*Math.PI/180));
      far.position.copy(P).applyMatrix4(follow.toFrame);far.quaternion.copy(follow.turn).invert().multiply(q);window.near0??=far.near;{const v=far.view,X=c.centre?0:Math.round(v.fullWidth*38/640);if(v&&v.offsetX!==X)far.setViewOffset(v.fullWidth,v.fullHeight,X,0,v.width,v.height);}const near=c.near||near0;if(far.fov!==c.fov||far.near!==near){far.fov=c.fov;far.near=near;far.updateProjectionMatrix();}window.shipAt=[e[12],e[13],e[14]];};
  });
  const go=async id=>{await p.evaluate(a=>{const b=document.querySelector("#departPanel [data-at]");b.dataset.at=a;b.click();},id);};
  const see=async v=>{await p.evaluate(v=>{document.querySelector(`[data-view="${v}"]`).click();},v);};
  await see(view);
  const t0=Date.now();
  await p.waitForFunction(()=>globalThis.film&&(!document.querySelector('#netStatus')||document.querySelector("#netStatus").hidden),null,{timeout:settle*1000}).catch(()=>console.log("F still loading"));
  await p.waitForTimeout(5000);console.log("F loaded",((Date.now()-t0)/1000).toFixed(0));
  return {p,go,see,close:()=>b.close(),
    run:()=>p.evaluate(()=>{const b=document.querySelector("#departPanel button");if(b.textContent!=="暫停")b.click();}),
    set:o=>p.evaluate(o=>{if(o.time!==undefined){const r=document.querySelector("#timeRange");if(o.fine)r.step="any";r.value=String(o.time);r.dispatchEvent(new Event("input"));r.dispatchEvent(new Event("change"));}if(o.weather)document.querySelector(`[data-weather="${o.weather}"]`).click();},o),
    // on: every lamp in front; "taxi": those that are on when it turns onto the runway; false: none
    lamps:on=>p.evaluate(async on=>{const taxi=on==="taxi";const sim=await import(new URL('./src/sim.mjs',document.baseURI).href),s=film.getState();for(const [id,v,t] of [['LandingLtSwtch',2,0],['LandingLtRSwtch',2,0],['NoseLtSwtch',2,1],['StrobeLtSwtch',2,2]])sim.selectPosition(s,id,taxi?t:on?v:0);if(!!s.exteriorLights.turnoff!==!!on)sim.operate(s,'TurnoffLtSwtch');sim.selectPosition(s,'NavLogoLtSwtch',1);if(!s.beacon)sim.operate(s,'BeaconLtSwtch');film.stage.setState();},on),
    push:(id,pos)=>p.evaluate(q=>{const e=document.querySelector(q);if(!e)throw new Error('no '+q);e.click();},`[data-control="${id}"]`+(pos===undefined?':not([data-position])':`[data-position="${pos}"]`)),
    skip:async s=>{for(;s>0;s-=20){await p.evaluate(s=>{ahead(s);return new Promise(d=>setTimeout(d,600));},Math.min(20,s));}},
    // more time for the systems than for the picture: the clouds keep their pace
    adv:s=>p.evaluate(async s=>{const sim=await import(new URL('./src/sim.mjs',document.baseURI).href),st=film.getState();for(;s>0;s-=.05)sim.advance(st,Math.min(.05,s));film.stage.setState();},s),
    change:o=>p.evaluate(o=>{const s=film.getState();for(const [k,v] of Object.entries(o))Object.assign(s[k],v);film.stage.setState();},o),
    hold:async()=>{await p.evaluate(()=>hold());if(BIG){await p.setViewportSize({width:BIG[0],height:BIG[1]});await p.waitForTimeout(1200);}},free:async()=>{if(BIG){await p.setViewportSize({width:640,height:268});await p.waitForTimeout(600);}await p.evaluate(()=>free());},
    where:()=>p.evaluate(()=>{const s=film.getState(),m=s.motion;return {way:m.way,gs:m.groundSpeed,h:m.height,pitch:m.pitch,stage:s.departure.stage,n1:s.engines.map(e=>+e.n1.toFixed(1)),apu:s.apuN,at:window.shipAt};}),
    async frame(pose,file,ms=1000/24,quiet=false){let rest=quiet&&!!BIG;if(file){const m=file.match(/([^/]+)\/(\d{4})(_\d+)?\.jpg$/),g=m&&RG[m[1]];if(g){const k=+m[2];if(k<g[0]||k>g[1])file=null;rest=k<g[0]-8||k>g[1];}}const d=await p.evaluate(async([pose,ms,shot,rest])=>{film.soon=!shot;film.runs=shot;const R=film.renderer;R.full??=R.render;R.render=rest?()=>{}:R.full;if(pose?.inside){window.cam||=film.cameras.borrow();cam.pose.set([...pose.p,...pose.t,pose.fov,0,0].slice(0,cam.pose.length));cam.apply();}else window.pose=pose;film.again();turn(ms);if(!shot)return "";const blob=await new Promise(q=>film.canvas.toBlob(q,"image/jpeg",.95));return new Promise(q=>{const f=new FileReader();f.onload=()=>q(f.result.split(",")[1]);f.readAsDataURL(blob);});},[pose,ms,!!file,rest]);if(file)fs.writeFileSync(file,Buffer.from(d,"base64"));}};
}
