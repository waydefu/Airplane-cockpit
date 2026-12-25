// SPDX-License-Identifier: GPL-2.0-only
// The lamps of the aircraft: how bright each lens glows, the glare around it, and the light it throws on the fin and the wing. The light on
// everything else comes from ship-light-logic.mjs.
//
// Places and directions come from Models/A320-common.xml and Models/Lights of the upstream model (GPL-2.0).
// Colours are the usual aviation red, green and white; brightness is set by eye (示意).
import * as THREE from "three";
import {LAMPS,LAMP} from "./aircraft-lamps.mjs";
import {lampLevels} from "./aircraft-logic.mjs";
import {exteriorLighting,noseLegDown} from "./exterior-lights-logic.mjs";
import {hasAc} from "./electrical-logic.mjs";
import {deckLights} from "./cockpit-glass-logic.mjs";
import {AIRCRAFT_STARS,GREEN,RED,WHITE,lampAt as at} from "./aircraft-stars-logic.mjs";
import {darkness} from "./lamp-stars-logic.mjs";
import {readRuns} from "./lamp-sight-logic.mjs";
import {SIGHT} from "./lamp-sight-data.mjs";

const WARM=[1,.82,.60],TUNGSTEN=[1,.71,.40];
/** How bright the cabin is lit, 0 to 1. It has no switch on the flight deck, so it counts as lit while the aircraft has mains power (示意). */
const cabinLight=state=>hasAc(state)?1:0;
/** Colour of all panes. */
export const GLASS_TINT=.022;
/** How bright what is lit inside looks from outside. Daylight outshines it: the exposure of the scenery is much lower then. */
export const seenFromOutside=dark=>.10+.90*dark;
/**
 * Colour of a glowing lens. For the cabin it is the light of a white surface near its ceiling, for the cockpit that of one a metre below the
 * dome light.
 * The beacons and the red and green lamps of the wing tips are little brighter than coloured glass can be: more would turn yellow or white on
 * the screen. Their dazzle is drawn apart.
 */
const LENS={
  navRed:[RED,1.1],navGreen:[GREEN,.8],navWhite:[WHITE,8],strobe:[WHITE,22],beaconTop:[RED,2.4],beaconBottom:[RED,2.4],
  landingLeft:[WHITE,14],landingRight:[WHITE,14],taxi:[WHITE,14],takeoff:[WHITE,14],turnoff:[WHITE,10],wingScan:[WHITE,8],
  cabin:[TUNGSTEN,3.2],cockpit:[WARM,7.5]
};
// Floodlights on the aircraft: logo lights in the tailplane shine on the fin, wing lights on the leading edge. cone: see `spots` of outside-material.mjs. The logo
// lights aim at the top of the fin, their wide edge reaches its root: so it is lit evenly although the top is twice as far away.
const SPOTS=[
  {lamp:"logo",from:[32.4,1.40,4.3],to:[32.3,7.0,0],power:44,cone:[.42,.98,14]},{lamp:"logo",from:[32.4,1.40,-4.3],to:[32.3,7.0,0],power:44,cone:[.42,.98,14]},
  {lamp:"wing",from:at(-10.0,-2.1,-.2),to:[14.6,-.6,8.5],power:9,cone:[.80,.97,0]},{lamp:"wing",from:at(-10.0,2.1,-.2),to:[14.6,-.6,-8.5],power:9,cone:[.80,.97,0]}
];

/** `uniforms` are the shared ones of the outside views. stars: from createStars(), draws the dazzle. calm: lamps do not flash. */
export function createAircraftLights({uniforms,stars,calm=false}){
  const levels=new Float32Array(LAMPS.length),lighting={},cabin={cabin:0,cockpit:0,calm,noseGear:true};
  const lamps=LAMPS.map(()=>new THREE.Vector3());
  const spots={from:[],to:[],color:[],cone:[],on:{value:false}};
  for(const s of SPOTS){spots.from.push(new THREE.Vector3(...s.from));spots.to.push(new THREE.Vector3(...s.to));spots.color.push(new THREE.Vector3());spots.cone.push(new THREE.Vector3(...s.cone));}
  const dazzle=AIRCRAFT_STARS.map((star,i)=>({...star,cells:readRuns(SIGHT[i]),level:0}));stars?.add(dazzle);

  // Lamps the eye sees directly come first in LAMPS; the last two are lit windows.
  const lampCount=LAMP.cabin-1,shown=new Float32Array(LAMPS.length+2),wanted=new Float32Array(shown.length);
  let clock=0,flashing=false,stale=true,relit=true;
  /** Copies the levels just computed; true if one of them differs from the last picture. */
  function changed(){
    wanted.set(levels);wanted[LAMPS.length]=+lighting.logo;wanted[LAMPS.length+1]=+lighting.wing;
    const same=wanted.every((x,i)=>x===shown[i]);shown.set(wanted);return !same;
  }
  return {
    lamps,spots,
    setState(state){
      exteriorLighting(state,lighting);
      cabin.cabin=cabinLight(state);cabin.cockpit=deckLights(state).dome;
      cabin.noseGear=noseLegDown(state);
      flashing=!calm&&(lighting.beacon||lighting.strobe);stale=true;
    },
    /** toScene: where the aircraft is. The floodlights are computed in the scene. */
    place(toScene){
      SPOTS.forEach((s,i)=>{spots.from[i].set(...s.from).applyMatrix4(toScene);spots.to[i].set(...s.to).applyMatrix4(toScene);});
      relit=true;
    },
    /** dt in seconds. Returns true when a lamp changed. */
    update(dt){
      if(!flashing&&!stale&&!relit)return false;
      clock+=dt;stale=false;lampLevels(lighting,cabin,clock,levels);
      if(!changed()&&!relit)return false;
      relit=false;
      // Daylight outshines lamps: the exposure of the scenery is much lower then.
      const after=darkness(uniforms),windows=seenFromOutside(after);
      LAMPS.forEach((name,i)=>{
        const [colour,power]=LENS[name];
        lamps[i].set(...colour).multiplyScalar(levels[i]*power*(i<lampCount?1:name==="cabin"?windows*windows:windows));
      });
      for(const star of dazzle)star.level=star.lamp==="logo"?+lighting.logo:levels[LAMP[star.lamp]-1];
      uniforms.uBeacon.value=levels[LAMP.beaconBottom-1]*after;
      spots.on.value=after>.02&&(lighting.logo||lighting.wing);
      SPOTS.forEach((s,i)=>spots.color[i].set(...WHITE).multiplyScalar(lighting[s.lamp]?s.power*after:0));
      return true;
    },
    /** Call after time or weather changed. */
    relight(){relit=true;},
    dispose(){stars?.remove(dazzle);uniforms.uBeacon.value=0;}
  };
}
