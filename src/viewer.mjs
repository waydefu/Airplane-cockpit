// SPDX-License-Identifier: GPL-2.0-only
import * as THREE from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {KTX2Loader} from "three/addons/loaders/KTX2Loader.js";
import {MeshoptDecoder} from "three/addons/libs/meshopt_decoder.module.js";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import {writePose,createTransition,POSE_SIZE,TRANSITION_MS} from "./views.mjs";
import {displayKind,getName,createPicker,PICK_RADIUS} from "./interaction.mjs";
import {createDisplaySet} from "./displays.mjs";
import {TIERS,detectTier,pixelRatio,createFrameLimiter,createGovernor,createBenchmark} from "./performance.mjs";
const OPAQUE_LAYER=0,GLASS_LAYER=1;
const STALL_MS=30000,REPORT_MS=500,SURFACE_WAIT_MS=3000;
const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
const mb=bytes=>(bytes/1048576).toFixed(1);
// The transcoder comes from the same pinned three.js version as everything else in the import map.
const TRANSCODER=import.meta.resolve?.("three/addons/libs/basis/")||"https://cdn.jsdelivr.net/npm/three@0.186.1/examples/jsm/libs/basis/";
// settings (all optional): {tier, time, weather, haptic, lighting:{panel,flood}, transitions:false}
export function createViewer({canvas,getState,act,notify,loadState,onFrame,getView,settings={}}){
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:"high-performance"});
  const gl=renderer.getContext();
  renderer.autoClear=false;renderer.info.autoReset=false;
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;
  renderer.setClearColor(0x091820);
  const mobile=navigator.userAgentData?.mobile??/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  const gpuInfo=gl.getExtension("WEBGL_debug_renderer_info");
  const gpuString=String(gl.getParameter(gpuInfo?gpuInfo.UNMASKED_RENDERER_WEBGL:gl.RENDERER)||"");
  const automaticTier=detectTier({gpuString,mobile,deviceMemory:navigator.deviceMemory});
  let tier=TIERS[settings.tier]?settings.tier:automaticTier;

  const scene=new THREE.Scene();
  scene.matrixWorldAutoUpdate=false; // updated once per frame below instead of once per pass
  const ambient=new THREE.HemisphereLight(0xb2d3e5,0x151e26,2.7);
  const sun=new THREE.DirectionalLight(0xffe8c5,2.9);sun.position.set(1,2,2);
  const fill=new THREE.DirectionalLight(0x73c1c5,1.3);fill.position.set(-2,1,0);
  for(const light of [ambient,sun,fill]){light.layers.enable(GLASS_LAYER);scene.add(light);}
  const camera=new THREE.PerspectiveCamera(76,1,.015,12);
  const outsideCamera=new THREE.PerspectiveCamera(76,1,1,60000);
  const orbit=new OrbitControls(camera,canvas);
  orbit.enableDamping=true;orbit.dampingFactor=.08;orbit.screenSpacePanning=true;
  orbit.minDistance=.08;orbit.maxDistance=2.2; // stay inside the flight deck and inside the far plane

  let model=null,glass=false,ready=false,disposed=false,raf=0,contextLost=false,dirty=true,sizeChanged=true;
  let environment=null,feedback=null,surfaces=null,newSurfaces=null,picker=null,ktx2=null,night=null,width=1,height=1,scale=1,benchmark=null;
  let time=settings.time,weather=settings.weather,haptics=settings.haptic,lighting=settings.lighting;
  let displays=null;
  const abort=new AbortController(),resources=new Set();
  const invalidate=()=>{dirty=true;};

  // --- camera -------------------------------------------------------------------------------------------------
  const pose=new Float64Array(POSE_SIZE),wanted=new Float64Array(POSE_SIZE),transition=createTransition();
  const reducedMotion=matchMedia("(prefers-reduced-motion:reduce)");
  // Both cameras always share one projection apart from their depth limits.
  function applyProjection(){
    camera.fov=outsideCamera.fov=pose[6];camera.aspect=outsideCamera.aspect=width/height;
    camera.setViewOffset(width,height,pose[7],pose[8],width,height);
    outsideCamera.setViewOffset(width,height,pose[7],pose[8],width,height);
  }
  function applyPose(){
    camera.position.set(pose[0],pose[1],pose[2]);orbit.target.set(pose[3],pose[4],pose[5]);
    camera.lookAt(orbit.target);applyProjection();dirty=true;
  }
  function finishTransition(){if(transition.finish(pose))applyPose();}
  // Field of view and shift only change through poses; position and target may have been dragged.
  function readPose(){
    pose[0]=camera.position.x;pose[1]=camera.position.y;pose[2]=camera.position.z;
    pose[3]=orbit.target.x;pose[4]=orbit.target.y;pose[5]=orbit.target.z;
  }
  function moveTo(instant){
    const jump=instant||!ready||reducedMotion.matches||settings.transitions===false;
    transition.start(pose,wanted,jump?0:TRANSITION_MS);
    if(jump)finishTransition();else dirty=true;
  }
  // Drops what is left of a drag, otherwise its inertia would push the camera off the preset.
  function stopInertia(){orbit.enableDamping=false;orbit.update();orbit.enableDamping=true;}
  function setView(id,{instant=false}={}){
    if(!transition.active)stopInertia();
    readPose();writePose(wanted,id);moveTo(instant);
  }
  // insets: CSS pixels of the canvas covered by the interface. The view recentres in what is left.
  function setInsets({right=0,bottom=0}={}){
    const x=right/2,y=bottom/2;
    if(wanted[7]===x&&wanted[8]===y)return;
    if(!transition.active){stopInertia();readPose();wanted.set(pose);}
    wanted[7]=x;wanted[8]=y;moveTo(false);
  }
  setView("captain",{instant:true});
  orbit.addEventListener("change",invalidate);
  orbit.addEventListener("start",finishTransition);

  // --- drawing buffer -----------------------------------------------------------------------------------------
  const limiter=createFrameLimiter();
  let governor=createGovernor({tier});
  // Only ever called right before a frame is drawn in the same task, so a resized (cleared) buffer is never shown.
  function applySize(){
    sizeChanged=false;dirty=true;
    width=canvas.clientWidth||innerWidth;height=canvas.clientHeight||innerHeight;
    renderer.setPixelRatio(pixelRatio({tier,devicePixelRatio:window.devicePixelRatio,width,height,scale}));
    renderer.setSize(width,height,false);
    applyProjection();
  }
  const resize=()=>{sizeChanged=true;};
  const observer=new ResizeObserver(resize);observer.observe(canvas);
  window.addEventListener("resize",resize);
  function setTier(next){
    const value=TIERS[next]?next:automaticTier;
    if(value===tier)return;
    tier=value;governor=createGovernor({tier});scale=governor.scale;sizeChanged=true;
    call(environment,"setTier",tier);call(surfaces,"setTier",tier);
    if(model)tuneTextures();
  }

  // --- pointer ------------------------------------------------------------------------------------------------
  const pointers=new Set();let gesture=false,down=null;
  const pointerDown=e=>{
    pointers.add(e.pointerId);
    if(pointers.size!==1){gesture=true;down=null;return;}
    gesture=false;down=null;
    if(!picker||contextLost||e.button!==0||benchmark)return;
    finishTransition();
    const box=canvas.getBoundingClientRect();
    picker.begin(camera,e.clientX-box.left,e.clientY-box.top,box.width,box.height,PICK_RADIUS[e.pointerType]||PICK_RADIUS.mouse);
    down={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp};
  };
  const pointerCancel=e=>{pointers.delete(e.pointerId);down=null;gesture=true;};
  const pointerUp=e=>{
    pointers.delete(e.pointerId);
    const start=down;down=null;
    if(gesture||!start||start.id!==e.pointerId||!picker||contextLost)return;
    // Event timestamps, not the clock: a busy main thread must not turn a tap into a long press.
    if(Math.hypot(e.clientX-start.x,e.clientY-start.y)>(e.pointerType==="touch"?10:7)||e.timeStamp-start.time>550)return;
    const hit=picker.end();
    if(!hit)return;
    if(hit.control)act(hit.control,e.shiftKey?-1:1); // act() reports back through press() and updateDisplays()
    else notify(hit.name+" · 此部件僅供檢視（尚未接入控制功能）");
  };
  canvas.addEventListener("pointerdown",pointerDown);
  canvas.addEventListener("pointerup",pointerUp);
  canvas.addEventListener("pointercancel",pointerCancel);
  canvas.addEventListener("lostpointercapture",pointerCancel);

  // --- lifecycle ----------------------------------------------------------------------------------------------
  const lost=e=>{
    e.preventDefault();contextLost=true;picker?.contextLost();
    loadState("error","GPU 渲染中斷，請等待恢復或重新載入");
  };
  const restored=()=>{
    contextLost=false;sizeChanged=true;restartClock();
    if(ready){updateDisplays();loadState("ready","A320 駕駛艙已恢復");}
  };
  canvas.addEventListener("webglcontextlost",lost);
  canvas.addEventListener("webglcontextrestored",restored);
  document.addEventListener("visibilitychange",restartClock);

  // Optional modules (scenery, feedback) may be missing or fail; the cockpit keeps working without them.
  const complained=new Set();
  function complain(what,error){
    if(complained.has(what))return;
    complained.add(what);console.warn("[viewer] "+what+": "+(error?.message||error));
  }
  function call(target,method,a,b){
    if(!target||typeof target[method]!=="function")return undefined;
    try{return target[method](a,b);}catch(error){complain(method,error);return undefined;}
  }

  // --- interior light -----------------------------------------------------------------------------------------
  const setColor=(color,value)=>{
    if(Array.isArray(value))color.setRGB(value[0],value[1],value[2]);
    else if(value!==undefined&&value!==null)color.set(value);
  };
  function applyInteriorLight(){
    const l=call(environment,"getInteriorLight");
    if(!l)return;
    setColor(sun.color,l.sunColor);setColor(ambient.color,l.ambientColor);setColor(ambient.groundColor,l.groundColor);
    if(Number.isFinite(l.sunIntensity))sun.intensity=l.sunIntensity;
    if(Number.isFinite(l.ambientIntensity)){
      ambient.intensity=l.ambientIntensity;
      fill.color.copy(ambient.color);fill.intensity=l.ambientIntensity*.3; // skylight through the windscreen
    }
    if(l.sunDirection){sun.position.set(l.sunDirection[0],l.sunDirection[1],l.sunDirection[2]);sun.updateMatrixWorld(true);}
    if(night!==!!l.isNight){night=!!l.isNight;call(feedback,"setNight",night);}
    lightSurfaces(l);
  }
  const surfaceLight={}; // reused
  function lightSurfaces(l=call(environment,"getInteriorLight")){
    if(!surfaces)return;
    if(l){ // without scenery the flight deck keeps the daylight createSurfaces() starts with
      surfaceLight.sunDirection=l.sunDirection;surfaceLight.sunColor=l.sunColor;surfaceLight.sunIntensity=l.sunIntensity;
      surfaceLight.skyColor=l.ambientColor;surfaceLight.groundColor=l.groundColor;surfaceLight.skyIntensity=l.ambientIntensity;
      surfaceLight.night=!!l.isNight;
    }
    const f=call(feedback,"getLevels");
    surfaceLight.panel=f?.panel||0;surfaceLight.flood=f?.flood||0;surfaceLight.dome=f?.dome||0;
    call(surfaces,"setLight",surfaceLight);
  }
  // --- frame loop ---------------------------------------------------------------------------------------------
  const stats={drawCalls:0,triangles:0,textures:0,geometries:0,fps:null,scale:1,tier,jsMs:0,idle:true,
    width:0,height:0,gpu:gpuString,
    passes:{cockpit:{calls:0,triangles:0},environment:{calls:0,triangles:0},glass:{calls:0,triangles:0}}};
  let previousFrame=0,previousRender=0,lastReport=0,reportFrames=0,reportTime=0,lastDisplays=0;
  function restartClock(){previousFrame=0;previousRender=0;limiter.reset();dirty=true;}
  function pass(name,passScene,passCamera,near,far){
    const info=renderer.info.render,calls=info.calls,triangles=info.triangles,out=stats.passes[name];
    gl.depthRange(near,far);
    renderer.render(passScene,passCamera);
    out.calls=info.calls-calls;out.triangles=info.triangles-triangles;
  }
  function syncOutsideCamera(){
    outsideCamera.position.copy(camera.position);outsideCamera.quaternion.copy(camera.quaternion);
    outsideCamera.updateMatrixWorld();
  }
  function draw(){
    renderer.info.reset();
    renderer.clear();
    camera.updateMatrixWorld();scene.updateMatrixWorld();
    // 1. cockpit in the nearest tenth of the depth range, 2. the outside world behind it, so everything the cockpit
    // covers is rejected before shading, 3. window glass and other blended parts on top.
    camera.layers.set(OPAQUE_LAYER);
    pass("cockpit",scene,camera,0,.1);
    if(environment?.scene){
      if(environment.scene.background)environment.scene.background=null; // would erase the cockpit
      try{pass("environment",environment.scene,outsideCamera,.1,1);}
      catch(error){complain("environment render",error);environment=null;}
    }
    if(glass){camera.layers.set(GLASS_LAYER);pass("glass",scene,camera,0,.1);}
    gl.depthRange(0,1);
    const info=renderer.info;
    stats.drawCalls=info.render.calls;stats.triangles=info.render.triangles;
    stats.textures=info.memory.textures;stats.geometries=info.memory.geometries;
    stats.width=canvas.width;stats.height=canvas.height;stats.scale=scale;stats.tier=tier;
  }
  function report(now){
    // null while nothing is moving: no frames are drawn then, which is not the same as 0 fps.
    stats.fps=reportTime>0?Math.round(reportFrames*10000/reportTime)/10:null;
    stats.idle=reportFrames===0;
    reportFrames=0;reportTime=0;lastReport=now;
    onFrame?.(stats);
  }
  function loop(now){
    if(disposed)return;
    raf=requestAnimationFrame(loop);
    if(document.hidden||contextLost||!ready||!limiter.accept(now))return;
    const began=performance.now();
    const dt=previousFrame?Math.min(.1,(now-previousFrame)/1000):0;previousFrame=now;
    if(sizeChanged)applySize();
    if(benchmark)benchmark.move(now);
    else if(transition.step(now,pose))applyPose();
    else orbit.update();
    syncOutsideCamera();
    if(now-lastDisplays>=REPORT_MS){lastDisplays=now;paintDisplays();} // some pages change with time
    if(call(feedback,"update",dt))dirty=true;
    if(call(environment,"update",dt,outsideCamera)){dirty=true;applyInteriorLight();}
    if(call(surfaces,"update"))dirty=true; // now and then redraws its sun map, so it must run outside draw()
    if(!dirty){
      previousRender=0;
      if(!stats.idle&&now-lastReport>=REPORT_MS)report(now);
      return;
    }
    if(previousRender){
      // Only gaps between back-to-back frames say anything about speed.
      const gap=now-previousRender;
      reportFrames++;reportTime+=gap;
      benchmark?.meter.add(gap);
      const next=governor.sample(gap);
      if(next!==null&&next!==scale){scale=next;applySize();}
    }
    dirty=false;previousRender=now;
    draw();
    const spent=performance.now()-began;
    stats.jsMs+=(spent-stats.jsMs)*.1;
    if(benchmark){benchmark.js+=spent;benchmark.frames++;benchmark.minScale=Math.min(benchmark.minScale,scale);}
    if(now-lastReport>=REPORT_MS)report(now);
  }
  raf=requestAnimationFrame(loop);

  // --- content ------------------------------------------------------------------------------------------------
  function displayState(){
    const state=getState(),info=environment?.info;
    if(!info)return state;
    const minutes=Number.isFinite(time)?Math.floor(time*60)%1440:null;
    const two=v=>String(v).padStart(2,"0");
    return {...state,scene:{...info,timeText:minutes===null?null:two(Math.floor(minutes/60))+":"+two(minutes%60)}};
  }
  function paintDisplays(){
    if(displays)try{if(displays.update(displayState()))dirty=true;}catch(error){complain("displays",error);}
  }
  function updateDisplays(){paintDisplays();call(feedback,"sync",getState());lightSurfaces();dirty=true;}
  function tuneTextures(){
    const wanted=Math.min(renderer.capabilities.getMaxAnisotropy(),TIERS[tier].anisotropy);
    model.traverse(o=>{
      for(const m of [].concat(o.material||[]))for(const v of Object.values(m)){
        if(!v?.isTexture)continue;
        resources.add(v);
        if(v.anisotropy!==wanted&&!v.isCanvasTexture){v.anisotropy=wanted;if(v.version>0)v.needsUpdate=true;}
      }
    });
    dirty=true;
  }
  async function download(url,expected,onProgress){
    const local=new AbortController(),stop=()=>local.abort();
    abort.signal.addEventListener("abort",stop);
    let timer=setTimeout(stop,STALL_MS);
    const alive=()=>{clearTimeout(timer);timer=setTimeout(stop,STALL_MS);};
    try{
      const response=await fetch(url,{signal:local.signal});
      if(!response.ok)throw new Error("HTTP "+response.status+"（"+url.pathname.split("/").pop()+"）");
      // Written straight into one buffer of the audited size, so a phone never holds the model twice.
      const data=new Uint8Array(expected),reader=response.body.getReader();let received=0;
      for(;;){
        const {done,value}=await reader.read();
        if(done)break;
        alive();
        if(received+value.byteLength>expected){received=-1;break;}
        data.set(value,received);received+=value.byteLength;onProgress(received);
      }
      if(received!==expected){stop();throw new Error("模型大小與已審核版本不符");}
      return data;
    }catch(error){
      if(error.name==="AbortError"&&!abort.signal.aborted)throw new Error("下載逾時，"+STALL_MS/1000+" 秒沒有收到資料");
      if(error instanceof TypeError)throw new Error("網路連線失敗，模型沒有下載完成");
      throw error;
    }finally{clearTimeout(timer);abort.signal.removeEventListener("abort",stop);}
  }
  async function startEnvironment(){
    try{
      const {createEnvironment}=await import("./environment.mjs");
      if(disposed)return;
      environment=createEnvironment({renderer,tier});
      if(time!==undefined)call(environment,"setTime",time);
      if(weather!==undefined)call(environment,"setWeather",weather);
      applyInteriorLight();
    }catch(error){complain("environment",error);environment=null;}
  }
  async function loadEnvironment(){
    if(!environment)return;
    try{
      await environment.load(abort.signal);
      if(disposed||!environment)return;
      applyInteriorLight();
      await compile(environment.scene,outsideCamera);
    }catch(error){if(!disposed)complain("environment load",error);}
    if(!disposed){updateDisplays();dirty=true;}
  }
  // Runs beside the model download. Without its files, or when they are late, the cockpit keeps the plain look.
  let surfacesClosed=false;
  async function startSurfaces(base,modelHash){
    try{
      const {createSurfaces}=await import("./materials.mjs");
      if(disposed||surfacesClosed)return;
      const created=newSurfaces=createSurfaces({renderer,tier});
      if(await created.load(base.href,{modelHash,signal:abort.signal})&&!disposed&&!surfacesClosed)surfaces=created;else created.dispose();
    }catch(error){complain("surfaces",error);}
  }
  async function finishSurfaces(loading){ // the model is ready: optional files get a moment, not a minute
    call(newSurfaces,"finish",SURFACE_WAIT_MS);
    await Promise.race([loading,new Promise(r=>setTimeout(r,SURFACE_WAIT_MS+1500))]);
    surfacesClosed=true;
  }
  async function startFeedback(meta){
    try{
      const {createFeedback}=await import("./feedback.mjs");
      if(disposed)return;
      feedback=createFeedback({model,meta,getState});
      if(haptics!==undefined)call(feedback,"setHaptics",haptics);
      if(lighting!==undefined)call(feedback,"setLighting",lighting);
      if(night!==null)call(feedback,"setNight",night);
    }catch(error){complain("feedback",error);feedback=null;}
  }
  // Compiles off the main thread where the driver allows it. A lost context would never report completion.
  const compile=(what,view)=>Promise.race([renderer.compileAsync(what,view),new Promise(r=>setTimeout(r,10000))]);
  function sortLayers(){
    glass=false;
    model.traverse(o=>{
      if(!o.isMesh&&!o.isSprite&&!o.isPoints&&!o.isLine)return;
      if([].concat(o.material).some(m=>m.transparent)){o.layers.set(GLASS_LAYER);glass=true;}
      else o.layers.set(OPAQUE_LAYER);
    });
  }
  async function load(){
    const base=new URL("./public/assets/a320/",document.baseURI);
    loadState("loading","正在讀取 A320 駕駛艙清單…");
    const scenery=startEnvironment();
    const manifest=await fetch(new URL("cockpit.opt.json",base),{signal:AbortSignal.any?.([abort.signal,AbortSignal.timeout(STALL_MS)])||abort.signal});
    if(!manifest.ok)throw new Error("控制器清單 HTTP "+manifest.status);
    const meta=await manifest.json();
    if(!Number.isSafeInteger(meta.bytes)||!Array.isArray(meta.parts)||!meta.parts.length)throw new Error("控制器清單無效");
    const surfacesLoading=startSurfaces(base,meta.sha256);
    let shown=0;
    const data=await download(new URL("cockpit.opt.glb",base),meta.bytes,received=>{
      const now=performance.now();
      if(now-shown<200)return;
      shown=now;
      loadState("loading","正在下載 A320 模型 "+mb(received)+" / "+mb(meta.bytes)+" MB（"+Math.min(100,Math.floor(received/meta.bytes*100))+"%）",received/meta.bytes*.9);
    });
    if(disposed)return;
    loadState("loading","模型下載完成，正在解析並送入 GPU…",.92);
    ktx2=new KTX2Loader().setTranscoderPath(TRANSCODER).setWorkerLimit(TIERS[tier].decodeWorkers).detectSupport(renderer);
    // Fail here if the decoder is unreachable: the model loader would only warn and show an untextured cockpit.
    await ktx2.init();
    const gltf=await new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder).parseAsync(data.buffer,base.href);
    ktx2.dispose();ktx2=null; // the workers are no longer needed
    if(disposed)return;
    model=gltf.scene;
    displays=createDisplaySet({anisotropy:TIERS[tier].anisotropy});
    model.traverse(o=>{
      if(!o.isMesh)return;
      if(o.userData.static){o.updateMatrix();o.matrixAutoUpdate=false;}
      const name=getName(o),kind=displayKind[name];
      if(kind){resources.add(o.material);o.material=displays.screen(kind,/2\.screen$|_R\./.test(name)?"fo":"capt");}
    });
    model.updateMatrixWorld(true);
    picker=createPicker({THREE,renderer,model});
    await scenery;await finishSurfaces(surfacesLoading);if(disposed)return;
    call(surfaces,"apply",model,{maxAnisotropy:renderer.capabilities.getMaxAnisotropy()});
    await startFeedback(meta);
    if(disposed)return;
    sortLayers();scene.add(model);scene.updateMatrixWorld(true);
    tuneTextures();updateDisplays();
    setView(getView(),{instant:true});applySize();syncOutsideCamera();
    // Spread texture uploads and shader compilation over many short tasks instead of one long freeze.
    let since=performance.now();
    for(const texture of resources){
      if(!texture.isTexture)continue;
      renderer.initTexture(texture);
      if(performance.now()-since>12){await pause();since=performance.now();if(disposed)return;}
    }
    camera.layers.enable(GLASS_LAYER);
    await compile(scene,camera);
    // A driver that rejects one of the surface shaders would leave the flight deck invisible: step back to simpler ones.
    while(!disposed&&!contextLost&&call(surfaces,"verify")===false)await compile(scene,camera);
    if(environment?.scene)await compile(environment.scene,outsideCamera);
    if(disposed||contextLost)return;
    picker.prepare(camera,width,height);
    call(surfaces,"update");draw();ready=true;restartClock();
    canvas.dataset.surfaces=surfaces?.info.shading||"none"; // for the browser smoke test
    const now=performance.now();report(now);
    loadState("ready","A320 駕駛艙載入完成 · 可點擊控制器，或開啟控制面板操作");
    loadEnvironment(); // scenery arrives afterwards and never blocks the cockpit
  }

  // --- benchmark ----------------------------------------------------------------------------------------------
  // Renders continuously while the captain's head sweeps left and right, with the governor running as in normal use.
  // The result describes this browser on this device only.
  function runBenchmark(seconds=20){
    if(!ready)return Promise.reject(new Error("模型尚未載入，無法測試"));
    if(benchmark)return Promise.reject(new Error("效能測試進行中"));
    finishTransition();readPose();
    const back=Float64Array.from(pose),home=writePose(Float64Array.from(pose),"captain"),meter=createBenchmark();
    const dx=home[3]-home[0],dy=home[4]-home[1],dz=home[5]-home[2];
    return new Promise((resolve,reject)=>{
      let started=0;
      const end=()=>{benchmark=null;orbit.enabled=true;pose.set(back);applyPose();};
      orbit.enabled=false;governor.reset();if(scale!==governor.scale){scale=governor.scale;sizeChanged=true;}
      benchmark={meter,js:0,frames:0,minScale:1,cancel(){end();reject(new Error("效能測試已取消"));},
        move(now){
          if(!started){started=now;previousRender=0;}
          const t=(now-started)/1000;
          if(t>=seconds){
            const run=benchmark,result=meter.result();end();
            resolve({...result,jsMs:Math.round(run.js/Math.max(1,run.frames)*100)/100,seconds,tier,scale,minScale:run.minScale,
              width:canvas.width,height:canvas.height,drawCalls:stats.drawCalls,triangles:stats.triangles,gpu:gpuString});
            return;
          }
          const a=Math.sin(t*.7)*.9,c=Math.cos(a),s=Math.sin(a);
          pose.set(home);pose[3]=home[0]+dx*c-dz*s;pose[4]=home[1]+dy;pose[5]=home[2]+dx*s+dz*c;
          applyPose();
        }};
      restartClock();
    });
  }

  function dispose(){
    if(disposed)return;
    disposed=true;cancelAnimationFrame(raf);abort.abort();benchmark?.cancel();
    observer.disconnect();
    window.removeEventListener("resize",resize);
    document.removeEventListener("visibilitychange",restartClock);
    canvas.removeEventListener("pointerdown",pointerDown);
    canvas.removeEventListener("pointerup",pointerUp);
    canvas.removeEventListener("pointercancel",pointerCancel);
    canvas.removeEventListener("lostpointercapture",pointerCancel);
    canvas.removeEventListener("webglcontextlost",lost);
    canvas.removeEventListener("webglcontextrestored",restored);
    orbit.dispose();ktx2?.dispose();picker?.dispose();
    call(feedback,"dispose");call(newSurfaces,"dispose");displays?.dispose();call(environment,"dispose");
    scene.traverse(o=>{
      if(o.geometry)resources.add(o.geometry);
      for(const m of [].concat(o.material||[]))resources.add(m);
    });
    resources.forEach(r=>{
      if(r.isMaterial)for(const v of Object.values(r))if(v?.isTexture)v.dispose();
      r.dispose();
    });
    // A retry builds a new renderer on the same canvas and context, which must start from default state.
    if(!contextLost)renderer.resetState();
    renderer.dispose();
  }
  return {
    load,setView,setInsets,updateDisplays,invalidate,setTier,runBenchmark,dispose,
    setTime(hours){time=hours;call(environment,"setTime",hours);applyInteriorLight();updateDisplays();dirty=true;},
    setWeather(value){weather=value;call(environment,"setWeather",value);applyInteriorLight();updateDisplays();dirty=true;},
    /** Moves the 3D button or knob and vibrates. act() must call it, so panel buttons and 3D picks behave alike. */
    press(id,direction=1){call(feedback,"press",id,direction);dirty=true;},
    setHaptics(on){haptics=on;call(feedback,"setHaptics",on);},
    setLighting(value){lighting=value;call(feedback,"setLighting",value);lightSurfaces();dirty=true;},
    getStats(){stats.surfaces=surfaces?.info||null;return stats;}
  };
}
