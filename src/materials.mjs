// SPDX-License-Identifier: GPL-2.0-only
// Surface quality of the flight deck: baked occlusion and window visibility, per-class roughness, micro-detail and
// interior reflections, inside the materials the model already has. An ordinary frame gets no extra draw calls, lights
// or passes. Only when the sun has moved is the cockpit drawn once more, into a depth map that says what the sun reaches.
import * as THREE from "three";
import {MeshoptDecoder} from "three/addons/libs/meshopt_decoder.module.js";
import {ROOM_SIZE,DETAIL_SIZE,DETAIL_LAYERS,readSidecar,sliceRoom,detailLayer,detailLevels,DETAIL_BYTES,ROOM_BYTES,
  computeLight,SUN_MAP,LID,sunMatrix,SUN_VERTEX,SUN_FRAGMENT,VERTEX_PARS,VERTEX_MAIN,FRAGMENT_PARS,FRAGMENT_ALBEDO,FRAGMENT_MAIN,
  SCREEN_VERTEX_PARS,SCREEN_VERTEX_MAIN,SCREEN_FRAGMENT_PARS,SCREEN_FRAGMENT_MAIN,TONE_GLSL,PRINT_GLSL} from "./materials-logic.mjs";

// What the light model reads; environment.getInteriorLight() calls some of them ambient* and isNight.
const FIELDS=["sunDirection","sunColor","sunIntensity","skyColor","groundColor","skyIntensity","night","panel","flood","dome","displays"];
const WORKER_MS=5000;
const SUN_STEP=Math.cos(.2*Math.PI/180),SUN_GAP_MS=150; // the sun map is redrawn after .2 degrees, and not more often than this
const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
// GLTFLoader drops ":" and "." from object names but keeps the original in userData.name.
const nameOf=o=>{for(let p=o;p;p=p.parent)if(p.userData?.sourceName||p.userData?.name)return p.userData.sourceName||p.userData.name;return o.name||"";};
const swap=(text,from,to)=>{if(!text.includes(from))throw new Error("shader chunk "+from+" is missing");return text.replace(from,to);};
const REMOVED=["roughnessmap_fragment","metalnessmap_fragment","normal_fragment_maps","lights_fragment_begin","lights_fragment_maps","lights_fragment_end","aomap_fragment"];

/** tone: "cockpit" (default) | "neutral" | "agx" | "aces" for the flight deck only; null follows the renderer. */
export function createSurfaces({renderer,tier="medium",tone="cockpit"}={}){
  const gl=renderer.getContext(),canvas=renderer.domElement,abort=new AbortController();
  let level=tier,data=null,room=null,detail=null,disposed=false,pending=false,anisotropy=1,maxAnisotropy=1,applied=null;
  let plain=false,off=false,making=null; // plain: without micro-detail, as on "low"; off: three.js' own shading
  const light=computeLight({}),upgraded=new Set(),color=()=>({value:new THREE.Color(0)}); // daylight until setLight() is called
  const uniforms={uSfSky:color(),uSfGround:color(),uSfSun:color(),uSfCabin:color(),uSfRoom:color(),uSfGlow:color(),
    uSfSunDir:{value:new THREE.Vector3(0,1,0)},uSfCube:{value:null},uSfDetail:{value:null},uSfScreen:{value:1},
    uSfSunMap:{value:null},uSfSunView:{value:new THREE.Matrix4()},uSfToe:{value:0}};
  const complain=(what,error)=>console.warn("[materials] "+what+": "+(error?.message||error));

  function writeLight(){
    for(const [key,name] of [["sky","uSfSky"],["ground","uSfGround"],["cabin","uSfCabin"],["room","uSfRoom"],["glow","uSfGlow"]]){
      const c=light[key],scale=key==="room"&&room?room.userData.cabin:1;uniforms[name].value.setRGB(c[0]*scale,c[1]*scale,c[2]*scale);
    }
    const shine=sun.ready?1:0;uniforms.uSfSun.value.setRGB(light.sun[0]*shine,light.sun[1]*shine,light.sun[2]*shine);
    uniforms.uSfToe.value=light.toe;pending=true;
  }

  // ---- what the sun reaches
  const sun={ready:false,failed:false,texture:null,target:null,frame:null,scene:null,camera:null,material:null,view:{value:new THREE.Matrix4()},drawn:-Infinity,renders:0,checked:false};
  function openSunMap(){ // a frame buffer with nothing but depth; three.js would add a colour texture nobody reads
    const t=sun.texture||=new THREE.DepthTexture(SUN_MAP,SUN_MAP,THREE.UnsignedShortType);
    t.compareFunction=THREE.LessEqualCompare;t.magFilter=t.minFilter=THREE.LinearFilter;t.name="surface:sun";t.needsUpdate=true;
    renderer.initTexture(t);
    const state=renderer.state;sun.frame=gl.createFramebuffer();state.bindFramebuffer(gl.FRAMEBUFFER,sun.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,renderer.properties.get(t).__webglTexture,0);
    gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
    const complete=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;state.bindFramebuffer(gl.FRAMEBUFFER,null);
    if(!complete)throw new Error("no depth-only frame buffer");
    sun.target||=new THREE.WebGLRenderTarget(SUN_MAP,SUN_MAP);
    renderer.setRenderTargetFramebuffer(sun.target,sun.frame);uniforms.uSfSunMap.value=t;
  }
  function collectOccluders(){ // after createFeedback(), which merges the moving parts
    const m=sun.material=new THREE.ShaderMaterial({vertexShader:SUN_VERTEX,fragmentShader:SUN_FRAGMENT,uniforms:{uSun:sun.view},side:THREE.DoubleSide,
      colorWrite:false,polygonOffset:true,polygonOffsetFactor:2,polygonOffsetUnits:4});
    const scene=sun.scene=new THREE.Scene();scene.matrixWorldAutoUpdate=false;sun.camera=new THREE.Camera();
    const add=(geometry,matrix)=>{const o=new THREE.Mesh(geometry,m);o.frustumCulled=false;o.matrixAutoUpdate=o.matrixWorldAutoUpdate=false;if(matrix)o.matrixWorld.copy(matrix);scene.add(o);};
    sun.model.traverseVisible(o=>{if(o.isMesh&&upgraded.has(o.material)&&!(o.material.alphaTest>0))add(o.geometry,o.matrixWorld);});
    const [x0,x1,y0,y1,z]=LID,g=sun.lid=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.BufferAttribute(Float32Array.of(x0,y0,z,x0,y1,z,x1,y0,z,x1,y1,z,x0,y0,-z,x0,y1,-z,x1,y0,-z,x1,y1,-z),3));
    g.setIndex([0,1,2,2,1,3,4,5,6,6,5,7,1,3,5,5,3,7,2,3,6,6,3,7]);add(g);
  }
  function drawSunMap(){
    if(!sun.frame)openSunMap();
    if(!sun.scene)collectOccluders();
    const {buffers}=renderer.state,target=sun.target,before=renderer.getRenderTarget(),auto=renderer.autoClear;
    sunMatrix(light.direction,sun.view.value.elements);
    renderer.autoClear=false;
    try{
      // The rim stays closed: whatever looks beyond the edge of the map finds shadow there.
      target.scissorTest=false;renderer.setRenderTarget(target);buffers.depth.setClear(0);renderer.clear(false,true,false);
      target.scissor.set(2,2,SUN_MAP-4,SUN_MAP-4);target.scissorTest=true;renderer.setRenderTarget(target);buffers.depth.setClear(1);renderer.clear(false,true,false);
      renderer.render(sun.scene,sun.camera);
      if(!sun.checked){ // an empty map would put the whole flight deck in the sun
        if(!gl.getProgramParameter(renderer.properties.get(sun.material).currentProgram.program,gl.LINK_STATUS))throw new Error("shader rejected");
        sun.checked=true;
      }
    }finally{buffers.depth.setClear(1);renderer.setRenderTarget(before);renderer.autoClear=auto;}
    uniforms.uSfSunView.value.copy(sun.view.value);uniforms.uSfSunDir.value.fromArray(light.direction);
    sun.renders++;sun.ready=true;writeLight();
  }
  function followSun(now){
    if(!sun.model||sun.failed||off||now-sun.drawn<SUN_GAP_MS)return;
    const d=light.direction,o=uniforms.uSfSunDir.value,bright=light.sun[0]+light.sun[1]+light.sun[2]>.01;
    if(!bright||sun.ready&&d[0]*o.x+d[1]*o.y+d[2]*o.z>SUN_STEP)return;
    sun.drawn=now;
    try{drawSunMap();}catch(error){sun.failed=true;sun.ready=false;complain("sun map",error);writeLight();}
  }
  // Direct3D and Metal take a flat value from the first corner of a triangle; WebGL's default has to be emulated there.
  function prepareContext(){const e=gl.getExtension("WEBGL_provoking_vertex");e?.provokingVertexWEBGL(e.FIRST_VERTEX_CONVENTION_WEBGL);}
  const restored=()=>{prepareContext();sun.frame=null;sun.ready=false;sun.drawn=-Infinity;writeLight();};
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
  let deadline=0;
  const get=async(url,signal)=>{const r=await fetch(url,{signal});if(!r.ok)throw new Error(url.pathname.split("/").pop()+" HTTP "+r.status);return r;};
  async function unzip(bytes,zipped){
    return zipped?new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()):bytes;
  }
  function makeRoom(bytes,cabin){
    const levels=sliceRoom(bytes).map((faces,l)=>faces.map(d=>new THREE.DataTexture(d,ROOM_SIZE>>l,ROOM_SIZE>>l)));
    const t=new THREE.CubeTexture(levels[0]);
    t.mipmaps=levels.slice(1).map(image=>({image}));t.format=THREE.RGBAFormat;t.colorSpace=THREE.NoColorSpace;
    t.generateMipmaps=false;t.flipY=false;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;
    t.name="surface:room";t.userData={cabin};t.needsUpdate=true;return t;
  }
  function plainRoom(){ // without the baked cube: half open window front, no picture
    const bytes=new Uint8Array(ROOM_BYTES);for(let i=0;i<bytes.length;i+=4){bytes[i]=60;bytes[i+1]=20;bytes[i+2]=60;}
    return makeRoom(bytes,.3);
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
    t.generateMipmaps=false;t.anisotropy=anisotropy;t.name="surface:detail";t.needsUpdate=true;return t;
  }
  /** "low" never reads the detail texture, so it is not made there before another tier is chosen. */
  async function needDetail(){
    if(level==="low"||detail)return;
    const t=await (making||=makeDetail());
    if(disposed){t?.dispose();return;}
    if(t&&!detail){detail=uniforms.uSfDetail.value=t;if(upgraded.size)refresh();}
  }
  const simple=()=>plain||level==="low"||!detail;
  function refresh(){for(const m of upgraded)m.needsUpdate=true;pending=true;}
  function tuneAnisotropy(){
    const wanted=Math.min(maxAnisotropy,level==="high"?4:2);if(wanted===anisotropy)return;
    anisotropy=wanted;if(detail){detail.anisotropy=wanted;detail.needsUpdate=true;}
  }
  /** Throws when the bytes are not the ones the JSON file describes. Without HTTPS only the length can be compared. */
  async function check(name,bytes,json){
    if(json.bytes!==undefined&&name==="cockpit.surface"&&json.bytes!==bytes.byteLength)throw new Error(name+" has another length than recorded");
    if(!globalThis.crypto?.subtle||!json.sha256)return;
    const hash=[...new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))].map(b=>b.toString(16).padStart(2,"0")).join("");
    if(hash!==json.sha256)throw new Error(name+" is damaged");
  }
  async function loadRoom(file,signal,model){
    const info=await get(file("surface-detail.json"),signal).then(r=>r.json());
    if(info.modelHash!==await model)throw new Error("surface-detail does not belong to this model");
    const packed=await get(file("surface-detail.bin.gz"),signal).then(r=>r.arrayBuffer()),head=new Uint8Array(packed);
    const zipped=head[0]===0x1f&&head[1]===0x8b; // some servers unpack .gz files on the way; then only the length is known
    if(zipped)await check("surface-detail",packed,info);
    return makeRoom(await unzip(head,zipped),info.cabin);
  }
  /**
   * Downloads and unpacks the surface data. Never rejects; returns false when the flight deck keeps its old look.
   * It may take as long as the model takes: once that is ready, call finish(), which puts an end to waiting.
   */
  async function load(baseUrl,{modelHash,signal}={}){
    const stop=()=>abort.abort();if(signal?.aborted)stop();signal?.addEventListener("abort",stop);
    try{
      const signal=abort.signal,file=name=>new URL(name,new URL(baseUrl,document.baseURI));
      const model=modelHash?Promise.resolve(modelHash):get(file("cockpit.opt.json"),signal).then(r=>r.json()).then(m=>m.sha256);
      const reflections=loadRoom(file,signal,model).catch(error=>{if(!disposed)complain("reflections",error);return plainRoom();});
      const [json,bin,hash]=await Promise.all([get(file("cockpit.surface.json"),signal).then(r=>r.json()),get(file("cockpit.surface.bin"),signal).then(r=>r.arrayBuffer()),model]);
      await Promise.all([MeshoptDecoder.ready,check("cockpit.surface",bin,json)]);
      const meshes=readSidecar(json,new Uint8Array(bin),hash,(target,count,stride,from)=>MeshoptDecoder.decodeVertexBuffer(target,count,stride,from));
      if(!meshes)throw new Error("cockpit.surface does not belong to this model; keeping the plain look");
      const [cube]=await Promise.all([reflections,needDetail()]);
      if(disposed){cube.dispose();return false;}
      room=cube;data=meshes;uniforms.uSfCube.value=room;writeLight();
      return true;
    }catch(error){if(!disposed)complain("load",error);return false;}finally{clearTimeout(deadline);signal?.removeEventListener("abort",stop);}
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
    material.customProgramCacheKey=function(){return (key?.call(this)||"")+(off?"":"|"+suffix+(simple()?"-low":"")+"-"+tone);};
    material.needsUpdate=true;upgraded.add(material);
  }
  function upgradeOpaque(material){
    const kind=/^carpet/.test(material.name)?"CARPET":/^fabric/.test(material.name)?"FABRIC":/^fd_glare/.test(material.name)?"LABEL":"";
    // Cut-out print: soft edges from the multisampled buffer instead of stair steps.
    if(material.alphaTest>0)material.alphaToCoverage=true;
    chain(material,"sf"+kind,shader=>{
      const define=(simple()?"":"#define SF_DETAIL\n")+({CARPET:"#define SF_CARPET\n#define SF_COLOUR .85\n#define SF_NEUTRAL vec3(.88,1.,1.12)\n",FABRIC:"#define SF_COLOUR .35\n#define SF_NEUTRAL vec3(1.)\n",LABEL:"#define SF_LABEL\n"}[kind]||"");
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
      if(m.isMeshBasicMaterial){if(m.map?.isCanvasTexture)screens.add(m);return;}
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
   * without micro-detail, then three.js' own), so compile and call again. Otherwise one bad driver would hide the cockpit.
   */
  function verify(){
    if(off||!upgraded.size||gl.isContextLost())return true;
    const linked=m=>{const p=renderer.properties.get(m).currentProgram?.program;return !p||gl.getProgramParameter(p,gl.LINK_STATUS);};
    if([...upgraded].every(linked))return true;
    complain("this device rejects "+(simple()?"the new shading; keeping the plain look":"the micro-detail shaders; leaving them out"),"");
    if(!simple())plain=true;
    else{off=true;for(const m of upgraded)m.alphaToCoverage=false;}
    refresh();return false;
  }
  return {
    load,apply,verify,
    /** The model is ready: downloads that are still running get ms more, then the flight deck does without them. */
    finish(ms=3000){clearTimeout(deadline);deadline=setTimeout(()=>abort.abort(),ms);},
    /** Same fields as environment.getInteriorLight(): ambient* are accepted for sky*. Cheap; call when something changed. */
    setLight(l={}){
      if(!changed(l))return; // rain repaints every frame; that must not cost anything here
      const next={};for(const key of FIELDS)if(l[key]!==undefined)next[key]=l[key];
      next.skyColor??=l.ambientColor;next.skyIntensity??=l.ambientIntensity;next.night??=l.isNight;
      computeLight(next,light);writeLight();
    },
    setTier(next){
      if(next===level)return;
      const was=simple();level=next;tuneAnisotropy();
      if(simple()!==was)refresh();
      pending=true;needDetail().catch(error=>complain("detail",error));
    },
    /** For comparisons: null, "cockpit", "neutral", "agx" or "aces". */
    setTone(next){if(tone===next)return;tone=next;refresh();},
    /** Call before drawing. Redraws the sun map when the sun has moved. True if a repaint is due. */
    update(now=performance.now()){followSun(now);const p=pending&&upgraded.size>0;pending=false;return p;},
    /** For tests: how a place finds itself in the sun map. */
    get sunView(){return {matrix:uniforms.uSfSunView.value,direction:uniforms.uSfSunDir.value,texture:sun.texture,ready:sun.ready};},
    get info(){return {...applied,tier:level,tone,shading:off?"three":simple()?"plain":"full",samples:off?0:simple()?2:4,sunMaps:sun.renders,sun:sun.ready,
      gpuBytes:(detail?DETAIL_BYTES:0)+(room?ROOM_BYTES:0)+(sun.frame?SUN_MAP*SUN_MAP*2:0)};},
    dispose(){
      if(disposed)return;disposed=true;abort.abort();clearTimeout(deadline);canvas.removeEventListener("webglcontextrestored",restored);
      room?.dispose();detail?.dispose();sun.texture?.dispose();sun.material?.dispose();sun.lid?.dispose();if(sun.frame&&!gl.isContextLost())gl.deleteFramebuffer(sun.frame);
      upgraded.clear();data=null;sun.scene=sun.model=null;
    }
  };
}
