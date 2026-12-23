// SPDX-License-Identifier: GPL-2.0-only
// Draws the water and smoke that the wheels throw up: one draw call of at most 48 soft pictures without a texture. Where they
// are, how large and how dense is the business of airframe-motion-logic.mjs. Nothing is drawn while there is none.
import * as THREE from "three";
import {CLOUD_NUMBERS,MOST_CLOUDS} from "./airframe-motion-logic.mjs";

const VERTEX=/*glsl*/`
attribute vec4 cloud,look;varying vec2 vAt;varying vec4 vLook;varying float vUp,vDist;
void main(){
  vAt=position.xy*2.;vLook=look;
  vec4 middle=viewMatrix*modelMatrix*vec4(cloud.xyz,1.);
  // Spray is drawn out along the way of the aircraft, as much as one sees of it from here.
  vec2 way=(viewMatrix*modelMatrix*vec4(1.,0.,0.,0.)).xy;float seen=length(way);way=seen>.001?way/seen:vec2(1.,0.);
  vec2 at=way*position.x*(cloud.w+look.w*seen)+vec2(-way.y,way.x)*position.y*cloud.w;
  middle.xy+=at;vDist=length(middle.xyz);
  vUp=cloud.y+at.y;                     // above the ground, near enough for a camera that is held level
  gl_Position=projectionMatrix*middle;
}`;
const FRAGMENT=/*glsl*/`
uniform vec3 sunColor,skyColor,lampColor,fogColor,haze;varying vec2 vAt;varying vec4 vLook;varying float vUp,vDist;
void main(){
  float r=dot(vAt,vAt);if(r>=1.)discard;
  // Three lobes, turned by the number of the cloud, so that no two look alike and none is a disc.
  float turn=atan(vAt.y,vAt.x)+vLook.y*40.,lobes=1.+.28*sin(turn*3.)*r+.18*sin(turn*5.+vLook.y*17.)*r;
  float dense=vLook.x*exp(-r*2.2)*(1.-r)*lobes*smoothstep(0.,.35,vUp);
  vec3 light=skyColor*.75+sunColor*.22+lampColor*.35;
  vec3 colour=mix(light,light*vec3(.62,.64,.68),vLook.z); // water is white, rubber smoke blue-grey
  gl_FragColor=vec4(mix(fogColor,colour,exp(-vDist*haze)),clamp(dense,0.,1.));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** uniforms: the shared light of the outside views. The object belongs into a level frame at the aircraft. */
export function createWheelClouds({uniforms}){
  const geometry=new THREE.InstancedBufferGeometry(),numbers=new Float32Array(MOST_CLOUDS*CLOUD_NUMBERS);
  geometry.setAttribute("position",new THREE.Float32BufferAttribute([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0],3));geometry.setIndex([0,1,2,0,2,3]);
  const buffer=new THREE.InstancedInterleavedBuffer(numbers,CLOUD_NUMBERS).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("cloud",new THREE.InterleavedBufferAttribute(buffer,4,0));geometry.setAttribute("look",new THREE.InterleavedBufferAttribute(buffer,4,4));
  geometry.instanceCount=0;
  const material=new THREE.ShaderMaterial({uniforms,vertexShader:VERTEX,fragmentShader:FRAGMENT,transparent:true,depthWrite:false});
  const object=new THREE.Mesh(geometry,material);object.name="wheel-clouds";object.frustumCulled=false;object.visible=false;object.renderOrder=5;
  return {
    object,
    /** write(numbers) fills them and returns how many clouds there are; ground: height of the ground in the frame. True if there is something to draw. */
    update(write,ground){
      const count=write(numbers),was=object.visible;
      geometry.instanceCount=count;object.visible=count>0;object.position.y=ground;
      if(count){buffer.clearUpdateRanges();buffer.addUpdateRange(0,count*CLOUD_NUMBERS);buffer.needsUpdate=true;}
      return count>0||was;
    },
    dispose(){geometry.dispose();material.dispose();}
  };
}
