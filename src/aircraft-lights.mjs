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
import {ORIGIN} from "./aircraft-parts.mjs";
import {fit} from "./aircraft-fit.mjs";
import {GROUND_LEVEL} from "./outside-logic.mjs";

const RED=[1,.06,.03],GREEN=[.05,1,.35],WHITE=[1,.95,.88],WARM=[1,.82,.60];
/**
 * Colour of a glowing lens. Cabin windows are nearly black, so theirs is large to show through (see GLASS_TINT); that of
 * the cockpit is the light a white surface one metre below the dome light sends out.
 */
export const GLASS_TINT=.022;
/** How bright what is lit inside looks from outside. Daylight outshines it: the exposure of the scenery is much lower then. */
export const seenFromOutside=night=>.10+.90*night;
// The beacons are little brighter than their red glass can be: more would turn yellow or white on the screen. Their glare is drawn apart.
const LENS={
  navRed:[RED,9],navGreen:[GREEN,7],navWhite:[WHITE,8],strobe:[WHITE,22],beaconTop:[RED,2.4],beaconBottom:[RED,2.4],
  landingLeft:[WHITE,14],landingRight:[WHITE,14],taxi:[WHITE,14],takeoff:[WHITE,14],turnoff:[WHITE,10],wingScan:[WHITE,8],
  cabin:[WARM,.42/GLASS_TINT],cockpit:[WARM,1.7]
};
const at=(x,y,z,object="Fuselage")=>fit(object,[x+ORIGIN[0],z+ORIGIN[1],-y+ORIGIN[2]]); // moves with the object that carries it
// lamp, place, size of the glare in metres, brightness, direction it shines (null: all round)
const AHEAD=[-.97,-.24,0];
const GLARE=[
  ["navRed",at(1.50,-16.42,.33,"Wings"),.55,1.1,[-.7,0,.7]],["navGreen",at(1.50,16.42,.33,"Wings"),.55,1.1,[-.7,0,-.7]],
  ["navWhite",at(18.86,.05,.67),.5,1,[1,0,0]],
  ["strobe",at(2.25,-17.2,.72,"SharkletL"),1.7,3,null],["strobe",at(2.25,17.2,.72,"SharkletR"),1.7,3,null],["strobe",at(18.86,-.05,.67),1.5,3,[1,0,0]],
  ["beaconTop",at(-3.586,0,2.05),1.1,2,null],["beaconBottom",at(-3.97,0,-2.62),1.1,2,null],
  ["landingLeft",at(-2.20,-2.22,-1.72,"LightWing"),1.9,3.2,AHEAD],["landingRight",at(-2.20,2.22,-1.72,"LightWing"),1.9,3.2,AHEAD],
  ["takeoff",at(-13.62,-.185,-2.31,"NLGFitting"),1.5,3,AHEAD],["taxi",at(-13.57,.204,-2.29,"NLGFitting"),1.2,2.6,AHEAD],
  ["turnoff",at(-13.60,-.21,-2.84,"NLGFitting"),1,2,[-.80,-.1,.6]],["turnoff",at(-13.60,.21,-2.84,"NLGFitting"),1,2,[-.80,-.1,-.6]],
  ["wingScan",at(-10.0,-2.02,-.2),.5,1,[.6,0,.8]],["wingScan",at(-10.0,2.02,-.2),.5,1,[.6,0,-.8]]
];
// Pools on the ground while the aircraft stands: lamp, middle x and z, half length along x and half width, brightness. Later the rays go on
// from there, as in ground-light-logic.mjs, and the light with them. From POOLS_END metres up there is nothing to be seen of it.
const POOLS=[
  ["taxi",-7,0,9,3.4,.27],["takeoff",-9.5,0,11.5,3.7,.32],["turnoff",-6,8.5,9,5,.24],["turnoff",-6,-8.5,9,5,.24],
  ["landingLeft",-10,2.6,17,3.8,.60],["landingRight",-10,-2.6,17,3.8,.60],
  ["beaconBottom",12.5,0,7,7,.10],["navRed",18.3,17,3.2,3.2,.035],["navGreen",18.3,-17,3.2,3.2,.035]
];
const POOL_LEVEL=GROUND_LEVEL+.015,POOLS_END=40;
// Floodlights on the aircraft: logo lights in the tailplane shine on the fin, wing lights on the leading edge.
const SPOTS=[
  {lamp:"logo",from:[32.6,1.35,4.3],to:[33.0,5.6,0],power:13},{lamp:"logo",from:[32.6,1.35,-4.3],to:[33.0,5.6,0],power:13},
  {lamp:"wing",from:at(-10.0,-2.1,-.2),to:[14.6,-.6,8.5],power:9},{lamp:"wing",from:at(-10.0,2.1,-.2),to:[14.6,-.6,-8.5],power:9}
];

const GLARE_VS=/*glsl*/`
attribute vec4 shine;attribute vec3 direction;uniform float levels[${LAMPS.length}],height;uniform vec3 haze;
varying vec3 vColor;
void main(){
  vec4 world=modelMatrix*vec4(position,1.);vec3 toEye=cameraPosition-world.xyz;float dist=length(toEye);toEye/=dist;
  float beam=dot(direction,direction)<.1?1.:smoothstep(-.12,.9,dot(mat3(modelMatrix)*normalize(direction),toEye));
  float level=levels[int(shine.x+.5)]*shine.z*beam*beam;vColor=color*level*exp(-dist*haze.g);
  world.xyz+=toEye*.12;gl_Position=projectionMatrix*viewMatrix*world;
  gl_PointSize=max(3.,shine.y*height*projectionMatrix[1][1]*.5/dist)*(level>.002?1.:0.);
  if(level<=.002)gl_Position=vec4(2.,2.,2.,1.);
}`;
const GLARE_FS=/*glsl*/`
varying vec3 vColor;uniform float strength;
void main(){
  vec2 d=gl_PointCoord*2.-1.;float r=dot(d,d);if(r>1.)discard;
  // A bright core and a soft halo, as in an eye or a lens.
  float a=exp(-r*26.)*1.6+exp(-r*5.)*.22;gl_FragColor=vec4(mix(vColor,vec3(max(vColor.r,max(vColor.g,vColor.b))),exp(-r*60.)*.6)*a*(1.-r)*strength,1.);
}`;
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

/** `uniforms` are the shared ones of the outside views. calm: lamps do not flash. */
export function createAircraftLights({uniforms,calm=false}){
  const levels=new Float32Array(LAMPS.length),lighting={},cabin={cabin:false,cockpit:false,calm,noseGear:true};
  const lamps=LAMPS.map(()=>new THREE.Vector3());
  const spots={from:[],to:[],color:[],on:{value:false}};
  for(const s of SPOTS){spots.from.push(new THREE.Vector3(...s.from));spots.to.push(new THREE.Vector3(...s.to));spots.color.push(new THREE.Vector3());}
  const own={levels:{value:levels},height:{value:800},strength:{value:1},haze:uniforms.haze};
  const attribute=(g,name,data,size)=>g.setAttribute(name,new THREE.Float32BufferAttribute(data,size));

  const dots=new THREE.BufferGeometry();
  attribute(dots,"position",GLARE.flatMap(g=>g[1]),3);attribute(dots,"color",GLARE.flatMap(g=>LENS[g[0]][0]),3);
  attribute(dots,"shine",GLARE.flatMap(g=>[LAMP[g[0]]-1,g[2],g[3],0]),4);attribute(dots,"direction",GLARE.flatMap(g=>g[4]||[0,0,0]),3);
  const additive={uniforms:own,vertexColors:true,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false};
  const glare=new THREE.Points(dots,new THREE.ShaderMaterial({...additive,vertexShader:GLARE_VS,fragmentShader:GLARE_FS}));

  const flat=new THREE.BufferGeometry(),p=[],uv=[],c=[],shine=[],from=[],index=[];
  POOLS.forEach(([lamp,x,z,a,b,power],i)=>{
    const place=GLARE.find(g=>g[0]===lamp)[1];
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){p.push(x+(u*2-1)*a,POOL_LEVEL,z+(v*2-1)*b);uv.push(u,v);c.push(...LENS[lamp][0]);shine.push(LAMP[lamp]-1,power);from.push(...place);}
    index.push(i*4,i*4+2,i*4+1,i*4,i*4+3,i*4+2);
  });
  attribute(flat,"position",p,3);attribute(flat,"uv",uv,2);attribute(flat,"color",c,3);attribute(flat,"shine",shine,2);attribute(flat,"lamp",from,3);flat.setIndex(index);
  const pools=new THREE.Mesh(flat,new THREE.ShaderMaterial({...additive,vertexShader:POOL_VS,fragmentShader:POOL_FS,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4}));

  const object=new THREE.Group();object.name="aircraft-lights";object.add(pools,glare);
  for(const o of [glare,pools]){o.frustumCulled=false;o.matrixAutoUpdate=false;o.visible=false;}
  glare.renderOrder=6;pools.renderOrder=3;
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
      // The cockpit has no cabin light switch, so the cabin counts as lit while the aircraft has mains power (示意).
      cabin.cabin=hasAc(state);cabin.cockpit=deckLights(state).dome;
      cabin.noseGear=noseLegDown(state);
      flashing=!calm&&(lighting.beacon||lighting.strobe);stale=true;
    },
    /** toScene: where the aircraft is. The floodlights are computed in the scene, and the pools stay on the ground, wherever their rays meet it. */
    place(toScene){
      SPOTS.forEach((s,i)=>{spots.from[i].set(...s.from).applyMatrix4(toScene);spots.to[i].set(...s.to).applyMatrix4(toScene);});
      height=toScene.elements[13];relit=true;
    },
    /** dt in seconds, pixels: height of the picture. Returns true when a lamp changed. */
    update(dt,pixels){
      own.height.value=pixels;
      if(!flashing&&!stale&&!relit)return false;
      clock+=dt;stale=false;lampLevels(lighting,cabin,clock,levels);
      if(!changed()&&!relit)return false;
      relit=false;
      // Daylight outshines lamps: the exposure of the scenery is much lower then.
      const night=uniforms.night.value,windows=seenFromOutside(night);own.strength.value=.22+.78*night;
      LAMPS.forEach((name,i)=>{
        const [colour,power]=LENS[name];
        lamps[i].set(...colour).multiplyScalar(levels[i]*power*(i<lampCount?1:windows));
      });
      const dark=night>.02;
      glare.visible=levels.some((x,i)=>x>0&&i<lampCount);pools.visible=glare.visible&&dark&&height<POOLS_END;
      spots.on.value=dark&&(lighting.logo||lighting.wing);
      SPOTS.forEach((s,i)=>spots.color[i].set(...WHITE).multiplyScalar(lighting[s.lamp]?s.power*night:0));
      return true;
    },
    /** Call after time or weather changed. */
    relight(){relit=true;},
    dispose(){for(const o of [glare,pools]){o.geometry.dispose();o.material.dispose();}}
  };
}
