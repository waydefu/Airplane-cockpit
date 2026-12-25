// SPDX-License-Identifier: GPL-2.0-only
// Draws the lamps of cars, one draw for all of them. White for whoever looks at the front of a car, red from behind. Where they drive: road-lamps-logic.mjs.
import * as THREE from "three";
import {motorwayWay, roadLamps, roadTime} from "./road-lamps-logic.mjs";
import {POINT_FS} from "./environment-shaders.mjs";
import {STAND} from "./environment-logic.mjs";
import {VEHICLES} from "./traffic-logic.mjs";

const ROAD_VS = /*glsl*/`
attribute vec3 car;attribute vec2 look;varying vec3 vColor;varying float vSoft,vCore;
uniform float uPix,uOn,uTime,uHaze,uLength;uniform vec3 uWay[CORNERS];uniform vec4 uMovers[MOVERS];
void main(){
  vec3 p;vec2 ahead;float size=.8,ends=1.,both=1.;
  if(car.z>-5.5&&car.z<-.5){ // a vehicle of the airport: x, z, cosine and sine of its turn
    vec4 m=uMovers[int(-car.z-.5)];ahead=vec2(-m.z,m.w);p=vec3(m.x+ahead.x*car.x-ahead.y*car.y,GROUND+.75,m.y+ahead.y*car.x+ahead.x*car.y);ahead*=look.y;both=look.y;size=.62;
  }else{
    float s=mod(car.x+car.z*uTime,uLength),at=s/uLength*float(CORNERS-1);int i=min(int(at),CORNERS-2);
    vec3 a=uWay[i],b=uWay[i+1];ahead=normalize(b.xz-a.xz);p=mix(a,b,at-float(i));p.xz+=vec2(-ahead.y,ahead.x)*car.y;ahead*=sign(car.z);
    ends=smoothstep(0.,150.,min(s,uLength-s));
  }
  vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;float d=length(v.xyz),facing=dot(ahead,normalize(cameraPosition.xz-p.xz));
  bool front=both>0.&&facing>0.;float beam=front?.30+2.4*pow(facing,6.):.55*smoothstep(-.1,.5,car.z>-5.5&&car.z<-.5?facing:-facing);
  float glow=size*uPix*(front?5.5+4.*facing*facing+300./(d+45.):4.5+220./(d+45.))*(1.+uHaze*.45),point=max(1.5,size*uPix*(.6+80./(d+60.)));
  vColor=(front?vec3(1.,.93,.78):vec3(1.,.05,.02))*(look.x*beam*ends*uOn*exp(-d*uHaze*.0011)*clamp(1500./(d+400.),.4,1.5));
  vSoft=1.;vCore=min(.25,point*point/(glow*glow)*.25);gl_PointSize=clamp(glow,1.6,48.);if(uOn<.01)gl_Position=vec4(2.,2.,2.,1.);
}`;

/**
 * baked: the lamps in the file of the airport. places: where the vehicles are, uMovers in environment-shaders.mjs. uniforms, put, keep: see airport-lamps.mjs.
 * Returns {points, drawn(time, moving)}: call drawn() after each picture; moving: whether things may move by themselves. The cars never ask for a picture of their own, that would cost a phone its battery.
 */
export function createRoadLamps(baked, places, {uPix, uOn, uHaze}, {put, keep}, random = Math.random) {
  const way = motorwayWay(baked), corners = way.length / 3;
  let length = 0;
  for (let i = 3; i < way.length; i += 3) length += Math.hypot(way[i] - way[i - 3], way[i + 2] - way[i - 1]);
  const {car, look} = roadLamps(length, random), geometry = keep(new THREE.BufferGeometry()), uTime = {value: 0};
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(car), 3)); // three counts the points by it
  geometry.setAttribute("car", new THREE.BufferAttribute(new Float32Array(car), 3));
  geometry.setAttribute("look", new THREE.BufferAttribute(new Float32Array(look), 2));
  const list = Array.from({length: corners}, (_, i) => new THREE.Vector3(...way.slice(3 * i, 3 * i + 3)));
  const points = put(new THREE.Points(geometry, keep(new THREE.ShaderMaterial({vertexShader: ROAD_VS, fragmentShader: POINT_FS,
    defines: {CORNERS: corners, MOVERS: VEHICLES.length, GROUND: STAND.groundY.toFixed(4)},
    uniforms: {uPix, uOn, uTime, uHaze, uLength: {value: length}, uWay: {value: list}, uMovers: {value: places}, uMirrored: {value: 0}},
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false}))), 4, "road-lamps");
  points.frustumCulled = false; points.visible = false;
  let last = 0;
  return {points, drawn(time, moving) {
    if (moving) uTime.value = roadTime(uTime.value, last, time);
    last = time;
  }};
}
