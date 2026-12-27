// SPDX-License-Identifier: GPL-2.0-only
// The ground around the stand: the disc with the picture made for the eye there, the painted lines of the apron over it as sharp
// shapes, the map of the rubber beside all lines, and their materials, dry and wet, for the flight deck and for the outside views. environment.mjs gives it light and pictures.
import * as THREE from "three";
import {FARTHEST,marksMesh} from "./painted-lines-logic.mjs";
import {KEY_HOURS,STAND,sunPosition} from "./environment-logic.mjs";
import {outsideGroundUniforms} from "./environment-outside.mjs";
import {GROUND_FS,GROUND_VS} from "./environment-shaders.mjs";
import {SECTOR,groundDisc} from "./environment-shapes.mjs";
import {MAP,rubberMap} from "./rubber-logic.mjs";

/** The lines as one mesh. Its bounds are known: no line goes farther. */
function linesGeometry(){
  const {position,mark,row,index}=marksMesh(),g=new THREE.BufferGeometry();
  for(const [name,array,size] of [["position",position,2],["mark",mark,4],["row",row,1]])g.setAttribute(name,new THREE.BufferAttribute(array,size));
  g.setIndex(new THREE.BufferAttribute(index,1));g.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,STAND.groundY,0),FARTHEST);return g;
}
/** pattern: see createGround(). */
function rubber(pattern){
  const t=pattern(rubberMap(),MAP.width,MAP.height,THREE.RedFormat);t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;t.anisotropy=4;return t;
}
/**
 * pattern: how environment.mjs makes a texture that is calculated. make, add, runs: how environment.mjs builds a material, a mesh and a large mesh in its scene. forget(material): it is thrown away.
 * uniforms: uLevelSun, uAway, uReach, uToShip. stub: pictures to begin with.
 */
export function createGround({make,add,runs,pattern,forget,uniforms:given,stub}){
  const uniforms={uColor:{value:stub.grey},uLight:{value:stub.lit},uNight:{value:stub.black},uMirror:{value:stub.none},uRubber:{value:rubber(pattern)},uHalfPicture:{value:new THREE.Vector2(1,1)},...given,
    uOpenSun:{value:new THREE.Vector3(...KEY_HOURS.map(h=>sunPosition(h).direction[1]))}};
  // The errors of the depth of the disc's large triangles grow with the slope of the ground in the picture: at a flat angle lines lost points to it. Their depth is
  // moved by a share of that slope, a quarter of a point of the picture at every angle and distance: so what stands on a line still covers it, but for that quarter.
  const flat={polygonOffset:true,polygonOffsetFactor:-.25,polygonOffsetUnits:0};
  /** [disc, lines], each {dry, wet}, for the flight deck or, with OUTSIDE, for the outside views. */
  const materials=(own,defines)=>[[{},{}],[{MARKS:1},{transparent:true,depthWrite:false,...flat}]].map(([more,options])=>{
    const of=wet=>make(GROUND_VS,GROUND_FS,own,{side:THREE.DoubleSide,...options,defines:{...defines,...more,...wet}});return {dry:of({}),wet:of({WET:1})};});
  const inside=materials(uniforms,{});let outside=null,open=false,wet=false;
  const disc=runs(groundDisc(),inside[0].dry,1,"ground",{size:4*SECTOR,most:2,spare:8*SECTOR}),lines=add(linesGeometry(),inside[1].dry,1.25,"apron-marks");
  function lay(){const [below,above]=(open?outside.set:inside).map(m=>wet?m.wet:m.dry);for(const part of disc.meshes)part.material=below;lines.material=above;}
  return {
    uniforms,
    /** The pictures: colour, light by day, light at night, and what wet ground mirrors. */
    show([color,light,night,mirror]){uniforms.uColor.value=color;uniforms.uLight.value=light;uniforms.uNight.value=night;uniforms.uMirror.value=mirror;},
    setWet(on){wet=on;lay();},
    /** shared: the uniforms of the outside views, or null in the flight deck. A new set needs new materials, because all read the one shadow map in it. more: other uniforms of the outside views. */
    setOutside(shared,more){
      open=!!shared;
      if(shared&&shared!==outside?.shared){
        for(const m of outside?.set||[])for(const material of [m.dry,m.wet])forget(material);
        outside={shared,set:materials({...uniforms,...more,...outsideGroundUniforms(shared)},{OUTSIDE:1})};
      }
      lay();
    },
    visible(on){disc.show(on);lines.visible=on;},
    /** Before every picture: its size in pixels. */
    measure(width,height){uniforms.uHalfPicture.value.set(width/2,height/2);}
  };
}
