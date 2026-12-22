// SPDX-License-Identifier: GPL-2.0-only
// The light on the flight deck: takes the light of the scenery and of the cockpit lamps to the three.js lights and to
// the baked surfaces.
import * as THREE from "three";

function setColor(color,value){
  if(Array.isArray(value))color.setRGB(value[0],value[1],value[2]);
  else if(value!==undefined&&value!==null)color.set(value);
}
/** layers: the draw layers every light belongs to. */
export function createCockpitLight({scene,layers}){
  const ambient=new THREE.HemisphereLight(0xb2d3e5,0x151e26,2.7);
  const sun=new THREE.DirectionalLight(0xffe8c5,2.9);sun.position.set(1,2,2);
  const fill=new THREE.DirectionalLight(0x73c1c5,1.3);fill.position.set(-2,1,0);
  for(const light of [ambient,sun,fill]){for(const layer of layers)light.layers.enable(layer);scene.add(light);}
  const forSurfaces={}; // reused
  return {
    /** l: from environment.getInteriorLight(). */
    apply(l){
      setColor(sun.color,l.sunColor);setColor(ambient.color,l.ambientColor);setColor(ambient.groundColor,l.groundColor);
      if(Number.isFinite(l.sunIntensity))sun.intensity=l.sunIntensity;
      if(Number.isFinite(l.ambientIntensity)){
        ambient.intensity=l.ambientIntensity;
        fill.color.copy(ambient.color);fill.intensity=l.ambientIntensity*.3; // skylight through the windscreen
      }
      if(l.sunDirection){sun.position.set(l.sunDirection[0],l.sunDirection[1],l.sunDirection[2]);sun.updateMatrixWorld(true);}
    },
    /** What the baked surfaces need. Without l (no scenery) they keep the daylight createSurfaces() starts with. */
    surfaceLight(l,lamps){
      if(l){
        forSurfaces.sunDirection=l.sunDirection;forSurfaces.sunColor=l.sunColor;forSurfaces.sunIntensity=l.sunIntensity;
        forSurfaces.skyColor=l.ambientColor;forSurfaces.groundColor=l.groundColor;forSurfaces.skyIntensity=l.ambientIntensity;
        forSurfaces.night=!!l.isNight;
      }
      forSurfaces.panel=lamps?.panel||0;forSurfaces.flood=lamps?.flood||0;forSurfaces.dome=lamps?.dome||0;
      return forSurfaces;
    }
  };
}
