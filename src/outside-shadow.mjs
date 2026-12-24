// SPDX-License-Identifier: GPL-2.0-only
// The one live shadow map of the outside views: aircraft, vehicles and people, seen from the sun, or from the nearest
// floodlight mast once the sun is down. It is drawn on request, never every frame: while the aircraft moves straight on the map
// goes along with it, and in a turn it does until the light has come round by TURNED.
import * as THREE from "three";
import {GROUND_LEVEL} from "./outside-logic.mjs";
import {createShadowMaterial} from "./outside-material.mjs";

/** Side of the map in texels. Depth (2 bytes) and an unused colour (1 byte) make 3.1, 4 and 12.6 MB. */
const SIZES={low:1024,medium:1152,high:2048};
// Everything that casts a shadow stands in this box, in the frame of the aircraft, vehicles included.
const LOW=[-13,GROUND_LEVEL,-23],HIGH=[39,8.2,23];
const TURNED=Math.cos(.5*Math.PI/180); // half a degree: the shadow of the fin is then 10 cm beside its place
const FARTHEST=700; // metres along the ray to the ground: from higher up no shadow is looked for
const LOWEST_SUN=.05; // sine of the elevation: below it shadows would be endless

export function createShadow({renderer,uniforms,tier="medium",ship}){
  const camera=new THREE.OrthographicCamera(),direction=new THREE.Vector3(),corner=new THREE.Vector3(),inverse=new THREE.Matrix4();
  const toMap=new THREE.Matrix4().set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1),plain=createShadowMaterial(),centre=new THREE.Vector3();
  const inShip=new THREE.Matrix4(),drawnFor=new THREE.Vector3(),now=new THREE.Vector3(); // the map in the frame of the aircraft, and where the light came from when it was drawn
  const clearColour=new THREE.Color();
  let target=null,size=SIZES[tier];
  function allocate(){
    target=new THREE.WebGLRenderTarget(size,size,{format:THREE.RedFormat,type:THREE.UnsignedByteType,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,generateMipmaps:false});
    const depth=new THREE.DepthTexture(size,size,THREE.UnsignedShortType);
    depth.compareFunction=THREE.LessEqualCompare;depth.minFilter=depth.magFilter=THREE.LinearFilter;target.depthTexture=depth;
  }
  function clear(){target?.depthTexture.dispose();target?.dispose();target=null;uniforms.shadowMap.value=null;uniforms.shadowTexel.value=0;}
  function aim(){
    const sun=uniforms.sunColor.value,byLamp=Math.max(sun.x,sun.y,sun.z)<.004&&uniforms.night.value>0;
    uniforms.shadowFromLamp.value=byLamp?1:0;centre.set(13,0,0).applyMatrix4(ship.toScene);
    direction.copy(byLamp?uniforms.lampDirection.value:uniforms.sunDirection.value);direction.y=Math.max(direction.y,LOWEST_SUN);direction.normalize();
    camera.position.copy(centre).addScaledVector(direction,60);camera.up.set(Math.abs(direction.y)>.9?1:0,Math.abs(direction.y)>.9?0:1,0);
    camera.lookAt(centre);camera.updateMatrixWorld(true);inverse.copy(camera.matrixWorld).invert();
    // As tight as possible around the box; along the ray far enough to reach the apron behind it.
    let l=1e9,r=-1e9,b=1e9,t=-1e9,near=1e9,far=-1e9;
    for(let i=0;i<8;i++){
      corner.set((i&1?HIGH:LOW)[0],(i&2?HIGH:LOW)[1],(i&4?HIGH:LOW)[2]).applyMatrix4(ship.toScene);
      const reach=Math.min(FARTHEST,Math.max(0,corner.y-GROUND_LEVEL)/direction.y);corner.applyMatrix4(inverse);
      l=Math.min(l,corner.x);r=Math.max(r,corner.x);b=Math.min(b,corner.y);t=Math.max(t,corner.y);
      near=Math.min(near,-corner.z);far=Math.max(far,-corner.z+reach);
    }
    camera.left=l;camera.right=r;camera.bottom=b;camera.top=t;camera.near=near-1;camera.far=far+1;camera.updateProjectionMatrix();
    uniforms.shadowMatrix.value.multiplyMatrices(toMap,camera.projectionMatrix).multiply(inverse);
    inShip.multiplyMatrices(uniforms.shadowMatrix.value,ship.toScene);toLight(drawnFor);
    return Math.max(r-l,t-b)/size;
  }
  /** Towards the light, in the frame of the aircraft. */
  function toLight(out){return out.copy(uniforms.shadowFromLamp.value?uniforms.lampDirection.value:uniforms.sunDirection.value).transformDirection(ship.toShip);}
  return {
    /** The aircraft has moved: its map goes along. False once the light falls differently on it, then a new one is due. */
    follow(){
      if(!target)return false;
      uniforms.shadowMatrix.value.multiplyMatrices(inShip,ship.toShip);return toLight(now).dot(drawnFor)>TURNED;
    },
    draw(scene){
      if(!target)allocate();
      const texel=aim(),swapped=[],hidden=[];
      scene.traverseVisible(o=>{
        if(!o.isMesh&&!o.isPoints&&!o.isLine)return;
        if(o.castShadow){swapped.push([o,o.material]);o.material=o.userData.shadowMaterial||plain;}else hidden.push(o);
      });
      for(const o of hidden)o.visible=false;
      const before=renderer.getRenderTarget(),auto=renderer.autoClear,alpha=renderer.getClearAlpha();renderer.getClearColor(clearColour);
      // Not while the map is also bound for reading.
      uniforms.shadowMap.value=null;
      renderer.setRenderTarget(target);renderer.setClearColor(0,1);renderer.autoClear=true;renderer.render(scene,camera);
      renderer.setRenderTarget(before);renderer.autoClear=auto;renderer.setClearColor(clearColour,alpha);
      for(const [o,m] of swapped)o.material=m;
      for(const o of hidden)o.visible=true;
      uniforms.shadowMap.value=target.depthTexture;uniforms.shadowTexel.value=texel;
    },
    setTier(id){if(SIZES[id]!==size){size=SIZES[id];clear();}},
    clear,
    dispose(){clear();plain.dispose();}
  };
}
