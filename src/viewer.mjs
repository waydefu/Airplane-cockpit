// SPDX-License-Identifier: GPL-2.0-only
import * as THREE from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {KTX2Loader} from "three/addons/loaders/KTX2Loader.js";
import {MeshoptDecoder} from "three/addons/libs/meshopt_decoder.module.js";
import {writePose} from "./views.mjs";
import {isOutside} from "./views-outside.mjs";
import {createViewerCamera} from "./viewer-camera.mjs";
import {displayKind,getName,createPicker,createTapDetector,PICK_RADIUS} from "./interaction.mjs";
import {createDisplaySet} from "./displays.mjs";
import {TIERS,detectTier,pixelRatio,createFrameLimiter,createGovernor,createBenchmarkRun} from "./performance.mjs";
import {download,readList} from "./download.mjs";
import {createCockpitLight} from "./viewer-light.mjs";
import {createOutsideStage} from "./viewer-outside.mjs";
const OPAQUE_LAYER=0,GLASS_LAYER=1;
const REPORT_MS=500,SURFACE_WAIT_MS=3000;
const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
const mb=bytes=>(bytes/1048576).toFixed(1);
// The transcoder comes from the same pinned three.js version as everything else in the import map.
const TRANSCODER=import.meta.resolve?.("three/addons/libs/basis/")||"https://cdn.jsdelivr.net/npm/three@0.186.1/examples/jsm/libs/basis/";
/**
 * getView(): the inside view to start with. onPlace("inside" | "outside") reports a cut between the two.
 * progress: see progress-logic.mjs, told about the downloads for the outside views. onPart(part | null): an outside
 * part was tapped, {name, text, door?}. settings (all optional): {tier, time, weather, haptic, lookGrab,
 * lighting:{panel,flood}, transitions:false}
 */
export function createViewer({canvas,getState,act,notify,loadState,onFrame,getView,onPlace,progress,onPart,settings={}}){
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
  const light=createCockpitLight({scene,layers:[OPAQUE_LAYER,GLASS_LAYER]});
  const camera=new THREE.PerspectiveCamera(76,1,.015,12);
  const outsideCamera=new THREE.PerspectiveCamera(76,1,1,60000);

  let model=null,glass=false,ready=false,disposed=false,raf=0,contextLost=false,dirty=true,sizeChanged=true;
  let environment=null,feedback=null,surfaces=null,newSurfaces=null,picker=null,ktx2=null,night=null,width=1,height=1,scale=1,benchmark=null;
  let time=settings.time,weather=settings.weather,haptics=settings.haptic,lighting=settings.lighting;
  let displays=null,viewTurn=0;
  const abort=new AbortController(),resources=new Set();
  const invalidate=()=>{dirty=true;};

  // --- camera -------------------------------------------------------------------------------------------------
  const reducedMotion=matchMedia("(prefers-reduced-motion:reduce)");
  const cameras=createViewerCamera({canvas,near:camera,far:outsideCamera,grab:!!settings.lookGrab,
    mayMove:()=>ready&&settings.transitions!==false,onChange:invalidate});
  function setPlace(on){
    if(stage.active===on)return;
    stage.setActive(on);if(!on)updateDisplays();
    dirty=true;onPlace?.(on?"outside":"inside");
  }
  /** Inside views change at once. For an outside view a promise tells whether it was reached: the first one has to load. */
  function setView(id,{instant=false}={}){
    const turn=++viewTurn;
    if(isOutside(id))return showOutside(id,turn);
    setPlace(false);cameras.showInside(id,{instant});
    return true;
  }
  async function showOutside(id,turn){
    if(!ready||contextLost)throw new Error("3D 駕駛艙尚未就緒");
    await stage.prepare(environment);
    if(turn!==viewTurn||disposed||contextLost)return false; // the user has chosen something else meanwhile
    cameras.showOutside(id);setPlace(true);
    return true;
  }
  const stage=createOutsideStage({renderer,camera:outsideCamera,compile,getState,progress,
    getOptions:()=>({tier,ambientMotion:!reducedMotion.matches})});
  const motionChanged=()=>{stage.setAmbientMotion(!reducedMotion.matches);call(environment,"setAmbientMotion",!reducedMotion.matches);};
  reducedMotion.addEventListener("change",motionChanged);
  setView("captain",{instant:true});

  // --- drawing buffer -----------------------------------------------------------------------------------------
  const limiter=createFrameLimiter();
  let governor=createGovernor({tier});
  // Only ever called right before a frame is drawn in the same task, so a resized (cleared) buffer is never shown.
  function applySize(){
    sizeChanged=false;dirty=true;
    width=canvas.clientWidth||innerWidth;height=canvas.clientHeight||innerHeight;
    renderer.setPixelRatio(pixelRatio({tier,devicePixelRatio:window.devicePixelRatio,width,height,scale}));
    renderer.setSize(width,height,false);
    cameras.resize(width,height);
  }
  const resize=()=>{sizeChanged=true;};
  const observer=new ResizeObserver(resize);observer.observe(canvas);
  window.addEventListener("resize",resize);
  function setTier(next){
    const value=TIERS[next]?next:automaticTier;
    if(value===tier)return;
    tier=value;governor=createGovernor({tier});scale=governor.scale;sizeChanged=true;
    call(environment,"setTier",tier);call(surfaces,"setTier",tier);stage.setTier(tier);
    if(model)tuneTextures();
  }

  // --- pointer ------------------------------------------------------------------------------------------------
  const taps=createTapDetector(canvas,{
    // The press already asks the GPU what is there; by the time of the release the answer is ready.
    onDown({x,y,width,height},pointerType){
      if(!picker||contextLost||benchmark)return null;
      cameras.finish();
      if(!stage.active)picker.begin(camera,x,y,width,height,PICK_RADIUS[pointerType]||PICK_RADIUS.mouse);
      return stage.active?"outside":"inside";
    },
    onTap({x,y,width,height},pressedIn,shiftKey){
      if(!picker||contextLost||pressedIn!==(stage.active?"outside":"inside"))return;
      if(stage.active){onPart?.(stage.pick(x/width*2-1,1-y/height*2));return;}
      const hit=picker.end();
      if(!hit)return;
      if(hit.control)act(hit.control,shiftKey?-1:1); // act() reports back through press() and updateDisplays()
      else notify(hit.name+" · 此部件僅供檢視（尚未接入控制功能）");
    }
  });

  // --- lifecycle ----------------------------------------------------------------------------------------------
  const lost=e=>{
    e.preventDefault();contextLost=true;picker?.contextLost();
    loadState("error","GPU 渲染中斷，請等待恢復或重新載入");
    if(stage.active)setView(getView(),{instant:true});
    stage.reset();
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
  function applyInteriorLight(){
    const l=call(environment,"getInteriorLight");
    if(!l)return;
    light.apply(l);
    if(night!==!!l.isNight){night=!!l.isNight;call(feedback,"setNight",night);}
    lightSurfaces(l);
  }
  function lightSurfaces(l=call(environment,"getInteriorLight")){
    if(surfaces)call(surfaces,"setLight",light.surfaceLight(l,call(feedback,"getLevels")));
  }
  // --- frame loop ---------------------------------------------------------------------------------------------
  const stats={drawCalls:0,triangles:0,textures:0,geometries:0,fps:null,scale:1,tier,jsMs:0,idle:true,
    width:0,height:0,gpu:gpuString,
    passes:{cockpit:{calls:0,triangles:0},environment:{calls:0,triangles:0},glass:{calls:0,triangles:0},outside:{calls:0,triangles:0}}};
  let previousFrame=0,previousRender=0,lastReport=0,reportFrames=0,reportTime=0,lastDisplays=0;
  function restartClock(){previousFrame=0;previousRender=0;limiter.reset();dirty=true;}
  function pass(name,passScene,passCamera,near,far){
    const info=renderer.info.render,calls=info.calls,triangles=info.triangles,out=stats.passes[name];
    gl.depthRange(near,far);
    renderer.render(passScene,passCamera);
    out.calls=info.calls-calls;out.triangles=info.triangles-triangles;
  }
  function draw(){
    renderer.info.reset();
    for(const p of Object.values(stats.passes))p.calls=p.triangles=0;
    renderer.clear();
    if(stage.active)pass("outside",stage.scene,outsideCamera,0,1);else drawInside();
    gl.depthRange(0,1);
    const info=renderer.info;
    stats.drawCalls=info.render.calls;stats.triangles=info.render.triangles;
    stats.textures=info.memory.textures;stats.geometries=info.memory.geometries;
    stats.width=canvas.width;stats.height=canvas.height;stats.scale=scale;stats.tier=tier;
  }
  function drawInside(){
    scene.updateMatrixWorld();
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
    if(benchmark){if(!benchmark.move(now))benchmark.finish();}else cameras.update(now,dt);
    if(call(environment,"update",dt,outsideCamera)){dirty=true;applyInteriorLight();}
    if(stage.active){if(stage.update(dt,cameras.target))dirty=true;}
    else{
      if(now-lastDisplays>=REPORT_MS){lastDisplays=now;paintDisplays();} // some pages change with time
      if(call(feedback,"update",dt))dirty=true;
      if(call(surfaces,"update"))dirty=true; // now and then redraws its sun map, so it must run outside draw()
    }
    if(!dirty){
      previousRender=0;
      if(!stats.idle&&now-lastReport>=REPORT_MS)report(now);
      return;
    }
    if(previousRender){
      // Only gaps between back-to-back frames say anything about speed.
      const gap=now-previousRender;
      reportFrames++;reportTime+=gap;
      benchmark?.run.addGap(gap);
      const next=governor.sample(gap);
      if(next!==null&&next!==scale){scale=next;applySize();}
    }
    dirty=false;previousRender=now;
    draw();
    const spent=performance.now()-began;
    stats.jsMs+=(spent-stats.jsMs)*.1;
    benchmark?.run.addWork(spent,scale);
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
  /** Call after every change of the state. Asks for a new picture only if something visible changed. */
  function updateDisplays(){
    if(stage.active){stage.setState();return;} // the flight deck is brought up to date when the user comes back in
    paintDisplays();
    if(call(feedback,"sync",getState())){lightSurfaces();dirty=true;}
  }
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
  async function startEnvironment(){
    try{
      const {createEnvironment}=await import("./environment.mjs");
      if(disposed)return;
      environment=createEnvironment({renderer,tier,progress});motionChanged();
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
  function compile(what,view){return Promise.race([renderer.compileAsync(what,view),new Promise(r=>setTimeout(r,10000))]);}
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
    const meta=await readList(new URL("cockpit.opt.json",base),abort.signal);
    if(!Number.isSafeInteger(meta.bytes)||!Array.isArray(meta.parts)||!meta.parts.length)throw new Error("控制器清單無效");
    const surfacesLoading=startSurfaces(base,meta.sha256);
    let shown=0;
    const data=await download(new URL("cockpit.opt.glb",base),{bytes:meta.bytes,sha256:meta.sha256,signal:abort.signal,onProgress(received){
      const now=performance.now();
      if(now-shown<200)return;
      shown=now;
      loadState("loading","正在下載 A320 模型 "+mb(received)+" / "+mb(meta.bytes)+" MB（"+Math.min(100,Math.floor(received/meta.bytes*100))+"%）",received/meta.bytes*.9);
    }});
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
    picker=createPicker({THREE,renderer,model,meta,getState});
    await scenery;await finishSurfaces(surfacesLoading);if(disposed)return;
    call(surfaces,"apply",model,{maxAnisotropy:renderer.capabilities.getMaxAnisotropy()});
    await startFeedback(meta);
    if(disposed)return;
    sortLayers();scene.add(model);scene.updateMatrixWorld(true);
    tuneTextures();updateDisplays();lightSurfaces();
    setView(getView(),{instant:true});applySize();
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
  // Renders continuously while the camera sweeps around in the present place, with the governor running as in normal
  // use. The result describes this browser on this device only.
  function runBenchmark(seconds=20){
    if(!ready)return Promise.reject(new Error("模型尚未載入，無法測試"));
    if(benchmark)return Promise.reject(new Error("效能測試進行中"));
    const camera=cameras.borrow(),place=stage.active?"outside":"inside",home=Float64Array.from(camera.pose);
    if(place==="inside")writePose(home,"captain");
    return new Promise((resolve,reject)=>{
      const run=createBenchmarkRun({seconds,home,outside:stage.active});
      const end=()=>{benchmark=null;camera.giveBack();};
      governor.reset();if(scale!==governor.scale){scale=governor.scale;sizeChanged=true;}
      benchmark={run,cancel(){end();reject(new Error("效能測試已取消"));},
        move(now){if(!run.move(now,camera.pose))return false;camera.apply();return true;},
        finish(){
          end();
          resolve({...run.result(),place,tier,scale,width:canvas.width,height:canvas.height,
            drawCalls:stats.drawCalls,triangles:stats.triangles,gpu:gpuString});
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
    canvas.removeEventListener("webglcontextlost",lost);
    canvas.removeEventListener("webglcontextrestored",restored);
    cameras.dispose();taps.dispose();ktx2?.dispose();picker?.dispose();
    reducedMotion.removeEventListener("change",motionChanged);stage.dispose();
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
    load,setView,setInsets:cameras.setInsets,updateDisplays,invalidate,setTier,runBenchmark,dispose,
    setTime(hours){time=hours;call(environment,"setTime",hours);applyInteriorLight();updateDisplays();dirty=true;},
    setWeather(value){weather=value;call(environment,"setWeather",value);applyInteriorLight();updateDisplays();dirty=true;},
    /** Moves the 3D button or knob and vibrates. act() must call it, so panel buttons and 3D picks behave alike. */
    press(id,direction=1){call(feedback,"press",id,direction);dirty=true;},
    setHaptics(on){haptics=on;call(feedback,"setHaptics",on);},
    /** true: dragging moves the picture along; false: dragging points where to look. */
    setLookGrab:cameras.setGrab,
    setLighting(value){lighting=value;call(feedback,"setLighting",value);lightSurfaces();dirty=true;},
    getStats(){stats.surfaces=surfaces?.info||null;return stats;}
  };
}
