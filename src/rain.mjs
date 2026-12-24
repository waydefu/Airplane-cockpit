// SPDX-License-Identifier: GPL-2.0-only
// Rain: streaks around the eye, rings on the ground, and drops on the glass of the flight deck. Made when it first rains;
// environment.mjs says how hard it rains.
import * as THREE from "three";
import {BLOWN,SIZE,dropPicture} from "./glass-drops-logic.mjs";
import {RAIN_VS,RAIN_FS,SPLASH_VS,SPLASH_FS,PANE_VS,PANE_FS} from "./environment-shaders.mjs";

const LEAST=.02; // less than this is no rain
const JUMP=400; // m/s: faster it has only been put somewhere else
const NO_RINGS=30; // metres above the ground from which nobody sees the rings

/**
 * make, add, put, keep, pattern, random: how environment.mjs builds a material, a mesh and an object in its scene, what it throws
 * away at the end, a texture that repeats, and a generator. extra: its uniforms. ship: see viewer-pose.mjs.
 */
export function createRain({make,add,put,keep,pattern,random,extra,ship}){
  let streaks=null,rings=null,drops=null,glass=null,outside=false,high=0;const blown={value:0},place=new THREE.Vector3(NaN),before=new THREE.Vector3();
  function build(){
    const S=256,H=512,d=new Uint8Array(S*H),r=random(77);
    for(let i=0;i<210;i++){
      const x=r()*S|0,y=r()*H|0,len=12+r()**2*52,k=70+r()*150;
      for(let j=0;j<len;j++){const g=Math.sin(j/len*Math.PI)*k,o=((y+j)%H)*S;d[o+x]=Math.max(d[o+x],g);d[o+(x+1)%S]=Math.max(d[o+(x+1)%S],g*.4);}
    }
    streaks=add(new THREE.CylinderGeometry(9,9,16,40,1,true),make(RAIN_VS,RAIN_FS,{uStreaks:{value:pattern(d,S,H,THREE.RedFormat)},uTime:extra.uTime,uRain:extra.uRain},
      {side:THREE.BackSide,transparent:true,depthWrite:false}),6,"rain");streaks.frustumCulled=false;
    const n=240,s=new Float32Array(n*2);for(let i=0;i<n*2;i++)s[i]=r();
    const g=keep(new THREE.BufferGeometry());g.setAttribute("position",new THREE.BufferAttribute(new Float32Array(n*3),3));g.setAttribute("seed",new THREE.BufferAttribute(s,2));
    rings=put(new THREE.Points(g,keep(make(SPLASH_VS,SPLASH_FS,{uTime:extra.uTime,uPix:extra.uPix,uAway:extra.uAway},{transparent:true,depthWrite:false}))),5,"splash");rings.frustumCulled=false;
  }
  function show(){
    const falls=extra.uRain.value>LEAST;
    if(streaks){streaks.visible=falls;rings.visible=falls&&high<NO_RINGS;}
    if(drops)drops.visible=falls&&!outside;
  }
  return {
    /** The shape of the panes, once the airport's file is there. */
    set panes(geometry){glass=geometry;},
    /** w: see weatherAt() in environment-logic.mjs. out: seen from outside the aircraft, without its glass. */
    set(w,out){
      outside=out;
      if(w.rain&&!streaks)build();
      if(w.rain&&glass&&!drops){
        drops=add(glass,make(PANE_VS,PANE_FS,{uDrops:{value:pattern(dropPicture(random(4321)),SIZE,SIZE,THREE.RGBAFormat)},uTime:extra.uTime,uBlown:blown,
          uShipView:{value:ship.view},uShipTurn:{value:ship.turn},uShipEye:{value:ship.eye}},{transparent:true,depthWrite:false,side:THREE.DoubleSide}),7,"windscreen-drops");
        drops.frustumCulled=false;
      }
      show();
    },
    /** Every picture. dt in seconds: how fast the aircraft goes, and the wind with it, says how much water stays on the glass. */
    follow(dt){
      if(!drops||!(dt>0))return;
      before.copy(place);place.setFromMatrixPosition(ship.toScene);const speed=place.distanceTo(before)/dt;
      if(speed<JUMP)blown.value=THREE.MathUtils.damp(blown.value,THREE.MathUtils.smoothstep(speed,...BLOWN),2,dt);
    },
    /** metres: height of the eye above the ground. */
    climb(metres){if(metres<NO_RINGS!==high<NO_RINGS){high=metres;show();}}
  };
}
