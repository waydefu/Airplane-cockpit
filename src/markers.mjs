// SPDX-License-Identifier: GPL-2.0-only
// The ring around the selected control in the 3D cockpit: a single draw call while something is selected, none otherwise.
import * as THREE from "three";
import {radiansPerPixel} from "./look-logic.mjs";
const RING=0x62c8ff,LINE=1.75;                 // blue as in the interface, not amber, which marks the next step of the guide; CSS pixels
const LIFT=.012;                               // metres towards the eye, like picking: a part must not hide its own ring
const VERTEX=`
attribute float diameter;varying float vSize;
uniform float pixels;
void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);float far=length(p.xyz);
  // What the ring encloses stands out from the panel, so the ring is drawn that much closer to the eye.
  p.xyz*=1.-${LIFT}/far-diameter*.3;
  gl_Position=projectionMatrix*p;
  vSize=diameter*projectionMatrix[1][1]*pixels*.5;gl_PointSize=vSize;
}`;
const FRAGMENT=`
varying float vSize;uniform float line;uniform vec3 blue;
void main(){
  float away=(.5-length(gl_PointCoord-.5))*vSize,edge=line*.5; // from the outer edge inwards, in pixels
  float ring=smoothstep(edge,edge+1.,away)*smoothstep(edge+line+1.,edge+line,away);
  float shade=smoothstep(0.,1.,away)*smoothstep(line*2.+1.,line*2.,away); // dark rims, for bright panels
  float a=max(ring,shade*.45);
  if(a<.01)discard;
  gl_FragColor=vec4(blue*ring,a);
}`;
/**
 * places: see aim-logic.mjs. layer: the pass of viewer.mjs that draws blended parts, after the cockpit.
 * getView(): {pose,size,ratio}, ratio being device pixels for each CSS pixel. onChange() asks for a new picture.
 */
export function createMarkers({scene,layer,places,getState,getView,onChange}){
  const geometry=new THREE.BufferGeometry(),ring={};
  const attribute=(name,size)=>{
    const made=new THREE.BufferAttribute(new Float32Array(size),size).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name,made);return made;
  };
  const position=attribute("position",3),diameter=attribute("diameter",1);
  const uniforms={pixels:{value:1},line:{value:2},blue:{value:new THREE.Color(RING).convertLinearToSRGB()}}; // drawn as it is
  const material=new THREE.ShaderMaterial({vertexShader:VERTEX,fragmentShader:FRAGMENT,uniforms,transparent:true,depthWrite:false,toneMapped:false});
  const points=new THREE.Points(geometry,material);
  points.frustumCulled=false;points.visible=false;points.layers.set(layer);points.name="markers";scene.add(points);
  let selected=null;
  /** Its size is kept as an angle, so that zooming and turning the head need no update. */
  function fill(){
    points.visible=selected!==null;
    if(selected){
      const {pose,size}=getView(),state=getState();
      position.setXYZ(0,...places.centre(selected,state));
      diameter.setX(0,places.ring(selected,state,pose,size,ring).radius*2*radiansPerPixel(pose[6],size.height));
      position.needsUpdate=diameter.needsUpdate=true;
    }
    onChange();
  }
  return {
    get visible(){return points.visible;},
    select(id){if(id!==selected){selected=id;fill();}},
    /** The state has changed: the selected control may have moved. */
    refresh(){if(selected)fill();},
    /** Call before every frame. */
    update(){
      if(!points.visible)return;
      const {size,ratio}=getView();uniforms.pixels.value=size.height*ratio;uniforms.line.value=LINE*ratio;
    },
    dispose(){scene.remove(points);geometry.dispose();material.dispose();}
  };
}
