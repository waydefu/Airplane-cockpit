// SPDX-License-Identifier: GPL-2.0-only
// Surface quality of the flight deck: baked occlusion and window visibility, per-class roughness, micro-detail and
// interior reflections, inside the materials the model already has. An ordinary frame gets no extra draw calls, lights
// or passes. Only when the sun has moved is the cockpit drawn once more, into a depth map that says what the sun reaches.
import * as THREE from "three";
import {ROOM_SIZE,DETAIL_SIZE,DETAIL_LAYERS,readSidecar,sliceRoom,detailLayer,detailLevels,DETAIL_BYTES,ROOM_BYTES,
  computeLight,SUN_MAP,sunMatrix,SUN_VERTEX,SUN_FRAGMENT,VERTEX_PARS,VERTEX_MAIN,FRAGMENT_PARS,FRAGMENT_ALBEDO,FRAGMENT_MAIN,
  SCREEN_VERTEX_PARS,SCREEN_VERTEX_MAIN,SCREEN_FRAGMENT_PARS,SCREEN_FRAGMENT_MAIN,LAMP_PARS,LAMP_FRAGMENT,screenRim,TONE_GLSL,PRINT_GLSL} from "./materials-logic.mjs";
import {PICTURE,cabinDay} from "./cabin-light-logic.mjs";
import {sunLid} from "./sun-lid-logic.mjs";
import {openFile,readList,fetchKept,DownloadError,PRIORITY} from "./download.mjs";
import {gunzip} from "./model-pack-logic.mjs";
import {pixelsOnGpu,setAnisotropy} from "./gpu-only.mjs";

// What the light model reads; environment.getInteriorLight() calls some of them ambient* and isNight.
const FIELDS=["sunDirection","sunColor","sunIntensity","skyColor","groundColor","skyIntensity","night","panel","flood","dome","displays"];
const WORKER_MS=5000;
const SUN_STEP=Math.cos(.2*Math.PI/180),SUN_GAP_MS=150; // the sun map is redrawn after .2 degrees, and not more often than this
const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
// GLTFLoader drops ":" and "." from object names but keeps the original in userData.name.
const nameOf=o=>{for(let p=o;p;p=p.parent)if(p.userData?.sourceName||p.userData?.name)return p.userData.sourceName||p.userData.name;return o.name||"";};
/** What screenRim() needs of a mesh: its corners in metres, and where they are in the picture. */
function rimOf({geometry:{attributes:{position,uv}},matrixWorld}){
  const v=new THREE.Vector3(),corners=Array.from({length:position.count},(_,i)=>v.fromBufferAttribute(position,i).applyMatrix4(matrixWorld).toArray());
  return screenRim(corners.flat(),corners.flatMap((_,i)=>[uv.getX(i),uv.getY(i)]));
}
const swap=(text,from,to)=>{if(!text.includes(from))throw new Error("shader chunk "+from+" is missing");return text.replace(from,to);};
const REMOVED=["roughnessmap_fragment","metalnessmap_fragment","normal_fragment_maps","lights_fragment_begin","lights_fragment_maps","lights_fragment_end","aomap_fragment"];

/** onLight(state, error, retry): "ready" or "failed", of the light on the panels, which nothing waits for.
 * tone: "cockpit" (default) | "neutral" | "agx" | "aces" for the flight deck only; null follows the renderer. */
export function createSurfaces({renderer,tier="medium",tone="cockpit",onLight=()=>{}}={}){
  const gl=renderer.getContext(),canvas=renderer.domElement,abort=new AbortController();
  let level=tier,data=null,room=null,detail=null,cabin=null,disposed=false,pending=false,anisotropy=1,maxAnisotropy=1,applied=null;
  let plain=false,off=false,making=null,source=null; // plain: without micro-detail, as on "low"; off: three.js' own shading
  const light=computeLight({}),upgraded=new Set(),color=()=>({value:new THREE.Color(0)}); // daylight until setLight() is called
  // While there is no map, all shadow. Just before sunrise and after sunset none is drawn, neither sun nor moon shines, and a device
  // may refuse to make one: without any, three.js binds a colour picture instead, and WebGL then refuses to draw the whole flight deck.
  const noSunMap=new THREE.DepthTexture(1,1,THREE.UnsignedShortType);noSunMap.compareFunction=THREE.LessEqualCompare;noSunMap.name="surface:no sun";noSunMap.needsUpdate=true;
  const uniforms={uSfSky:color(),uSfGround:color(),uSfSun:color(),uSfCabin:color(),uSfLamps:color(),uSfRoom:color(),uSfGlow:color(),
    uSfSunDir:{value:new THREE.Vector3(0,1,0)},uSfCube:{value:null},uSfDetail:{value:null},uSfDim:{value:0},
    uSfSunMap:{value:noSunMap},uSfSunView:{value:new THREE.Matrix4()},uSfSunSide:{value:0},uSfSunMaps:{value:1},uSfSunViewBefore:{value:new THREE.Matrix4()},uSfSunMix:{value:1},uSfToe:{value:0},uSfCabinMap:{value:null},uSfCabinDay:{value:0}};
  const complain=(what,error)=>console.warn("[materials] "+what+": "+(error?.message||error));

  function writeLight(){
    for(const [key,name] of [["sky","uSfSky"],["ground","uSfGround"],["cabin","uSfCabin"],["lamps","uSfLamps"],["room","uSfRoom"],["glow","uSfGlow"]]){
      const c=light[key],scale=key==="room"&&room?room.userData.cabin:1;uniforms[name].value.setRGB(c[0]*scale,c[1]*scale,c[2]*scale);
    }
    uniforms.uSfSunDir.value.fromArray(light.direction);
    const shine=sun.ready?1:0;uniforms.uSfSun.value.setRGB(light.sun[0]*shine,light.sun[1]*shine,light.sun[2]*shine);
    uniforms.uSfToe.value=light.toe;uniforms.uSfCabinDay.value=cabin?cabinDay(light.sky[1]):0;uniforms.uSfDim.value=light.dim;pending=true;
  }

  // ---- what the sun reaches
  // The texture holds one map, and from the first turn on two side by side: the last (uSfSunSide) and the one before.
  // blend: ms in which the light goes over.
  const sun={ready:false,failed:false,texture:null,target:null,frame:null,drawnFor:new THREE.Vector3(),blend:0,scene:null,camera:null,material:null,view:{value:new THREE.Matrix4()},drawn:-Infinity,renders:0,checked:false};
  function openSunMap(){ // a frame buffer with nothing but depth; three.js would add a colour texture nobody reads
    const t=sun.texture||=new THREE.DepthTexture(uniforms.uSfSunMaps.value*SUN_MAP,SUN_MAP,THREE.UnsignedShortType);
    t.compareFunction=THREE.LessEqualCompare;t.magFilter=t.minFilter=THREE.LinearFilter;t.name="surface:sun";t.needsUpdate=true;
    renderer.initTexture(t);
    const state=renderer.state;sun.frame=gl.createFramebuffer();state.bindFramebuffer(gl.FRAMEBUFFER,sun.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,renderer.properties.get(t).__webglTexture,0);
    gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
    const complete=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;state.bindFramebuffer(gl.FRAMEBUFFER,null);
    if(!complete)throw new Error("no depth-only frame buffer");
    sun.target||=new THREE.WebGLRenderTarget(uniforms.uSfSunMaps.value*SUN_MAP,SUN_MAP);
    renderer.setRenderTargetFramebuffer(sun.target,sun.frame);uniforms.uSfSunMap.value=t;
  }
  /** Room for a second map. The first is lost with the old texture and is drawn again at once. */
  function widenSunMap(){
    uniforms.uSfSunMaps.value=2;if(sun.frame)gl.deleteFramebuffer(sun.frame);sun.texture?.dispose();sun.target?.dispose();
    sun.texture=sun.target=sun.frame=null;sun.ready=false;uniforms.uSfSunMap.value=noSunMap;
  }
  function collectOccluders(){ // after createFeedback(), which merges the moving parts
    const m=sun.material=new THREE.ShaderMaterial({vertexShader:SUN_VERTEX,fragmentShader:SUN_FRAGMENT,uniforms:{uSun:sun.view},side:THREE.DoubleSide,
      colorWrite:false,polygonOffset:true,polygonOffsetFactor:2,polygonOffsetUnits:4});
    const scene=sun.scene=new THREE.Scene();scene.matrixWorldAutoUpdate=false;sun.camera=new THREE.Camera();
    const add=(geometry,matrix)=>{const o=new THREE.Mesh(geometry,m);o.frustumCulled=false;o.matrixAutoUpdate=o.matrixWorldAutoUpdate=false;if(matrix)o.matrixWorld.copy(matrix);scene.add(o);};
    sun.model.traverseVisible(o=>{if(o.isMesh&&upgraded.has(o.material)&&!(o.material.alphaTest>0))add(o.geometry,o.matrixWorld);});
    const lid=sunLid(),g=sun.lid=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.BufferAttribute(lid.position,3));g.setIndex(lid.index);add(g);
  }
  function drawSunMap(blend){
    if(blend>0&&uniforms.uSfSunMaps.value===1)widenSunMap();
    const over=blend>0&&sun.ready; // the light has a map to come from
    const side=over?1-uniforms.uSfSunSide.value:uniforms.uSfSunSide.value,left=side*SUN_MAP;
    if(!sun.frame)openSunMap();
    if(!sun.scene)collectOccluders();
    const {buffers}=renderer.state,{target}=sun,before=renderer.getRenderTarget(),auto=renderer.autoClear;
    sunMatrix(light.direction,sun.view.value.elements);
    renderer.autoClear=false;
    try{
      // The rim stays closed: whatever looks beyond the edge of the map finds shadow there.
      target.viewport.set(left,0,SUN_MAP,SUN_MAP);target.scissor.set(left,0,SUN_MAP,SUN_MAP);target.scissorTest=true;renderer.setRenderTarget(target);buffers.depth.setClear(0);renderer.clear(false,true,false);
      target.scissor.set(left+2,2,SUN_MAP-4,SUN_MAP-4);renderer.setRenderTarget(target);buffers.depth.setClear(1);renderer.clear(false,true,false);
      renderer.render(sun.scene,sun.camera);
      if(!sun.checked){ // an empty map would put the whole flight deck in the sun
        if(!gl.getProgramParameter(renderer.properties.get(sun.material).currentProgram.program,gl.LINK_STATUS))throw new Error("shader rejected");
        sun.checked=true;
      }
    }finally{buffers.depth.setClear(1);renderer.setRenderTarget(before);renderer.autoClear=auto;}
    if(over)uniforms.uSfSunViewBefore.value.copy(uniforms.uSfSunView.value);
    sun.blend=over?blend:0;uniforms.uSfSunMix.value=over?0:1;
    uniforms.uSfSunSide.value=side;uniforms.uSfSunView.value.copy(sun.view.value);sun.drawnFor.fromArray(light.direction);
    sun.renders++;sun.ready=true;writeLight();
  }
  function followSun(now,gap,blend){
    if(uniforms.uSfSunMix.value<1){uniforms.uSfSunMix.value=Math.min(1,(now-sun.drawn)/sun.blend);pending=true;}
    if(!sun.model||sun.failed||off||now-sun.drawn<gap||uniforms.uSfSunMix.value<1)return;
    const d=light.direction,o=sun.drawnFor,bright=light.sun[0]+light.sun[1]+light.sun[2]>.01;
    if(!bright||sun.ready&&d[0]*o.x+d[1]*o.y+d[2]*o.z>SUN_STEP)return;
    sun.drawn=now;
    try{drawSunMap(blend);}catch(error){sun.failed=true;sun.ready=false;complain("sun map",error);writeLight();}
  }
  // Direct3D and Metal take a flat value from the first corner of a triangle; WebGL's default has to be emulated there.
  function prepareContext(){const e=gl.getExtension("WEBGL_provoking_vertex");e?.provokingVertexWEBGL(e.FIRST_VERTEX_CONVENTION_WEBGL);}
  const restored=()=>{prepareContext();sun.frame=null;uniforms.uSfSunMix.value=1;sun.ready=false;sun.drawn=-Infinity;writeLight();};
  prepareContext();canvas.addEventListener("webglcontextrestored",restored);

  const last=new Float64Array(FIELDS.length*3+5);let at=0,differs=true; // the first call always counts
  function put(x){const v=Number(x);if(!Object.is(last[at],v)){last[at]=v;differs=true;}at++;}
  function field(v){if(Array.isArray(v)){put(v[0]);put(v[1]);put(v[2]);}else{put(v);at+=2;}}
  function changed(l){
    at=0;for(let i=0;i<FIELDS.length;i++)field(l[FIELDS[i]]);
    field(l.ambientColor);put(l.ambientIntensity);put(l.isNight);
    const result=differs;differs=false;return result;
  }

  // ---- resources
  function makeRoom(bytes,cabin){
    const levels=sliceRoom(bytes).map((faces,l)=>faces.map(d=>new THREE.DataTexture(d,ROOM_SIZE>>l,ROOM_SIZE>>l)));
    const t=new THREE.CubeTexture(levels[0]);
    t.mipmaps=levels.slice(1).map(image=>({image}));t.format=THREE.RGBAFormat;t.colorSpace=THREE.NoColorSpace;
    t.generateMipmaps=false;t.flipY=false;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;
    t.name="surface:room";t.userData={cabin};t.needsUpdate=true;return t;
  }
  // The micro-detail is computed here instead of downloaded, in a worker so that loading stays smooth.
  function detailInWorker(){
    return new Promise((resolve,reject)=>{
      const code=`import {detailLayer,detailLevels,DETAIL_LAYERS} from ${JSON.stringify(new URL("./materials-logic.mjs",import.meta.url).href)};
const l=detailLevels(Array.from({length:DETAIL_LAYERS},(_,i)=>detailLayer(i)));postMessage(l,l.map(d=>d.buffer));`;
      const url=URL.createObjectURL(new Blob([code],{type:"text/javascript"})),worker=new Worker(url,{type:"module"});
      const end=()=>{clearTimeout(timer);worker.terminate();URL.revokeObjectURL(url);};
      const timer=setTimeout(()=>{end();reject(new Error("worker timeout"));},WORKER_MS);
      worker.onmessage=e=>{end();resolve(e.data);};worker.onerror=e=>{end();reject(new Error(e.message||"worker"));};
    });
  }
  async function makeDetail(){
    let made;
    try{made=await detailInWorker();}
    catch{
      const layers=[];for(let i=0;i<DETAIL_LAYERS;i++){if(disposed)return null;layers.push(detailLayer(i));await pause();}
      made=detailLevels(layers);
    }
    if(disposed)return null;
    // DataArrayTexture uploads only its finest level; this class takes the prepared ones, also for plain RGBA8.
    const levels=made.map((d,l)=>({data:d,width:DETAIL_SIZE>>l,height:DETAIL_SIZE>>l}));
    const t=new THREE.CompressedArrayTexture(levels,DETAIL_SIZE,DETAIL_SIZE,DETAIL_LAYERS,THREE.RGBAFormat,THREE.UnsignedByteType);
    t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;
    t.generateMipmaps=false;t.anisotropy=anisotropy;t.name="surface:detail";t.needsUpdate=true;pixelsOnGpu(t);return t;
  }
  /** "low" never reads the detail texture, so it is not made there before another tier is chosen. */
  async function needDetail(){
    if(level==="low"||detail)return;
    const t=await (making||=makeDetail());
    if(disposed){t?.dispose();return;}
    if(t&&!detail){detail=uniforms.uSfDetail.value=t;if(upgraded.size)refresh();}
  }
  const simple=()=>plain||level==="low"||!detail;
  // The traced light of the windows. Only on "high" until its cost has been measured on phones. The shaders are ready for it from
  // the start, so nothing waits for the picture and nothing is compiled again when it arrives; until then all looks as before.
  let asked=null,bare=false; // bare: this device refuses the shaders with it
  const traced=()=>level==="high"&&!bare&&!simple();
  function needCabin(){
    if(level!=="high"||!source||asked||disposed)return;
    asked=loadCabin().then(()=>{if(!disposed)onLight("ready");},error=>{asked=null;if(!disposed){complain("cabin light",error);onLight("failed",error,needCabin);}});
  }
  async function loadCabin(){
    const {at,hash}=source,info=await readList(at("cabin-light.json"),abort.signal);
    if(info.modelHash!==hash||info.size.join()!==PICTURE.join())throw new DownloadError("面板的光屬於另一版模型",{damaged:true});
    const bytes=await fetchKept(at("cabin-light.webp"),{priority:PRIORITY.open,signal:abort.signal,sha256:info.sha256});
    const image=await createImageBitmap(new Blob([bytes],{type:"image/webp"}),{colorSpaceConversion:"none",premultiplyAlpha:"none"});
    if(disposed){image.close();return;}
    const t=new THREE.Texture(image);t.colorSpace=THREE.NoColorSpace;t.flipY=t.generateMipmaps=false;t.minFilter=t.magFilter=THREE.LinearFilter;
    t.name="surface:cabin";t.needsUpdate=true;cabin=uniforms.uSfCabinMap.value=t;writeLight();
  }
  function refresh(){for(const m of upgraded)m.needsUpdate=true;pending=true;}
  function tuneAnisotropy(){
    const wanted=Math.min(maxAnisotropy,level==="high"?4:2);if(wanted===anisotropy)return;
    anisotropy=wanted;if(detail)setAnisotropy(renderer,detail,wanted);
  }
  /**
   * Downloads and unpacks the surface data. Rejects with the reason when that finally fails;
   * the flight deck then keeps its plain look. onFile(file) hands over the large download for the progress display.
   */
  async function load(baseUrl,{modelHash,signal:outer,onFile}={}){
    const stop=()=>abort.abort();if(outer?.aborted)stop();outer?.addEventListener("abort",stop);
    try{
      const signal=abort.signal,at=name=>new URL(name,new URL(baseUrl,document.baseURI)),options={priority:PRIORITY.open,signal};
      const [json,info,hash]=await Promise.all([readList(at("cockpit.surface.json"),signal),readList(at("surface-detail.json"),signal),modelHash||readList(at("cockpit.opt.json"),signal).then(m=>m.sha256)]);
      if(json.modelHash!==hash||info.modelHash!==hash)throw new DownloadError("座艙材質資料屬於另一版模型",{damaged:true});
      source={at,hash};needCabin();
      const file=openFile(at("cockpit.surface.bin.gz"),{bytes:json.bytes,sha256:json.sha256,what:"座艙材質"});onFile?.(file);
      const [bin,packed]=await Promise.all([file.whole(options),fetchKept(at("surface-detail.bin.gz"),{...options,sha256:info.sha256})]);
      const meshes=readSidecar(json,await gunzip(bin),hash);
      if(!meshes)throw new Error("座艙材質資料無法使用");
      const cube=makeRoom(await gunzip(packed),info.cabin);
      if(disposed){cube.dispose();return false;}
      room=cube;await needDetail();if(disposed)return false;
      data=meshes;uniforms.uSfCube.value=room;writeLight();
      file.release();return true;
    }finally{outer?.removeEventListener("abort",stop);}
  }

  // ---- materials
  function toneCall(shader){
    const name={cockpit:"sfTone",neutral:"NeutralToneMapping",agx:"AgXToneMapping",aces:"ACESFilmicToneMapping"}[tone];
    if(name)shader.fragmentShader=swap(shader.fragmentShader,"#include <tonemapping_fragment>","#ifdef TONE_MAPPING\ngl_FragColor.rgb="+name+"(gl_FragColor.rgb);\n#endif");
    if(tone==="cockpit")shader.fragmentShader=swap(shader.fragmentShader,"void main() {","#ifdef TONE_MAPPING"+TONE_GLSL+"\n#endif\nvoid main() {");
  }
  function chain(material,suffix,patch){
    if(material.userData.cockpitSurface)return;
    material.userData.cockpitSurface=true;
    const before=material.onBeforeCompile,key=material.customProgramCacheKey;
    // feedback.mjs chains its own changes behind these, so they cannot be taken out again, only skipped.
    material.onBeforeCompile=function(shader,rendererUsed){before?.call(this,shader,rendererUsed);if(off)return;Object.assign(shader.uniforms,uniforms);patch(shader);};
    material.customProgramCacheKey=function(){return (key?.call(this)||"")+(off?"":"|"+suffix+(simple()?"-low":"")+(traced()?"-cabin":"")+"-"+tone);};
    material.needsUpdate=true;upgraded.add(material);
  }
  function upgradeOpaque(material){
    const kind=/^carpet/.test(material.name)?"CARPET":/^fabric/.test(material.name)?"FABRIC":/^fd_glare/.test(material.name)?"LABEL":"";
    // Cut-out print: soft edges from the multisampled buffer instead of stair steps.
    if(material.alphaTest>0)material.alphaToCoverage=true;
    chain(material,"sf"+kind,shader=>{
      const define=(simple()?"":"#define SF_DETAIL\n")+(traced()?"#define SF_CABIN\n":"")+
        ({CARPET:"#define SF_CARPET\n#define SF_COLOUR .85\n#define SF_NEUTRAL vec3(.88,1.,1.12)\n",FABRIC:"#define SF_COLOUR .35\n#define SF_NEUTRAL vec3(1.)\n",LABEL:"#define SF_LABEL\n"}[kind]||"");
      let v=shader.vertexShader,f=shader.fragmentShader;
      v=swap(v,"#include <common>","#include <common>"+VERTEX_PARS);
      v=swap(v,"#include <project_vertex>","#include <project_vertex>"+VERTEX_MAIN);
      f=swap(f,"#include <common>","#include <common>"+FRAGMENT_PARS);
      f=swap(f,"#include <normal_fragment_begin>",FRAGMENT_ALBEDO);
      for(const chunk of REMOVED)f=swap(f,"#include <"+chunk+">","");
      f=swap(f,"#include <lights_physical_fragment>",FRAGMENT_MAIN);
      shader.vertexShader=define+v;shader.fragmentShader=define+f;
      if(material.alphaToCoverage&&material.map)shader.fragmentShader=swap(shader.fragmentShader,"#include <alphatest_fragment>",PRINT_GLSL);
      toneCall(shader);
    });
  }
  function upgradeScreen(material){
    chain(material,"sfs",shader=>{
      shader.vertexShader=swap(swap(shader.vertexShader,"#include <common>","#include <common>"+SCREEN_VERTEX_PARS),"#include <project_vertex>","#include <project_vertex>"+SCREEN_VERTEX_MAIN);
      shader.fragmentShader=swap(swap(shader.fragmentShader,"#include <common>","#include <common>"+SCREEN_FRAGMENT_PARS),"#include <opaque_fragment>","#include <opaque_fragment>"+SCREEN_FRAGMENT_MAIN);
    });
  }
  /**
   * Lamps and lit figures, which feedback.mjs has made after apply(): materials with the name "lamp" or "figures"; userData.fcu:
   * those of the flight control unit, which are all of one colour.
   */
  function applyLamps(model){
    model.traverse(({material:m})=>{
      if(!m?.isMeshBasicMaterial||m.name!=="lamp"&&m.name!=="figures")return;
      chain(m,m.userData.fcu?"sfa":"sfl",shader=>{
        const f=(m.userData.fcu?"#define SF_AMBER\n":"")+shader.fragmentShader;
        shader.fragmentShader=swap(swap(f,"#include <common>","#include <common>"+LAMP_PARS),"#include <opaque_fragment>","#include <opaque_fragment>"+LAMP_FRAGMENT);
      });
    });
  }
  /**
   * Adds the baked attributes and upgrades the materials in place. Call before createFeedback(), which then chains its
   * own shader changes behind these. A material is only touched when every mesh using it has matching data.
   */
  function apply(model,{maxAnisotropy:most=1}={}){
    if(!data||disposed)return false;
    maxAnisotropy=most;tuneAnisotropy();sun.model=model;
    const seen=new Map(),counts=new Map(),ready=new Set(),refused=new Set(),screens=new Set();let missing=0;
    model.traverse(o=>{
      if(!o.isMesh||Array.isArray(o.material))return;
      const m=o.material,g=o.geometry;
      if(m.isMeshBasicMaterial){
        if(!m.map?.isCanvasTexture)return;
        const rim=g.attributes.aSfRim?null:rimOf(o);
        if(rim)g.setAttribute("aSfRim",new THREE.BufferAttribute(rim,4));
        if(g.attributes.aSfRim)screens.add(m);else complain("apply",nameOf(o)+" is not a flat screen");
        return;
      }
      if(!m.isMeshStandardMaterial||m.transparent||!g.attributes.normal)return;
      if(!seen.has(g)){
        const name=nameOf(o),primitive=counts.get(name)||0;counts.set(name,primitive+1);
        const entry=data.get(name+"|"+primitive);let ok=false;
        if(entry&&entry.count===g.attributes.position.count){
          g.setAttribute("surfaceA",new THREE.BufferAttribute(entry.a,4,true));
          g.setAttribute("surfaceB",new THREE.BufferAttribute(entry.b,4,true));ok=true;
        }else missing++;
        seen.set(g,ok);
      }
      (seen.get(g)?ready:refused).add(m);
    });
    if(missing)complain("apply",missing+" meshes have no matching surface data");
    for(const m of ready)if(!refused.has(m))upgradeOpaque(m);
    for(const m of screens)upgradeScreen(m);
    data=null; // the geometry owns the arrays now
    applied={meshes:seen.size-missing,missing,materials:upgraded.size};pending=true;
    return true;
  }
  /**
   * Call when compiling has finished. False: a driver rejected a program, the materials now want simpler ones (first
   * without the traced light, then without micro-detail, then three.js' own), so compile and call again. Otherwise one bad driver would hide the cockpit.
   */
  function verify(){
    if(off||!upgraded.size||gl.isContextLost())return true;
    const linked=m=>{const p=renderer.properties.get(m).currentProgram?.program;return !p||gl.getProgramParameter(p,gl.LINK_STATUS);};
    if([...upgraded].every(linked))return true;
    if(traced()){bare=true;complain("this device rejects the traced light; leaving it out","");refresh();return false;}
    complain("this device rejects "+(simple()?"the new shading; keeping the plain look":"the micro-detail shaders; leaving them out"),"");
    if(!simple())plain=true;
    else{off=true;for(const m of upgraded)m.alphaToCoverage=false;}
    refresh();return false;
  }
  return {
    load,apply,applyLamps,verify,
    /** Same fields as environment.getInteriorLight(): ambient* are accepted for sky*. Cheap; call when something changed. */
    setLight(l={}){
      if(!changed(l))return; // rain repaints every frame; that must not cost anything here
      const next={};for(const key of FIELDS)if(l[key]!==undefined)next[key]=l[key];
      next.skyColor??=l.ambientColor;next.skyIntensity??=l.ambientIntensity;next.night??=l.isNight;
      computeLight(next,light);writeLight();
    },
    setTier(next){
      if(next===level)return;
      const was=simple(),lit=traced();level=next;tuneAnisotropy();needCabin();
      if(simple()!==was||traced()!==lit)refresh();
      pending=true;needDetail().catch(error=>complain("detail",error));
    },
    /** For comparisons: null, "cockpit", "neutral", "agx" or "aces". */
    setTone(next){if(tone===next)return;tone=next;refresh();},
    /** Call before drawing. Redraws the sun map when the sun has moved, at most once in `gap` ms; the light goes over to it in `blend` ms. True if a repaint is due. */
    update(now=performance.now(),gap=SUN_GAP_MS,blend=0){followSun(now,gap,blend);const p=pending&&upgraded.size>0;pending=false;return p;},
    /** For tests: how a place finds itself in the sun map. */
    get sunView(){return {matrix:uniforms.uSfSunView.value,direction:sun.drawnFor,texture:sun.texture,ready:sun.ready};},
    get info(){return {...applied,tier:level,tone,shading:off?"three":simple()?"plain":"full",samples:off?0:simple()?2:traced()?5:4,cabin:traced()&&!!cabin,sunMaps:sun.renders,sun:sun.ready,
      gpuBytes:(detail?DETAIL_BYTES:0)+(room?ROOM_BYTES:0)+(cabin?PICTURE[0]*PICTURE[1]*4:0)+(sun.frame?uniforms.uSfSunMaps.value*SUN_MAP*SUN_MAP*2:0)};},
    dispose(){
      if(disposed)return;disposed=true;abort.abort();canvas.removeEventListener("webglcontextrestored",restored);
      room?.dispose();detail?.dispose();cabin?.image?.close?.();cabin?.dispose();noSunMap.dispose();sun.texture?.dispose();sun.material?.dispose();sun.lid?.dispose();if(sun.frame&&!gl.isContextLost())gl.deleteFramebuffer(sun.frame);
      upgraded.clear();data=null;sun.scene=sun.model=null;
    }
  };
}
