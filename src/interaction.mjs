// SPDX-License-Identifier: GPL-2.0-only
// Controller identification and picking. Three.js is passed in, so the rules stay testable in Node.
import {controlById,controlOfPart} from "./controls.mjs";
import {axisFor} from "./feedback-logic.mjs";
export const displayKind={"pfd1.screen":"PFD","pfd2.screen":"PFD","ND.screen":"ND","ND_R.screen":"ND",
"uecam.screen":"EWD","lecam.screen":"ECAM","mcdu1.screen":"MCDU","mcdu2.screen":"MCDU"};
export const STATIC_PART="駕駛艙結構";
export function getName(o){
  let p=o;
  while(p){
    if(typeof p.userData?.sourceName==="string"&&p.userData.sourceName)return p.userData.sourceName;
    if(controlById(p.name)||displayKind[p.name])return p.name;
    if(p.userData?.static)return STATIC_PART;
    p=p.parent;
  }
  return o.name||"未命名部件";
}
// Reach around the pointer, in CSS pixels. Only visible pixels of a control count, so reach never sees through a panel.
export const PICK_RADIUS=Object.freeze({mouse:4,pen:8,touch:18});
export const PICK_SIZE=33;
// ids: PICK_SIZE x PICK_SIZE RGBA texels, id = r + g*256, 0 = nothing. entries[id] = {name, control|null}.
// The texel under the pointer wins if it is a control; otherwise the nearest visible control inside the circle;
// otherwise the part under the pointer, which is view-only.
export function choosePick(ids,entries,size=PICK_SIZE){
  const mid=(size-1)/2,limit=(size/2)*(size/2);
  let best=null,bestDistance=Infinity;
  for(let y=0,i=0;y<size;y++)for(let x=0;x<size;x++,i+=4){
    const distance=(x-mid)*(x-mid)+(y-mid)*(y-mid);
    if(distance>limit||distance>=bestDistance)continue;
    const entry=entries[ids[i]+ids[i+1]*256];
    if(entry&&entry.control){best=entry;bestDistance=distance;}
  }
  const c=(mid*size+mid)*4;
  return best||entries[ids[c]+ids[c+1]*256]||null;
}
// Several overhead buttons (APU MASTER, APU START) sit up to 0.6 mm behind a painted panel face. Controls are therefore
// moved 12 mm along the line of sight towards the eye: same pixel, but only something thicker than that can cover them.
const CONTROL_LIFT="0.012";
const VERTEX=`
uniform mat3 uvMatrix;varying vec2 vPickUv;
void main(){
  #ifdef PICK_CUTOUT
  vPickUv=(uvMatrix*vec3(uv,1.)).xy;
  #endif
  vec4 p=modelViewMatrix*vec4(position,1.);
  #ifdef PICK_CONTROL
  p.xyz*=1.-CONTROL_LIFT/length(p.xyz);
  #endif
  gl_Position=projectionMatrix*p;
}`;
const FRAGMENT=`
uniform vec2 pickId;uniform sampler2D map;uniform float cutoff;varying vec2 vPickUv;
void main(){
  #ifdef PICK_CUTOUT
  if(texture2D(map,vPickUv).a<cutoff)discard;
  #endif
  gl_FragColor=vec4(pickId,0.,1.);
}`;
// Draws a tiny id image of what is under the pointer. The GPU resolves occlusion, so 400k triangles never reach
// JavaScript. begin() runs on pointer down and queues an asynchronous copy; end() on pointer up reads it,
// by which time the GPU has normally finished, so a tap does not stall the frame.
// Create it before createFeedback(): feedback merges moving parts and hides the originals, while picking keeps
// using the untouched part shapes. Levers, knobs and switches are turned here to where their control stands.
export function createPicker({THREE,renderer,model,meta,getState}){
  const gl=renderer.getContext(),scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();
  scene.matrixWorldAutoUpdate=false;
  const target=new THREE.WebGLRenderTarget(PICK_SIZE,PICK_SIZE,{
    minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,generateMipmaps:false,depthBuffer:true});
  const pixels=new Uint8Array(PICK_SIZE*PICK_SIZE*4),clearColor=new THREE.Color();
  const entries=[null],ids=new Map(),materials=new Map(),warm=[],turning=[];
  let turn=null,shift=null; // scratch matrices
  let buffer=null,pending=false;
  const idFor=(name,control)=>{
    const key=control||name;
    if(!ids.has(key)){ids.set(key,entries.length);entries.push({name:control||name,control});}
    return ids.get(key);
  };
  const materialFor=(id,source,isControl)=>{
    const cutout=source.alphaTest>0&&source.map&&!isControl;
    const key=id+"|"+source.side+"|"+(cutout?source.map.uuid+source.alphaTest:"");
    if(!materials.has(key)){
      const m=new THREE.ShaderMaterial({vertexShader:VERTEX,fragmentShader:FRAGMENT,side:source.side,toneMapped:false,
        uniforms:{pickId:{value:new THREE.Vector2((id&255)/255,(id>>8)/255)},map:{value:cutout?source.map:null},
          cutoff:{value:source.alphaTest||0},uvMatrix:{value:cutout?source.map.matrix:new THREE.Matrix3()}}});
      if(cutout){m.defines={PICK_CUTOUT:1};source.map.updateMatrix();}
      else if(isControl)m.defines={PICK_CONTROL:1,CONTROL_LIFT};
      materials.set(key,m);
    }
    return materials.get(key);
  };
  model.traverse(o=>{
    if(!o.isMesh)return;
    const name=getName(o),control=controlOfPart(name),source=Array.isArray(o.material)?o.material[0]:o.material;
    // Window glass and other blended overlays are looked through.
    if(source.transparent&&!control&&!displayKind[name])return;
    const proxy=new THREE.Mesh(o.geometry,materialFor(idFor(name,control),source,!!control));
    proxy.matrixAutoUpdate=false;proxy.matrixWorldAutoUpdate=false;
    proxy.matrixWorld=o.matrixWorld;
    const angle=control&&controlById(control).motion.angle,axis=angle&&axisFor(control,meta);
    if(axis&&!axis.fallback){
      turn||=new THREE.Matrix4();shift||=new THREE.Matrix4();
      proxy.matrixWorld=o.matrixWorld.clone();
      turning.push({proxy,angle,at:0,rest:model.matrixWorld.clone().invert().multiply(o.matrixWorld),
        pivot:new THREE.Vector3(...axis.pivot),direction:new THREE.Vector3(...axis.direction)});
    }
    proxy.frustumCulled=false;scene.add(proxy);warm.push(proxy);
  });
  function turnToState(){
    if(!turning.length)return;
    const state=getState();
    for(const part of turning){
      const angle=part.angle(state);
      if(angle===part.at)continue;
      part.at=angle;
      turn.makeRotationAxis(part.direction,angle*Math.PI/180);
      shift.makeTranslation(part.pivot).multiply(turn).multiply(turn.makeTranslation(-part.pivot.x,-part.pivot.y,-part.pivot.z));
      part.proxy.matrixWorld.multiplyMatrices(model.matrixWorld,shift).multiply(part.rest);
    }
  }
  return {
    scene,camera,entries,
    begin(viewCamera,x,y,width,height,radius){
      // Built from the camera's pose, never from its matrixWorld: that is only refreshed when a frame is drawn,
      // and a click that arrived between a view change and the next frame used to be cast in the old direction.
      camera.fov=viewCamera.fov;camera.aspect=width/height;camera.near=viewCamera.near;camera.far=viewCamera.far;
      camera.position.copy(viewCamera.position);camera.quaternion.copy(viewCamera.quaternion);
      const view=viewCamera.view,shiftX=view?.enabled?view.offsetX:0,shiftY=view?.enabled?view.offsetY:0;
      camera.setViewOffset(width,height,x-radius+shiftX,y-radius+shiftY,radius*2,radius*2);
      camera.updateMatrixWorld(true);
      turnToState();
      const alpha=renderer.getClearAlpha(),previous=renderer.getRenderTarget();
      renderer.getClearColor(clearColor);
      renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.clear();
      renderer.render(scene,camera);
      if(!buffer){
        buffer=gl.createBuffer();gl.bindBuffer(gl.PIXEL_PACK_BUFFER,buffer);
        gl.bufferData(gl.PIXEL_PACK_BUFFER,pixels.length,gl.STREAM_READ);
      }else gl.bindBuffer(gl.PIXEL_PACK_BUFFER,buffer);
      gl.readPixels(0,0,PICK_SIZE,PICK_SIZE,gl.RGBA,gl.UNSIGNED_BYTE,0);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
      renderer.setRenderTarget(previous);renderer.setClearColor(clearColor,alpha);
      gl.flush();pending=true;
    },
    // First use uploads every shape and compiles the shaders; do it while loading, not on the first tap.
    prepare(viewCamera,width,height){
      this.begin(viewCamera,width/2,height/2,width,height,1);this.end();
      for(const proxy of warm)proxy.frustumCulled=true;
      warm.length=0;
    },
    end(){
      if(!pending)return null;
      pending=false;
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER,buffer);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,pixels);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
      return choosePick(pixels,entries);
    },
    contextLost(){buffer=null;pending=false;},
    dispose(){if(buffer)gl.deleteBuffer(buffer);buffer=null;target.dispose();materials.forEach(m=>m.dispose());}
  };
}

const TAP_MS=550,TAP_SLOP={touch:10,other:7}; // CSS pixels a finger or mouse may slip
/**
 * Tells taps from drags and pinches. onDown(place, pointerType) runs on the press and may return null to ignore it;
 * onTap(place, whatOnDownReturned, shiftKey) runs on the release. place: {x, y, width, height} within the element.
 */
export function createTapDetector(element,{onDown,onTap}){
  const pointers=new Set();let gesture=false,down=null;
  const placeOf=e=>{const box=element.getBoundingClientRect();return {x:e.clientX-box.left,y:e.clientY-box.top,width:box.width,height:box.height};};
  const press=e=>{
    pointers.add(e.pointerId);
    if(pointers.size!==1){gesture=true;down=null;return;}
    gesture=false;down=null;
    if(e.button!==0)return;
    const token=onDown(placeOf(e),e.pointerType);
    if(token!==null)down={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp,token};
  };
  const cancel=e=>{pointers.delete(e.pointerId);down=null;gesture=true;};
  const release=e=>{
    pointers.delete(e.pointerId);
    const start=down;down=null;
    if(gesture||!start||start.id!==e.pointerId)return;
    // Event timestamps, not the clock: a busy main thread must not turn a tap into a long press.
    if(Math.hypot(e.clientX-start.x,e.clientY-start.y)>(TAP_SLOP[e.pointerType]||TAP_SLOP.other)||e.timeStamp-start.time>TAP_MS)return;
    onTap(placeOf(e),start.token,e.shiftKey);
  };
  const events={pointerdown:press,pointerup:release,pointercancel:cancel,lostpointercapture:cancel};
  for(const [name,run] of Object.entries(events))element.addEventListener(name,run);
  return {dispose(){for(const [name,run] of Object.entries(events))element.removeEventListener(name,run);}};
}
