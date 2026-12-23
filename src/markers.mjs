// SPDX-License-Identifier: GPL-2.0-only
// Rings in the 3D cockpit: one around the selected control, and for a moment around everything that can be operated.
// One THREE.Points for all of them: a single draw call while something is shown, none otherwise.
import * as THREE from "three";
import {radiansPerPixel} from "./look-logic.mjs";
const RING=0x62c8ff,LINE=1.75;                 // blue as in the interface, not amber, which marks the next step of the guide; CSS pixels
const LIFT=.012;                               // metres towards the eye, like picking: a part must not hide its own ring
const HINT_MARGIN=8,HINT_LEAST=16;             // CSS pixels: wider than the part, and the least width
const FADE_MS=160;
const VERTEX=`
attribute float diameter;attribute float chosen;varying float vChosen;varying float vSize;
uniform float pixels;
void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);float far=length(p.xyz);
  // What the ring encloses stands out from the panel, so the ring is drawn that much closer to the eye.
  p.xyz*=1.-${LIFT}/far-diameter*.3;
  gl_Position=projectionMatrix*p;
  vSize=diameter*projectionMatrix[1][1]*pixels*.5;gl_PointSize=vSize;vChosen=chosen;
}`;
const FRAGMENT=`
varying float vChosen;varying float vSize;uniform float line,hint;uniform vec3 blue;
void main(){
  float away=(.5-length(gl_PointCoord-.5))*vSize,edge=line*.5; // from the outer edge inwards, in pixels
  float ring=smoothstep(edge,edge+1.,away)*smoothstep(edge+line+1.,edge+line,away);
  float shade=smoothstep(0.,1.,away)*smoothstep(line*2.+1.,line*2.,away); // dark rims, for bright panels
  float a=max(ring,shade*.45)*mix(hint*.9,1.,vChosen);
  if(a<.01)discard;
  gl_FragColor=vec4(mix(vec3(1.),blue,vChosen)*ring,a);
}`;
/**
 * places: see aim-logic.mjs. layer: the pass of viewer.mjs that draws blended parts, after the cockpit.
 * getView(): {pose,size,ratio}, ratio being device pixels for each CSS pixel. onChange() asks for a new picture.
 */
export function createMarkers({scene,layer,places,getState,getView,isStill,onChange}){
  const count=places.operable.length,geometry=new THREE.BufferGeometry(),ring={};
  const attribute=(name,size)=>{
    const made=new THREE.BufferAttribute(new Float32Array(count*size),size).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name,made);return made;
  };
  const position=attribute("position",3),diameter=attribute("diameter",1),chosen=attribute("chosen",1);
  const uniforms={pixels:{value:1},line:{value:2},hint:{value:0},blue:{value:new THREE.Color(RING).convertLinearToSRGB()}}; // drawn as it is
  const material=new THREE.ShaderMaterial({vertexShader:VERTEX,fragmentShader:FRAGMENT,uniforms,transparent:true,depthWrite:false,toneMapped:false});
  const points=new THREE.Points(geometry,material);
  points.frustumCulled=false;points.visible=false;points.layers.set(layer);points.name="markers";scene.add(points);
  let selected=null,wanted=0,from=0,until=0; // hints: how long they are wanted, and from and until when they are shown
  const seen=new Float64Array(11); // the pose and the size of the picture the rings were made for
  /** Turning the head and zooming change how wide a part looks, and with it the area that reacts to the finger. */
  function viewChanged(){
    const {pose,size}=getView();let changed=false;
    for(let i=0;i<11;i++){const v=i<9?pose[i]:i===9?size.width:size.height;if(seen[i]!==v){seen[i]=v;changed=true;}}
    return changed;
  }
  /** Writes one ring. The shader takes its size as an angle. */
  function put(i,id,width,isChosen){
    const {pose,size}=getView();
    position.setXYZ(i,...places.centre(id,getState()));
    diameter.setX(i,width*radiansPerPixel(pose[6],size.height));chosen.setX(i,isChosen?1:0);
  }
  function fill(){
    const {pose,size}=getView(),state=getState();let used=0;
    if(wanted)for(const id of places.operable)if(id!==selected)put(used++,id,Math.max(HINT_LEAST,places.ring(id,state,pose,size,ring).part+HINT_MARGIN),false);
    if(selected)put(used++,selected,places.ring(selected,state,pose,size,ring).radius*2,true);
    geometry.setDrawRange(0,used);points.visible=used>0;
    for(const a of [position,diameter,chosen])a.needsUpdate=true;
    onChange();
  }
  function hasMoved(){
    const i=geometry.drawRange.count-1,p=places.centre(selected,getState()),{pose,size}=getView(); // the selected one is the last
    return p.some((v,k)=>Math.fround(v)!==position.array[i*3+k])||
      Math.fround(places.ring(selected,getState(),pose,size,ring).radius*2*radiansPerPixel(pose[6],size.height))!==diameter.array[i];
  }
  return {
    get visible(){return points.visible;},
    select(id){if(id!==selected){selected=id;fill();}},
    /** The state has changed, which it does all the time while something runs. A picture is due only if the selected control has moved. */
    refresh(){if(selected&&(wanted||hasMoved()))fill();},
    /** Shows for so many milliseconds what can be operated. */
    showAll(ms){wanted=ms;until=0;fill();},
    /** Call before every frame. */
    update(now){
      if(!points.visible)return;
      const {size,ratio}=getView();uniforms.pixels.value=size.height*ratio;uniforms.line.value=LINE*ratio;
      if(viewChanged()&&selected)fill();
      if(!wanted)return;
      if(!until){from=now;until=now+wanted;} // counted from the first picture, however long that one takes
      const hint=now>=until?0:isStill()?1:Math.min(1,(now-from)/FADE_MS,(until-now)/FADE_MS);
      if(now>=until){wanted=0;fill();}
      if(hint!==uniforms.hint.value){uniforms.hint.value=Math.max(0,hint);onChange();}
    },
    /** For another eye the rings would have the wrong size. */
    clear(){selected=null;wanted=0;if(points.visible)fill();},
    dispose(){scene.remove(points);geometry.dispose();material.dispose();}
  };
}
