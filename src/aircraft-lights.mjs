// SPDX-License-Identifier: GPL-2.0-only
// The lamps of the aircraft: how bright each lens glows, the glare around it, and the light it throws on the apron,
// the fin and the wing. One object for the glare, one for the pools of light.
//
// Places and directions come from Models/A320-common.xml and Models/Lights of the upstream model (GPL-2.0).
// Colours are the usual aviation red, green and white; brightness is set by eye (示意).
import * as THREE from "three";
import {LAMPS,LAMP} from "./aircraft-lamps.mjs";
import {lampLevels} from "./aircraft-logic.mjs";
import {exteriorLighting,noseLegDown} from "./exterior-lights-logic.mjs";
import {hasAc} from "./electrical-logic.mjs";
import {deckLights} from "./cockpit-glass-logic.mjs";
import {AIRCRAFT_STARS,GREEN,RED,WHITE,lampAt as at,placeOfLamp} from "./aircraft-stars-logic.mjs";
import {darkness} from "./lamp-stars-logic.mjs";
import {readRuns} from "./lamp-sight-logic.mjs";
import {SIGHT} from "./lamp-sight-data.mjs";
import {GROUND_LEVEL} from "./outside-logic.mjs";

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
 */
const LENS={
  navRed:[RED,9],navGreen:[GREEN,7],navWhite:[WHITE,8],strobe:[WHITE,22],beaconTop:[RED,16],beaconBottom:[RED,16],
  landingLeft:[WHITE,14],landingRight:[WHITE,14],taxi:[WHITE,14],takeoff:[WHITE,14],turnoff:[WHITE,10],wingScan:[WHITE,8],
  cabin:[TUNGSTEN,3.2],cockpit:[WARM,7.5]
};
// Pools on the ground while the aircraft stands: lamp, middle x and z, half length along x and half width, brightness. Later the rays go on
// from there, as in ground-light-logic.mjs, and the light with them. From POOLS_END metres up there is nothing to be seen of it.
const POOLS=[
  ["taxi",-7,0,9,3.4,.27],["takeoff",-9.5,0,11.5,3.7,.32],["turnoff",-6,8.5,9,5,.24],["turnoff",-6,-8.5,9,5,.24],
  ["landingLeft",-10,2.6,17,3.8,.60],["landingRight",-10,-2.6,17,3.8,.60],
  ["beaconBottom",12.5,0,7,7,.10],["navRed",18.3,17,3.2,3.2,.035],["navGreen",18.3,-17,3.2,3.2,.035]
];
const POOL_LEVEL=GROUND_LEVEL+.015,POOLS_END=40;
// Floodlights on the aircraft: logo lights in the tailplane shine on the fin, wing lights on the leading edge. cone: see `spots` of outside-material.mjs. The logo
// lights aim at the top of the fin, their wide edge reaches its root: so it is lit evenly although the top is twice as far away.
const SPOTS=[
  {lamp:"logo",from:[32.4,1.40,4.3],to:[32.3,7.0,0],power:44,cone:[.42,.98,14]},{lamp:"logo",from:[32.4,1.40,-4.3],to:[32.3,7.0,0],power:44,cone:[.42,.98,14]},
  {lamp:"wing",from:at(-10.0,-2.1,-.2),to:[14.6,-.6,8.5],power:9,cone:[.80,.97,0]},{lamp:"wing",from:at(-10.0,2.1,-.2),to:[14.6,-.6,-8.5],power:9,cone:[.80,.97,0]}
];

const POOL_VS=/*glsl*/`
attribute vec2 shine;attribute vec3 lamp;uniform float levels[${LAMPS.length}];varying vec2 vUv;varying vec3 vColor;varying float vNear;
void main(){
  // From the lamp through this corner on to the ground. vNear: w of ground-light-logic.mjs the other way round, 1 while the aircraft stands, 0 at the horizon.
  vec3 from=(modelMatrix*vec4(lamp,1.)).xyz,way=mat3(modelMatrix)*(position-lamp);
  float high=lamp.y-(${POOL_LEVEL.toFixed(3)}),higher=(from.y-(${POOL_LEVEL.toFixed(3)}))/high;vNear=-way.y/high;
  vUv=uv*2.-1.;vColor=color*levels[int(shine.x+.5)]*shine.y/(higher*higher);
  vec2 at=from.xz*vNear+way.xz*higher;gl_Position=projectionMatrix*viewMatrix*vec4(at.x,${POOL_LEVEL.toFixed(3)}*vNear,at.y,vNear);
}`;
const POOL_FS=/*glsl*/`
varying vec2 vUv;varying vec3 vColor;varying float vNear;uniform float strength;
void main(){float r=dot(vUv,vUv);if(r>1.||vNear<=0.)discard;gl_FragColor=vec4(vColor*strength*pow(1.-r,2.)*vNear*vNear*vNear,1.);}`;

/** `uniforms` are the shared ones of the outside views. stars: from createStars(), draws the dazzle. calm: lamps do not flash. */
export function createAircraftLights({uniforms,stars,calm=false}){
  const levels=new Float32Array(LAMPS.length),lighting={},cabin={cabin:0,cockpit:0,calm,noseGear:true};
  const lamps=LAMPS.map(()=>new THREE.Vector3());
  const spots={from:[],to:[],color:[],cone:[],on:{value:false}};
  for(const s of SPOTS){spots.from.push(new THREE.Vector3(...s.from));spots.to.push(new THREE.Vector3(...s.to));spots.color.push(new THREE.Vector3());spots.cone.push(new THREE.Vector3(...s.cone));}
  const own={levels:{value:levels},strength:{value:1}};
  const attribute=(g,name,data,size)=>g.setAttribute(name,new THREE.Float32BufferAttribute(data,size));
  const additive={uniforms:own,vertexColors:true,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false};
  const dazzle=AIRCRAFT_STARS.map((star,i)=>({...star,cells:readRuns(SIGHT[i]),level:0}));stars?.add(dazzle);

  const flat=new THREE.BufferGeometry(),p=[],uv=[],c=[],shine=[],from=[],index=[];
  POOLS.forEach(([lamp,x,z,a,b,power],i)=>{
    const place=placeOfLamp(lamp);
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){p.push(x+(u*2-1)*a,POOL_LEVEL,z+(v*2-1)*b);uv.push(u,v);c.push(...LENS[lamp][0]);shine.push(LAMP[lamp]-1,power);from.push(...place);}
    index.push(i*4,i*4+2,i*4+1,i*4,i*4+3,i*4+2);
  });
  attribute(flat,"position",p,3);attribute(flat,"uv",uv,2);attribute(flat,"color",c,3);attribute(flat,"shine",shine,2);attribute(flat,"lamp",from,3);flat.setIndex(index);
  const pools=new THREE.Mesh(flat,new THREE.ShaderMaterial({...additive,vertexShader:POOL_VS,fragmentShader:POOL_FS,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4}));

  const object=new THREE.Group();object.name="aircraft-lights";object.add(pools);
  pools.frustumCulled=false;pools.matrixAutoUpdate=false;pools.visible=false;pools.renderOrder=3;
  // Lamps the eye sees directly come first in LAMPS; the last two are lit windows.
  const lampCount=LAMP.cabin-1,shown=new Float32Array(LAMPS.length+2),wanted=new Float32Array(shown.length);
  let clock=0,flashing=false,stale=true,relit=true,height=0;
  /** Copies the levels just computed; true if one of them differs from the last picture. */
  function changed(){
    wanted.set(levels);wanted[LAMPS.length]=+lighting.logo;wanted[LAMPS.length+1]=+lighting.wing;
    const same=wanted.every((x,i)=>x===shown[i]);shown.set(wanted);return !same;
  }
  return {
    object,lamps,spots,
    setState(state){
      exteriorLighting(state,lighting);
      cabin.cabin=cabinLight(state);cabin.cockpit=deckLights(state).dome;
      cabin.noseGear=noseLegDown(state);
      flashing=!calm&&(lighting.beacon||lighting.strobe);stale=true;
    },
    /** toScene: where the aircraft is. The floodlights are computed in the scene, and the pools stay on the ground, wherever their rays meet it. */
    place(toScene){
      SPOTS.forEach((s,i)=>{spots.from[i].set(...s.from).applyMatrix4(toScene);spots.to[i].set(...s.to).applyMatrix4(toScene);});
      height=toScene.elements[13];relit=true;
    },
    /** dt in seconds. Returns true when a lamp changed. */
    update(dt){
      if(!flashing&&!stale&&!relit)return false;
      clock+=dt;stale=false;lampLevels(lighting,cabin,clock,levels);
      if(!changed()&&!relit)return false;
      relit=false;
      // Daylight outshines lamps: the exposure of the scenery is much lower then.
      const night=uniforms.night.value,after=darkness(uniforms),windows=seenFromOutside(after);own.strength.value=.22+.78*night;
      LAMPS.forEach((name,i)=>{
        const [colour,power]=LENS[name];
        lamps[i].set(...colour).multiplyScalar(levels[i]*power*(i<lampCount?1:name==="cabin"?windows*windows:windows));
      });
      const dark=night>.02;
      for(const star of dazzle)star.level=star.lamp==="logo"?+lighting.logo:levels[LAMP[star.lamp]-1];
      pools.visible=dark&&height<POOLS_END&&levels.some((x,i)=>x>0&&i<lampCount);
      spots.on.value=after>.02&&(lighting.logo||lighting.wing);
      SPOTS.forEach((s,i)=>spots.color[i].set(...WHITE).multiplyScalar(lighting[s.lamp]?s.power*after:0));
      return true;
    },
    /** Call after time or weather changed. */
    relight(){relit=true;},
    dispose(){stars?.remove(dazzle);flat.dispose();pools.material.dispose();}
  };
}
