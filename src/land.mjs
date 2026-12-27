// SPDX-License-Identifier: GPL-2.0-only
// Draws the real ground and the sea: one draw for all tiles, a second one for the half second in which finer tiles replace
// coarser ones, and one for the sea where it can be seen. Which tiles: land-tiles-logic.mjs. Their files:
// land-store.mjs. Their light: land-shaders.mjs. It knows no airport and no state of the simulator, only a place and an eye.
import * as THREE from "three";
import {openLand,chooseFormat,renewWorker} from "./land-store.mjs";
import {chooseTiles,tileSquare,tileDistance} from "./land-tiles-logic.mjs";
import {CELLS,PIXELS} from "./land-pack-logic.mjs";
import {MESH,GRIDS} from "./land-surface-logic.mjs";
import {LAND_TIERS,LAYERS,FADE_S,PATCH,PATCHES,chooseGrids,patchesInView,tileMesh,seaMesh,seaSquares,seaInSight} from "./land-mesh-logic.mjs";
import {PERIOD,SIZE} from "./land-detail-logic.mjs";
import {lawnLimits} from "./airport-fence-logic.mjs";
import {LAND_VS,LAND_FS,SEA_VS,SEA_FS,ROUND} from "./land-shaders.mjs";

const LOOK_S=.25; // seconds between two looks at the choice of tiles
const AHEAD=[20,40,60]; // seconds of flight that are prepared
const FASTEST=400; // metres a second
const MIPS=Math.log2(CELLS)+1;

/**
 * place: where the world of the scene lies, {x, y: region metres of its origin, east: [x, z] unit vector to the east of the
 * region, height: metres above the sea of its y = 0, field: box without houses, with a runway, or nothing}, from the index file: a function
 * of it. paved: {x, z, height, shown} middle of the airport's own picture of the ground in the world, or null.
 * shared: uniforms of SCENERY_PARS. grass: uTurf and uFine for the grass of the airfield, see grass.mjs. time: uniform of seconds. onChange(): something new can be seen or has failed.
 */
export function createLand({renderer,scene,shared,time,grass={},tier="medium",place,paved=null,onChange=()=>{},open=openLand}){
  const gl=renderer.getContext(),canvas=renderer.domElement;
  const value=x=>({value:x}),v2=(x=0,y=0)=>value(new THREE.Vector2(x,y)),v4=(...v)=>value(new THREE.Vector4(...v));
  const uniforms={...shared,...grass,uTime:time,uAnchor:value(new THREE.Vector3()),uEast:v2(),uSouth:v2(),uGroundY:value(0),uFlat:v4(0,0,0,0),
    uField:v4(0,0,-1e6,-1e6),uFieldAxis:v2(1,0),uRunway:value(new THREE.Vector3()),uLawn:value(lawnLimits()),uPlace:v2(),uHeights:value(null),uColor:value(null),uSurface:value(null),
    uRelief:value(null),uLamps:value(null),uGain:value(1),uFadeNow:value(1),uSeaPattern:v2(),uWaveMove:v2(.006,.0045)};
  const owned=new Set(),keep=x=>{owned.add(x);return x;};
  let store=null,abort=null,catalogue=null,atSea=[],spot=null,budget=LAND_TIERS[tier]||LAND_TIERS.medium,arrays=null,layers=0,free=[],disposed=false;
  const gpu=new Map(); // key → {layer, errors, middle, half}: tiles on the graphics card
  let shown=[],leaving=[],coming=[],split=null,wanted=[],fade=1,sinceLook=0,mustLook=true,lookedFrom=[NaN,0,0],mustList=true,detailOn=false;
  const eye=new THREE.Vector3(),anchor=[0,0],velocity=[0,0,0],lastEye=[NaN,0,0],seenFrom=new THREE.Matrix4(),lastSeen=new THREE.Matrix4();

  // ---- meshes: a patch of the ground for all tiles that stay, and the same once more for tiles that come and go
  const material=o=>keep(new THREE.ShaderMaterial({vertexShader:LAND_VS,fragmentShader:LAND_FS,uniforms,...o}));
  const solid=material({}),fading=material({defines:{FADE:1}});
  const patch=tileMesh(PATCH),position=new THREE.Float32BufferAttribute(patch.at,3),faces=new THREE.Uint16BufferAttribute(patch.index,1);
  const sets=[solid,fading].map((m,turn)=>{
    const g=keep(new THREE.InstancedBufferGeometry()),[tiles,patches]=[0,1].map(()=>new THREE.InstancedBufferAttribute(new Float32Array(4*PATCHES),4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("position",position);g.setIndex(faces);g.setAttribute("aTile",tiles);g.setAttribute("aPatch",patches);g.instanceCount=0;
    const mesh=new THREE.Mesh(g,m);mesh.name="env:land"+(turn?"-change":"");mesh.frustumCulled=false;mesh.matrixAutoUpdate=false;mesh.renderOrder=1.5;mesh.visible=false;scene.add(mesh);
    return {mesh,tiles,patches};
  });
  const shape=seaMesh(),seaShape=keep(new THREE.BufferGeometry());seaShape.setAttribute("position",new THREE.Float32BufferAttribute(shape.at,3));seaShape.setIndex(shape.index);
  const sea=new THREE.Mesh(seaShape,keep(new THREE.ShaderMaterial({vertexShader:SEA_VS,fragmentShader:SEA_FS,uniforms})));
  sea.name="env:sea";sea.frustumCulled=false;sea.matrixAutoUpdate=false;sea.renderOrder=1.6;sea.visible=false;scene.add(sea);

  // ---- memory of the graphics card: three arrays with a layer for every tile, filled here and only lent to three.js
  function array(internal,size,levels,filter){
    const texture=gl.createTexture();renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY,texture);gl.texStorage3D(gl.TEXTURE_2D_ARRAY,levels,internal,size,size,layers);
    const set=(name,value)=>gl.texParameteri(gl.TEXTURE_2D_ARRAY,name,value);
    set(gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);set(gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    set(gl.TEXTURE_MAG_FILTER,filter?gl.LINEAR:gl.NEAREST);set(gl.TEXTURE_MIN_FILTER,filter?gl.LINEAR_MIPMAP_LINEAR:gl.NEAREST);
    return new THREE.ExternalTexture(texture);
  }
  function makeArrays(){
    layers=Math.min(LAYERS,gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS));free=Array.from({length:layers},(_,i)=>layers-1-i);
    const {extension,texture}=store.format;if(extension)gl.getExtension(extension); // has to be asked for again after a lost context
    arrays={uHeights:array(gl.R16UI,MESH,1,false),uColor:array(texture,PIXELS,Math.log2(PIXELS)+1,true),uSurface:array(gl.RGBA8,CELLS,MIPS,true)};
    const sharp=renderer.extensions.get("EXT_texture_filter_anisotropic");
    if(sharp){renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY,arrays.uColor.sourceTexture);gl.texParameterf(gl.TEXTURE_2D_ARRAY,sharp.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,renderer.capabilities.getMaxAnisotropy()));}
    for(const name in arrays)uniforms[name].value=arrays[name];
  }
  function dropArrays(){for(const name in arrays){gl.deleteTexture(arrays[name].sourceTexture);uniforms[name].value=null;}arrays=null;renderer.state.unbindTexture();}
  function upload(tile){
    const layer=free.pop(),{format}=store;
    // three.js remembers these settings, so they are changed through it: always through renderer.state, which is a new one
    // after a lost context. Everything else it leaves at 0.
    for(const [what,value] of [[gl.UNPACK_ALIGNMENT,1],[gl.UNPACK_FLIP_Y_WEBGL,false],[gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false]])renderer.state.pixelStorei(what,value);
    const put=(name,mip,size,kind,type,data)=>{renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY,arrays[name].sourceTexture);gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,mip,0,0,layer,size,size,1,kind,type,data);};
    put("uHeights",0,MESH,gl.RED_INTEGER,gl.UNSIGNED_SHORT,tile.mesh);
    tile.surface.forEach((data,mip)=>put("uSurface",mip,CELLS>>mip,gl.RGBA,gl.UNSIGNED_BYTE,data));
    tile.mips.forEach((data,mip)=>{
      const size=PIXELS>>mip;
      if(!format.extension)return put("uColor",mip,size,gl.RGBA,gl.UNSIGNED_BYTE,data);
      renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY,arrays.uColor.sourceTexture);gl.compressedTexSubImage3D(gl.TEXTURE_2D_ARRAY,mip,0,0,layer,size,size,1,format.texture,data);
    });
    renderer.state.unbindTexture();
    gpu.set(tile.key,{key:tile.key,layer,errors:tile.errors,low:tile.low,high:tile.high,...tileSquare(catalogue.grid,tile.key)});
  }
  function makeDetail({relief,lamps}){
    for(const [name,data] of [["uRelief",relief],["uLamps",lamps]]){
      const t=keep(new THREE.DataTexture(data,SIZE,SIZE));t.wrapS=t.wrapT=THREE.RepeatWrapping;t.generateMipmaps=true;
      t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());t.needsUpdate=true;
      renderer.initTexture(t);uniforms[name].value=t;
    }
    detailOn=true;
  }

  // ---- places. World to region and back; the anchor is a round place near the eye, and only differences reach the GPU.
  const toRegion=(x,z)=>[spot.x+x*spot.east[0]+z*spot.east[1],spot.y+x*spot.east[1]-z*spot.east[0]]; // south is (-east.z, east.x)
  function moveAnchor(rx,ry){
    anchor[0]=Math.round(rx/1000)*1000;anchor[1]=Math.round(ry/1000)*1000;
    const {west,north}=catalogue.grid,turn=v=>v-Math.floor(v/ROUND)*ROUND;uniforms.uPlace.value.set(turn(anchor[0]-west),turn(north-anchor[1]));
  }
  function aim(camera){
    eye.setFromMatrixPosition(camera.matrixWorld);
    const [rx,ry]=toRegion(eye.x,eye.z);
    if(Math.hypot(rx-anchor[0],ry-anchor[1])>4000){moveAnchor(rx,ry);mustList=true;}
    const e=anchor[0]-rx,s=ry-anchor[1],[ex,ez]=spot.east; // from the eye to the anchor, east and south
    uniforms.uAnchor.value.set(e*ex-s*ez,-eye.y,e*ez+s*ex);
    const {west,north}=catalogue.grid,turn=v=>v/PERIOD-Math.floor(v/PERIOD);
    uniforms.uSeaPattern.value.set(turn(rx-west),turn(north-ry));
    if(paved)uniforms.uFlat.value.set(paved.x-eye.x,paved.z-eye.z,paved.height,paved.shown?paved.level?2:1:0);
    if(spot.field){const {x,z,axis,half}=spot.field;uniforms.uField.value.set(x-eye.x,z-eye.z,...half);uniforms.uFieldAxis.value.set(...axis);uniforms.uRunway.value.set(...spot.field.runway);}
    return [rx,ry,eye.y+spot.height];
  }

  // ---- what to draw
  function choose([x,y,height]){
    const ahead=Math.hypot(velocity[0],velocity[1])>15?AHEAD.map(t=>({x:x+velocity[0]*t,y:y+velocity[1]*t,height:height+Math.max(0,velocity[2])*t})):[];
    const r=chooseTiles(catalogue,{eye:{x,y,height},ahead,ready:key=>gpu.has(key),held:gpu.keys(),hold:shown,factor:budget.split,limit:layers,split});
    split=r.split;wanted=r.want;store.want(r.want,r.files);lookedFrom=[x,y,height];
    for(const key of r.drop){free.push(gpu.get(key).layer);gpu.delete(key);}
    if(r.missing.length)return; // at the start, until the coarsest tiles are there: nothing is better than a hole
    const now=new Set(r.draw),before=new Set(shown);
    if(shown.length===now.size&&shown.every(key=>now.has(key)))return;
    coming=shown.length?r.draw.filter(key=>!before.has(key)):[];leaving=shown.filter(key=>!now.has(key)&&gpu.has(key));shown=r.draw;
    fade=coming.length?0:1;
    if(fade){leaving=[];mustLook=r.again;} // nothing fades: what the last picture still held can go at once
    mustList=true;
  }
  const planes=Array.from({length:6},()=>new THREE.Plane()),frustum=new THREE.Frustum(...planes),turned=new THREE.Matrix4();
  /** Whether part of a box, seen from the eye, can be in the picture. The last plane is the depth range, which the hills may leave (see seen() in the shaders). */
  function inView(x,y,z,reach,tall){
    for(let i=0;i<5;i++){
      const {normal:n,constant}=frustum.planes[i];
      if(n.x*x+n.y*y+n.z*z+constant+(Math.abs(n.x)+Math.abs(n.z))*reach+Math.abs(n.y)*tall<0)return false;
    }
    return true;
  }
  /** Fills the lists of the meshes: what the camera can see, the nearest first, each tile with the coarsest mesh that will do. */
  function list(camera,here){
    mustList=false;listedFrom=here;
    turned.copy(camera.matrixWorldInverse).setPosition(0,0,0);frustum.setFromProjectionMatrix(seenFrom.multiplyMatrices(camera.projectionMatrix,turned),camera.coordinateSystem);
    const [ex,ez]=spot.east,place={x:here[0],y:here[1],height:here[2]},found=[];
    const comes=new Set(coming),look=(key,direction)=>{
      const t=gpu.get(key);if(!t)return;
      const distance=tileDistance(catalogue,key,place),half=t.size/2,e=t.west+half-here[0],s=here[1]-t.north+half,x=e*ex-s*ez,z=e*ez+s*ex,far=x*x+z*z;
      const low=t.low-t.size*.02-10-far/1.49e7,middle=(low+t.high)/2-here[2],tall=(t.high-low)/2,reach=half*(Math.abs(ex)+Math.abs(ez));
      if(!inView(x,middle,z,reach,tall))return;
      // Which patches of each grid can be seen: numbers 0 to n × n - 1, those near the eye first.
      const patches=GRIDS.map(n=>patchesInView(n/PATCH,t.size,e,s,(pe,ps,part)=>inView(pe*ex-ps*ez,middle,pe*ez+ps*ex,reach*part,tall)));
      found.push({t,distance,direction,patches});
    };
    for(const key of shown)look(key,comes.has(key)?1:0);
    if(fade<1)for(const key of leaving)look(key,-1);
    found.sort((a,b)=>a.distance-b.distance);
    const total=chooseGrids(found,budget.triangles);
    for(const {mesh} of sets)mesh.geometry.instanceCount=0;
    for(const {t,direction,grid,patches:seen} of found){
      const {mesh,tiles,patches}=sets[direction?1:0],across=GRIDS[grid]/PATCH,e=t.west-anchor[0],s=anchor[1]-t.north;
      for(const k of seen[grid]){
        const i=mesh.geometry.instanceCount;if(i>=PATCHES)break;
        tiles.setXYZW(i,e*ex-s*ez,e*ez+s*ex,t.size,t.layer);patches.setXYZW(i,k%across,Math.floor(k/across),1/across,direction);mesh.geometry.instanceCount=i+1;
      }
    }
    for(const {mesh,tiles,patches} of sets){
      const n=mesh.geometry.instanceCount;mesh.visible=n>0;
      if(n)for(const a of [tiles,patches]){a.clearUpdateRanges();a.addUpdateRange(0,n*a.itemSize);a.needsUpdate=true;}
    }
    sea.visible=shown.length>0&&seaInSight(atSea,place);lastSeen.copy(seenFrom);counts.tiles=found.length;counts.triangles=total;
  }
  const counts={tiles:0,triangles:0};let listedFrom=[NaN,NaN,NaN];
  function speed(here,dt){
    if(dt>0&&Number.isFinite(lastEye[0])){
      const v=here.map((x,i)=>(x-lastEye[i])/dt),fast=Math.hypot(...v)>FASTEST; // a jump of the camera, not a flight: nothing to prepare
      for(let i=0;i<3;i++)velocity[i]=fast?0:velocity[i]+(v[i]-velocity[i])*Math.min(1,dt*2);
    }
    here.forEach((x,i)=>{lastEye[i]=x;});
  }
  /** The eye is no longer where the tiles were chosen for, however it got there. */
  const away=here=>here.some((x,i)=>x!==lookedFrom[i]);
  // The graphics card has forgotten everything; three.js brings back what it made itself. The tiles are unpacked again.
  function forget(){gpu.clear();shown=[];coming=[];leaving=[];split=null;fade=1;mustLook=mustList=true;for(const {mesh} of sets)mesh.visible=false;sea.visible=false;}
  const restored=()=>{if(arrays){forget();makeArrays();}};
  canvas.addEventListener("webglcontextrestored",restored);

  return {
    /** Brings the list of files and what every place needs. Rejects when that cannot be had; may be called again, also while an earlier call still waits: that one then ends without a word. */
    async start(signal){
      if(abort)renewWorker(); // it may be what held up the earlier call
      abort?.abort();store?.close();store=null; // what became of the files of an earlier call counts no more
      const turn=abort=new AbortController(),current=()=>!disposed&&turn===abort;signal?.addEventListener("abort",()=>turn.abort(),{once:true});
      let mine;try{mine=await open({format:chooseFormat(name=>!!gl.getExtension(name)),signal:turn.signal,onChange:()=>{mustLook=true;onChange();}});}catch(error){if(!current())return;throw error;}
      if(!current()){mine.close();return;}
      store=mine;catalogue=mine.catalogue;atSea=seaSquares(catalogue);spot=place(mine.index);
      const [ex,ez]=spot.east;uniforms.uEast.value.set(ex,ez);uniforms.uSouth.value.set(-ez,ex);uniforms.uGroundY.value=-spot.height;uniforms.uGain.value=1/mine.index.colourGain;
      moveAnchor(spot.x,spot.y);if(!arrays)makeArrays();
      if(!detailOn){let detail;try{detail=await mine.detail();}catch(error){if(!current())return;throw error;}if(!current())return;makeDetail(detail);}
      mustLook=true;
    },
    /** True when a new picture is needed. One tile a frame at 60 frames a second goes to the graphics card, more when frames are slow: a slow device must not take minutes. */
    update(dt,camera){
      if(!store||!detailOn||gl.isContextLost())return false;
      const here=aim(camera);speed(here,dt);sinceLook+=dt;let changed=false;
      if(fade<1){fade=Math.min(1,fade+dt/FADE_S);uniforms.uFadeNow.value=fade;changed=true;if(fade===1){leaving=[];coming=[];mustList=mustLook=true;}} // now the old ones may go
      for(let n=Math.min(12,Math.max(1,Math.round(dt*60)));n>0;n--){
        const next=wanted.find(key=>!gpu.has(key)&&store.tile(key));if(!next||!free.length)break;
        upload(store.tile(next));store.release(next);mustLook=true;
      }
      if(fade===1&&(mustLook||sinceLook>=LOOK_S&&away(here))){mustLook=false;sinceLook=0;choose(here);if(fade<1){uniforms.uFadeNow.value=0;changed=true;}}
      turned.copy(camera.matrixWorldInverse).setPosition(0,0,0);seenFrom.multiplyMatrices(camera.projectionMatrix,turned);
      if(shown.length&&(mustList||!seenFrom.equals(lastSeen)||here.some((x,i)=>x!==listedFrom[i]))){ // straight on, other ground comes into view as well
        changed||=mustList;list(camera,here);}
      return changed;
    },
    setTier(id){
      const next=LAND_TIERS[id]||LAND_TIERS.medium;if(next===budget)return;
      budget=next;mustLook=mustList=true;
    },
    /** start() has brought all it is there for. Until then only another start() helps, not retry(). */
    get started(){return detailOn;},
    /** Asks again for the files that failed. */
    retry(){store?.retry();mustLook=true;},
    /** Something can be seen. */
    get ready(){return shown.length>0;},
    /** Nothing more is on its way for this place. */
    get settled(){return shown.length>0&&fade===1&&!mustLook&&!wanted.length&&!away(lastEye);},
    get status(){return store?{...store.status,held:gpu.size,layers,wanted:wanted.length,shown:shown.length,...counts}:null;},
    /** Bytes of the graphics card that the arrays take up, calculated. */
    get bytes(){if(!store)return 0;const chain=n=>n*4/3,{block}=store.format;return Math.round(layers*(MESH*MESH*2+chain(CELLS*CELLS*4)+chain(PIXELS*PIXELS/16*block)));},
    dispose(){
      if(disposed)return;disposed=true;abort?.abort();store?.close();canvas.removeEventListener("webglcontextrestored",restored);
      if(arrays)dropArrays();for(const x of owned)x.dispose();
      for(const {mesh} of sets)scene.remove(mesh);scene.remove(sea);
    }
  };
}
