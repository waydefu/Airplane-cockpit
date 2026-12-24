// SPDX-License-Identifier: GPL-2.0-only
import * as THREE from "three";
import {writePose} from "./views.mjs";
import {isOutside} from "./views-outside.mjs";
import {createViewerCamera} from "./viewer-camera.mjs";
import {displayKind,getName,createPicker} from "./interaction.mjs";
import {createPointer} from "./pointer.mjs";
import {createMarkers} from "./markers.mjs";
import {createPlaces} from "./aim-logic.mjs";
import {createDisplaySet} from "./displays.mjs";
import {createScreens} from "./viewer-screens.mjs";
import {createEnvironment} from "./environment.mjs";
import {createFeedback} from "./feedback.mjs";
import {createTextures} from "./textures.mjs";
import {loadCockpitModel} from "./cockpit-model.mjs";
import {loadSurfaces} from "./viewer-surfaces.mjs";
import {TIERS,detectTier,pixelRatio,createFrameLimiter,createGovernor,createBenchmarkRun} from "./performance.mjs";
import {readList} from "./download.mjs";
import {createCockpitLight} from "./viewer-light.mjs";
import {createOutsideStage} from "./viewer-outside.mjs";
import {createBackdrop} from "./viewer-backdrop.mjs";
import {createViewerPose} from "./viewer-pose.mjs";
import {dropUploaded,isReleased,setAnisotropy,shapesOnGpu} from "./gpu-only.mjs";
import {picturesOf} from "./picture-levels.mjs";
const OPAQUE_LAYER=0,GLASS_LAYER=1;
const REPORT_MS=500;
const WELCOME_MS=2500; // how long the first picture shows what can be operated
const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
const BACKGROUND=0x091820;
/**
 * getView(): the inside view to start with. onPlace("inside" | "outside", view) reports a cut between the two, and every
 * outside view that has been reached. progress: see progress-logic.mjs; every download reports there, and a part that
 * failed says why and how to try again. importOutside(): fetches and imports outside.mjs, see code.mjs. onPart(part |
 * null): an outside part was tapped, {name, text, door?}. onScreen(what): a tablet was touched, see viewer-screens.mjs.
 * onGrip: {select, turn, tag, closer, moved, resized}, what the finger does to a selected control: see pointer.mjs, and
 * onCloser and onMoved of viewer-camera.mjs; resized() when the picture has another width. askView(id): the user wants that outside view once
 * more, after a failure. onRestored(gone): the graphics context is back, and the view is inside. gone: what was on the GPU
 * has no copy in the page (gpu-only.mjs) or loading was cut short, so that only a new viewer helps. settings (all optional):
 * {tier, time, weather, haptic, lookGrab, lighting:{panel,flood}, transitions:false, marksSeen: true to start without
 * showing what can be operated}. runner: lets time pass and the aircraft move, see runner.mjs.
 */
export function createViewer({canvas,getState,act,notify,loadState,progress,importOutside,onFrame,getView,onPlace,onPart,onScreen,onGrip,askView,onRestored,runner,settings={}}){
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:"high-performance"});
  const gl=renderer.getContext();
  renderer.autoClear=false;renderer.info.autoReset=false;
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;
  renderer.setClearColor(BACKGROUND);
  const mobile=navigator.userAgentData?.mobile??/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  const gpuInfo=gl.getExtension("WEBGL_debug_renderer_info");
  const gpuString=String(gl.getParameter(gpuInfo?gpuInfo.UNMASKED_RENDERER_WEBGL:gl.RENDERER)||"");
  const automaticTier=detectTier({gpuString,mobile,deviceMemory:navigator.deviceMemory});
  let tier=TIERS[settings.tier]?settings.tier:automaticTier;

  const scene=new THREE.Scene();
  scene.matrixWorldAutoUpdate=false; // updated once per frame below instead of once per pass
  const light=createCockpitLight({scene,layers:[OPAQUE_LAYER,GLASS_LAYER]}),backdrop=createBackdrop(scene);
  const camera=new THREE.PerspectiveCamera(76,1,.015,12);
  const outsideCamera=new THREE.PerspectiveCamera(76,1,1,60000);
  const reducedMotion=matchMedia("(prefers-reduced-motion:reduce)");
  const craft=createViewerPose({far:outsideCamera,canvas,getState,runner,isStill:()=>reducedMotion.matches}),{outlook}=craft;

  let model=null,glass=false,ready=false,disposed=false,raf=0,contextLost=false,dirty=true,sizeChanged=true;
  let environment=null,pavement=null,feedback=null,surfaces=null,picker=null,markers=null,textures=null,night=null,width=1,height=1,scale=1,benchmark=null;
  let time=settings.time,weather=settings.weather,haptics=settings.haptic,lighting=settings.lighting;
  let displays=null,screens=null,viewTurn=0;
  const abort=new AbortController(),resources=new Set();
  const invalidate=()=>{dirty=true;};

  // --- camera -------------------------------------------------------------------------------------------------
  const cameras=createViewerCamera({canvas,near:camera,far:outsideCamera,grab:!!settings.lookGrab,
    mayMove:()=>ready&&settings.transitions!==false,onChange:invalidate,onCloser:onGrip.closer,onMoved:onGrip.moved});
  function leaveOutside(){stage.setActive(false);textures.levels.go("inside");updateDisplays();dirty=true;}
  /**
   * Inside views change at once; closer: see showInside() of viewer-camera.mjs. For an outside view a promise tells
   * whether it was reached: the first one has to load.
   */
  function setView(id,{instant=false,closer=null}={}){
    const turn=++viewTurn;
    pointer.leave();
    if(isOutside(id))return showOutside(id,turn);
    const back=stage.active;if(back)leaveOutside();
    cameras.showInside(id,{instant,closer});
    if(back)onPlace?.("inside"); // once the eye is there, see get eye()
    return true;
  }
  /** turn: tells whether the user has chosen another view while this one was loading, or before it was tried again. */
  async function showOutside(id,turn){
    if(!ready||contextLost)throw Object.assign(new Error("3D 駕駛艙尚未就緒"),{name:"AbortError"});
    // The button opens the view as if it had been chosen again. When the connection returns by itself, the user may be
    // busy in the cockpit: then the aircraft is only fetched.
    const again=automatic=>automatic||turn!==viewTurn?stage.prepare(environment,again).catch(()=>{}):askView(id);
    await stage.prepare(environment,again);
    if(turn!==viewTurn||disposed||contextLost)return false;
    pointer.leave();cameras.showOutside(id);stage.setActive(true);textures.levels.go("outside");dirty=true;onPlace?.("outside",id);
    return true;
  }
  const stage=createOutsideStage({renderer,camera:outsideCamera,craft,compile,importOutside,getState,progress,
    getOptions:()=>({tier,ambientMotion:!reducedMotion.matches,pictures:textures})});
  const motionChanged=()=>{stage.setAmbientMotion(!reducedMotion.matches);call(environment,"setAmbientMotion",!reducedMotion.matches);};
  reducedMotion.addEventListener("change",motionChanged);
  const pointer=createPointer({canvas,cameras,getState,isUsable:()=>ready&&!contextLost&&!benchmark,isOutside:()=>stage.active,
    tapOutside:(x,y)=>onPart?.(stage.pick(x/width*2-1,1-y/height*2)),on:{act,notify,part:touchPart,...onGrip}});
  setView("captain",{instant:true});

  // --- drawing buffer -----------------------------------------------------------------------------------------
  const limiter=createFrameLimiter();
  let governor=createGovernor({tier});
  // Only ever called right before a frame is drawn in the same task, so a resized (cleared) buffer is never shown.
  function applySize(){
    sizeChanged=false;dirty=true;const before=width;
    width=canvas.clientWidth||innerWidth;height=canvas.clientHeight||innerHeight;
    renderer.setPixelRatio(pixelRatio({tier,devicePixelRatio:window.devicePixelRatio,width,height,scale}));
    renderer.setSize(width,height,false);
    cameras.resize(width,height);
    if(ready&&width!==before)onGrip.resized?.(); // on a turned phone the bar lies elsewhere
  }
  const resize=()=>{sizeChanged=true;};
  const observer=new ResizeObserver(resize);observer.observe(canvas);
  window.addEventListener("resize",resize);
  function setTier(next){
    const value=TIERS[next]?next:automaticTier;
    if(value===tier)return;
    tier=value;governor=createGovernor({tier});scale=governor.scale;sizeChanged=true;
    call(environment,"setTier",tier);call(surfaces,"setTier",tier);stage.setTier(tier);screens?.setTier(tier);
    if(model)tuneTextures();
  }

  // --- pointer ------------------------------------------------------------------------------------------------
  /** Everything a finger needs once the model is there. The rings are part of the last pass, over the window glass. */
  function startPointer(meta){
    const places=createPlaces(meta),view={pose:cameras.pose,size:{width,height},ratio:1};
    markers=createMarkers({scene,layer:GLASS_LAYER,places,getState,onChange:invalidate,isStill:()=>reducedMotion.matches,
      getView:()=>{view.size.width=width;view.size.height=height;view.ratio=renderer.getPixelRatio();return view;}});
    pointer.start({places,markers,picker:{begin:(x,y,radius)=>picker.begin(camera,x,y,width,height,radius),end:()=>picker.end()},
      feel:{hold:(id,on)=>{call(feedback,"hold",id,on);dirty=true;},selected:()=>call(feedback,"selected")}});
  }

  // --- lifecycle ----------------------------------------------------------------------------------------------
  const lost=e=>{
    e.preventDefault();contextLost=true;pointer.leave();picker?.contextLost();
    loadState("error","GPU 渲染中斷，請等待恢復或重新載入");
    if(stage.active)setView(getView(),{instant:true});
    stage.reset();
  };
  const restored=()=>{
    if(isReleased()||!ready){onRestored?.(true);return;} // nothing is drawn here any more
    contextLost=false;sizeChanged=true;restartClock();
    updateDisplays();loadState("ready","A320 駕駛艙已恢復");onRestored?.(false);
  };
  canvas.addEventListener("webglcontextlost",lost);
  canvas.addEventListener("webglcontextrestored",restored);
  const shown=()=>{restartClock();if(ready)updateDisplays();};
  document.addEventListener("visibilitychange",shown);

  // A part that throws must not take the cockpit with it. What went wrong is listed under diagnostics.
  const complained=new Set();
  function complain(what,error){
    if(complained.has(what))return;
    complained.add(what);progress.problem(what,error);console.warn("[viewer] "+what+": "+(error?.message||error));
  }
  function call(target,method,a,b,c){
    if(!target||typeof target[method]!=="function")return undefined;
    try{return target[method](a,b,c);}catch(error){complain(method,error);return undefined;}
  }

  // --- interior light -----------------------------------------------------------------------------------------
  const interiorLight=()=>craft.lightInside(call(environment,"getInteriorLight"));
  function applyInteriorLight(){
    const l=interiorLight();
    if(!l)return;
    light.apply(l);
    if(night!==!!l.isNight){night=!!l.isNight;backdrop.setNight(night);call(feedback,"setNight",night);}
    lightSurfaces(l);
  }
  function lightSurfaces(l=interiorLight()){
    if(surfaces)call(surfaces,"setLight",light.surfaceLight(l,call(feedback,"getLevels")));
  }
  // --- frame loop ---------------------------------------------------------------------------------------------
  const stats={drawCalls:0,triangles:0,textures:0,geometries:0,fps:null,scale:1,tier,jsMs:0,idle:true,
    width:0,height:0,gpu:gpuString,
    passes:{cockpit:{calls:0,triangles:0},environment:{calls:0,triangles:0},glass:{calls:0,triangles:0},outside:{calls:0,triangles:0}}};
  let previousFrame=0,previousRender=0,lastReport=0,reportFrames=0,reportTime=0,lastDisplays=0,wasMoving=false;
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
    craft.look(!stage.active);renderer.setClearColor(outlook.open?BACKGROUND:backdrop.colour);renderer.clear();
    if(stage.active){pass("outside",stage.scene,craft.camera,0,1);call(environment,"drawn");}else drawInside();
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
    if(environment?.scene&&outlook.open){
      if(environment.scene.background)environment.scene.background=null; // would erase the cockpit
      try{pass("environment",environment.scene,craft.camera,.1,1);environment.drawn();}
      catch(error){complain("environment render",error);environment=null;}
    }
    if(glass||markers?.visible){camera.layers.set(GLASS_LAYER);pass("glass",scene,camera,0,.1);}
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
    const passed=previousFrame?Math.min(1,(now-previousFrame)/1000):0,dt=Math.min(.1,passed);previousFrame=now; // what moves takes short steps; what is loading keeps to the clock
    if(sizeChanged)applySize();
    const moved=craft.step(now); // before anything asks where the aircraft is
    if(benchmark){dirty=true;if(!benchmark.move(now))benchmark.finish();}else cameras.update(now,dt); // the test never pauses
    if(stage.active&&stage.hold(cameras.target))dirty=true;
    craft.look(!stage.active);
    if(moved&&outlook.open)dirty=true;
    const relit=call(environment,"update",passed,craft.camera,outlook);if(relit)dirty=true;
    if(craft.sunMoves(dt,moved)||relit)applyInteriorLight();
    if(stage.active){if(stage.update(dt,outlook,moved))dirty=true;}
    else{
      // Some pages change with time. While the aircraft moves they all do: one picture of them in each of ours at most.
      const moving=craft.moving,due=moving||wasMoving||now-lastDisplays>=REPORT_MS,painted=due&&paintDisplays(now);
      if(due)lastDisplays=now;
      wasMoving=moving;
      if(call(feedback,"update",dt))dirty=true;
      markers.update(now);
      if(call(surfaces,"update",now,craft.sunGap(painted),craft.sunBlend))dirty=true; // now and then redraws its sun map, so it must run outside draw()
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
  const shownState={}; // reused: a moving aircraft asks for it in every picture
  function displayState(){
    const state=getState(),info=environment?.info;
    if(!info)return state;
    const minutes=Number.isFinite(time)?Math.floor(time*60)%1440:null;
    const two=v=>String(v).padStart(2,"0");
    const clock=m=>minutes===null?null:two(Math.floor(m/60)%24)+":"+two(m%60);
    return Object.assign(shownState,state,{scene:{...info,timeText:clock(minutes+960),localText:clock(minutes)}}); // timeText: UTC, 8 hours behind Taipei
  }
  /** True if a picture was sent to the graphics processor. In motion the windows and tablets take turns with the displays. */
  function paintDisplays(now=performance.now()){
    if(!displays)return false;
    const state=displayState(),moving=craft.moving;let some=false;
    try{some=displays.update(state,now,moving?screens.rows:undefined);}catch(error){complain("displays",error);}
    if(!moving&&call(screens,"update",state,now))some=true;
    if(some)dirty=true;
    return some;
  }
  /**
   * A tap on something that is no control, at x, y in CSS pixels. True: a tablet has taken it, and nothing else may
   * follow. Otherwise what there is to say about the part, for example the reading of a small window, or "".
   */
  function touchPart(name,x,y){
    const touched=screens?.tap(camera,x/width*2-1,1-y/height*2,name,displayState());
    if(!touched||touched.say)return touched?.say||"";
    if(!touched.missed)onScreen?.(touched);
    return true;
  }
  /** Call after every change of the state. Asks for a new picture only if something visible changed. */
  function updateDisplays(){
    if(document.hidden&&ready)return; // done when the page is looked at again
    if(stage.active){stage.setState();return;} // the flight deck is brought up to date when the user comes back in
    if(!craft.moving)paintDisplays(); // else the frame loop does it
    if(call(feedback,"sync",getState())){lightSurfaces();dirty=true;}
    markers?.refresh();
  }
  function tuneTextures(){
    const wanted=Math.min(renderer.capabilities.getMaxAnisotropy(),TIERS[tier].anisotropy);
    model.traverse(o=>{
      for(const m of [].concat(o.material||[]))for(const v of Object.values(m)){
        if(!v?.isTexture)continue;
        resources.add(v);
        if(!v.isCanvasTexture)setAnisotropy(renderer,v,wanted);
      }
    });
    dirty=true;
  }
  function startEnvironment(){
    try{
      environment=createEnvironment({renderer,tier,textures,progress,ship:craft.ship,onGroup:showEnvironment});motionChanged();if(pavement)void environment.pave(pavement);
      if(time!==undefined)call(environment,"setTime",time);
      if(weather!==undefined)call(environment,"setWeather",weather);
      applyInteriorLight();
    }catch(error){complain("environment",error);environment=null;}
  }
  /** Another part of the scenery has arrived. */
  async function showEnvironment(){
    applyInteriorLight();updateDisplays();
    try{await compile(environment.scene,craft.camera);}catch(error){if(!disposed)complain("environment shaders",error);}
    dirty=true;
  }
  /** The large pictures of the cockpit, after a start with small ones. */
  async function sharpenCockpit(sharpen,texturesOf,onSharp){
    try{if(await sharpen(textures,texturesOf))onSharp();else if(!disposed)progress.offer("sharp");}
    catch(error){
      if(disposed)return;
      if(error.damaged)progress.offer("sharp","有新版本");
      else progress.fail("sharp",error,()=>sharpenCockpit(sharpen,texturesOf,onSharp));
    }
  }
  function startFeedback(meta){
    try{
      feedback=createFeedback({model,meta,getState});
      if(haptics!==undefined)call(feedback,"setHaptics",haptics);
      if(lighting!==undefined)call(feedback,"setLighting",lighting);
      if(night!==null)call(feedback,"setNight",night);
      progress.done("controls");
    }catch(error){complain("feedback",error);progress.fail("controls",error);feedback=null;}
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
  /** Lists the textures made from one picture of the model file; copies with other settings share its source. */
  function imageTextures({parser}){
    const sources=new Map();
    for(const [texture,at] of parser.associations)if(texture.isTexture&&at?.textures!==undefined)sources.set(texture.source,parser.json.textures[at.textures].extensions.KHR_texture_basisu.source);
    return index=>[...resources].filter(r=>r.isTexture&&sources.get(r.source)===index);
  }
  /** Before the file has been checked, a picture that cannot be decoded may mean damage. */
  async function buildModel(buffer,base,checked){
    const {gltf,missing}=await textures.model(buffer,base.href);
    if(missing){if(!checked)throw missing;complain("座艙圖片",missing);}
    return gltf;
  }
  async function load(){
    const base=new URL("./public/assets/a320/",document.baseURI),signal=abort.signal;
    const sharp=place=>place==="inside"?"sharp":"outside-sharp";
    textures=createTextures({renderer,workers:TIERS[tier].decodeWorkers,onChange:invalidate,
      onFail:(place,error,again)=>progress.fail(sharp(place),error,again),onDone:place=>progress.done(sharp(place))});
    startEnvironment();
    // Fails here if the decoder is unreachable: the model loader would only warn and show an untextured cockpit.
    const [meta]=await Promise.all([readList(new URL("cockpit.opt.json",base),signal),textures.ready()]);
    if(!Number.isSafeInteger(meta.bytes)||!Array.isArray(meta.parts)||!meta.parts.length)throw new Error("控制器清單無效");
    const surfacesLoading=loadSurfaces({renderer,getTier:()=>tier,base,modelHash:meta.sha256,signal,progress}).then(made=>{surfaces=made;});
    const file={url:new URL("cockpit.opt.glb",base),bytes:meta.bytes,sha256:meta.sha256,what:"座艙模型"};
    const {model:gltf,sharpen}=await loadCockpitModel(file.url,meta,{signal,progress,build:(buffer,checked)=>buildModel(buffer,base,checked)});
    if(disposed)return;
    model=gltf.scene;
    displays=createDisplaySet({anisotropy:TIERS[tier].anisotropy});
    model.traverse(o=>{
      if(!o.isMesh)return;
      if(o.userData.static){o.updateMatrix();o.matrixAutoUpdate=false;}
      const name=getName(o),kind=displayKind[name];
      if(kind){resources.add(o.material);o.material=displays.screen(kind,/2\.screen$|_R\./.test(name)?"fo":"capt");}
    });
    screens=createScreens({tier,anisotropy:TIERS[tier].anisotropy,onBroken:(what,error)=>complain("screen "+what,error)});
    model.add(...screens.meshes);
    model.updateMatrixWorld(true);
    picker=createPicker({THREE,renderer,model,meta,getState});
    await surfacesLoading;if(disposed)return;
    call(surfaces,"apply",model,{maxAnisotropy:renderer.capabilities.getMaxAnisotropy()});
    startFeedback(meta);
    startPointer(meta);
    sortLayers();scene.add(model);scene.updateMatrixWorld(true);
    shapesOnGpu(model);tuneTextures();updateDisplays();lightSurfaces();
    applySize();setView(getView(),{instant:true}); // in this order: a tablet is framed for the proportions of the picture
    // Spread texture uploads and shader compilation over many short tasks instead of one long freeze.
    let since=performance.now();
    for(const texture of resources){
      if(!texture.isTexture)continue;
      renderer.initTexture(texture);
      if(performance.now()-since>12){await pause();since=performance.now();if(disposed)return;}
    }
    const pictures=[...resources].filter(r=>r.isTexture);dropUploaded(pictures);
    camera.layers.enable(GLASS_LAYER);
    await compile(scene,camera);
    // A driver that rejects one of the surface shaders would leave the flight deck invisible: step back to simpler ones.
    while(!disposed&&!contextLost&&call(surfaces,"verify")===false)await compile(scene,camera);
    if(environment?.scene)await compile(environment.scene,craft.camera);
    if(disposed||contextLost)return;
    picker.prepare(camera,width,height);
    call(surfaces,"update");draw();ready=true;restartClock();if(!settings.marksSeen)markers.showAll(WELCOME_MS);
    canvas.dataset.surfaces=surfaces?.info.shading||"none"; // for the browser smoke test
    report(0); // and again with the first picture of the frame loop
    loadState("ready","A320 駕駛艙載入完成 · 可點擊控制器，或開啟控制面板操作");
    // The rest arrives afterwards and never blocks the cockpit.
    void environment?.load(signal);
    const entries=picturesOf(gltf,pictures),onSharp=()=>textures.levels.add("inside",file,entries);
    if(sharpen)void sharpenCockpit(sharpen,imageTextures(gltf),onSharp);else onSharp();
  }

  // --- benchmark ----------------------------------------------------------------------------------------------
  // Renders continuously while the camera sweeps around in the present place, with the governor running as in normal
  // use. The result describes this browser on this device only.
  function runBenchmark(seconds=20){
    if(!ready)return Promise.reject(new Error("模型尚未載入，無法測試"));
    if(benchmark)return Promise.reject(new Error("效能測試進行中"));
    pointer.leave();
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
    document.removeEventListener("visibilitychange",shown);
    canvas.removeEventListener("webglcontextlost",lost);
    canvas.removeEventListener("webglcontextrestored",restored);
    cameras.dispose();pointer.dispose();markers?.dispose();textures?.dispose();picker?.dispose();
    reducedMotion.removeEventListener("change",motionChanged);stage.dispose();
    call(feedback,"dispose");call(surfaces,"dispose");displays?.dispose();screens?.dispose();call(environment,"dispose");
    scene.traverse(o=>{
      if(o.geometry)resources.add(o.geometry);
      for(const m of [].concat(o.material||[]))resources.add(m);
    });
    resources.forEach(r=>{
      if(r.isMaterial)for(const v of Object.values(r))if(v?.isTexture)v.dispose();
      r.dispose();
    });
    // A retry builds a new renderer on the same canvas and context, which must start from default state.
    if(!gl.isContextLost())renderer.resetState();
    renderer.dispose();
  }
  return {
    load,setView,setInsets:cameras.setInsets,updateDisplays,invalidate,setTier,runBenchmark,dispose,
    setTime(hours){time=hours;call(environment,"setTime",hours);applyInteriorLight();updateDisplays();dirty=true;},
    /** The aircraft leaves its stand: parts {pavement, tug} are modules that draw its way and its tractor. holdRoad: traffic keeps off the road before the stand. */
    leave(parts,holdRoad){environment?.traffic.hold(holdRoad);if(parts&&parts.pavement!==pavement){pavement=parts.pavement;stage.leave(parts.tug);void environment?.pave(pavement);}},
    setWeather(value){weather=value;call(environment,"setWeather",value);applyInteriorLight();updateDisplays();dirty=true;},
    /** Moves the 3D button or knob and vibrates. act() must call it, so panel buttons and 3D picks behave alike. */
    press(id,direction=1){call(feedback,"press",id,direction);dirty=true;},
    /** Read only: the pose the picture has or is going to. */
    get goal(){return cameras.goal;},
    /** True while the user has the picture in hand, see pointer.mjs. */
    get inHand(){return pointer.inHand;},
    /** The control selected for turning, or null; see onGrip. */
    select:pointer.select,keepClear:pointer.keepClear,bringIn:pointer.bringIn,
    /** From a close view back to where the user was. */
    goBack(){pointer.leave();cameras.back();},
    /** Where the camera stands, or inside is going to, and the point it looks at, [x, y, z, x, y, z]. For the sound. */
    get eye(){const p=outsideCamera.position,t=cameras.target;return stage.active?[p.x,p.y,p.z,t.x,t.y,t.z]:[...cameras.goal.slice(0,6)];},
    setHaptics(on){haptics=on;call(feedback,"setHaptics",on);},
    /** true: dragging moves the picture along; false: dragging points where to look. */
    setLookGrab:cameras.setGrab,
    setLighting(value){lighting=value;call(feedback,"setLighting",value);lightSurfaces();dirty=true;},
    getStats(){stats.surfaces=surfaces?.info||null;return stats;}
  };
}
