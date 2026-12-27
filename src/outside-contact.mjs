// SPDX-License-Identifier: GPL-2.0-only
// Draws the soft shade of outside-contact-logic.mjs on the ground: one draw call of a few flat pieces, no picture is read. At night
// and under clouds: in the sun its shadow does it, and nothing is drawn.
import * as THREE from "three";
import {GROUND_LEVEL} from "./outside-logic.mjs";
import {CONTACTS,SPOT,contactShade,writeContacts} from "./outside-contact-logic.mjs";

/** uniforms: the light of the outside views, see outside-material.mjs. */
export function createContacts({uniforms}){
  const geometry=new THREE.InstancedBufferGeometry(),values=new Float32Array(CONTACTS*SPOT),next=new Float32Array(values.length);
  geometry.setAttribute("position",new THREE.Float32BufferAttribute([-1,0,-1,-1,0,1,1,0,1,1,0,-1],3));geometry.setIndex([0,1,2,0,2,3]);geometry.instanceCount=CONTACTS;
  const buffer=new THREE.InstancedInterleavedBuffer(values,SPOT).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("place",new THREE.InterleavedBufferAttribute(buffer,3,0));geometry.setAttribute("size",new THREE.InterleavedBufferAttribute(buffer,4,3));
  const material=new THREE.ShaderMaterial({
    uniforms:{haze:uniforms.haze,much:{value:0}},transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4,
    vertexShader:`attribute vec3 place;attribute vec4 size;uniform float much;varying vec2 vAt;varying vec4 vSize;varying vec3 vWorld;
      void main(){vSize=size;vSize.w*=much;vAt=position.xz*(size.xy+size.z);float c=cos(place.z),s=sin(place.z);
        vWorld=vec3(place.x+c*vAt.x-s*vAt.y,${(GROUND_LEVEL+.01).toFixed(3)},place.y+s*vAt.x+c*vAt.y);gl_Position=size.w<=0.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(vWorld,1.);}`,
    fragmentShader:`uniform vec3 haze;varying vec2 vAt;varying vec4 vSize;varying vec3 vWorld;
      void main(){vec2 q=abs(vAt)-vSize.xy+vSize.z;float d=length(max(q,0.))+min(max(q.x,q.y),0.);
        float a=(1.-smoothstep(0.,2.*vSize.z,d))*vSize.w*exp(-distance(cameraPosition,vWorld)*haze.g);if(a<.004)discard;gl_FragColor=vec4(0.,0.,0.,a);}`
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name="outside:contacts";mesh.matrixAutoUpdate=false;mesh.renderOrder=1.4;mesh.frustumCulled=false;mesh.visible=false;
  return {
    object:mesh,
    /** Arguments: see writeContacts(). True if it looks different from before. */
    update(now){
      const much=contactShade(uniforms.night.value,uniforms.soft.value),on=much>0,switched=on!==mesh.visible||on&&much!==material.uniforms.much.value;mesh.visible=on;material.uniforms.much.value=much;if(!on)return switched;
      writeContacts(next,now);if(!next.some((x,i)=>x!==values[i]))return switched;
      values.set(next);buffer.needsUpdate=true;return true;
    },
    dispose(){geometry.dispose();material.dispose();}
  };
}
