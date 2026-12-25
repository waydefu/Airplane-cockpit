// SPDX-License-Identifier: GPL-2.0-only
// Draws the pavement that the aircraft rolls on: runway, taxiways, aprons and their lines, in the light of the scenery. Three
// draws without any downloaded picture. The lamps go into the ones of environment.mjs. Colours and grain are 示意.
//
// Around it lies the real ground (land.mjs), half a metre lower. Only when that cannot be had, a plain field goes with the eye.
import * as THREE from "three";
import {KEY_HOURS, STAND, sunPosition} from "./environment-logic.mjs";
import {CAR_LIGHT, FLOOD_LIGHT, LIVE_SHADOW, grain, outsideGroundUniforms} from "./environment-outside.mjs";
import {SCENERY_PARS, FINISH} from "./environment-shaders.mjs";
import {DEPTH, under} from "./land-shaders.mjs";
import {RUNWAY} from "./airport-logic.mjs";
import {LAMPS_AT} from "./ground-light-logic.mjs";
import {PAINT, SLOPE} from "./pavement-logic.mjs";
import {placePavement} from "./pavement-place-logic.mjs";
import {TURN} from "./scene-frame-logic.mjs";

export {BAKED_GROUND} from "./pavement-logic.mjs";

const f = x => x.toFixed(6), GROUND = STAND.groundY;
const AT = /*glsl*/`
vec2 runwayFrame(vec2 p){return vec2(${f(STAND.runwayLength / 2 + STAND.along)},${f(STAND.right)})
  +vec2(${f(-Math.cos(TURN))}*p.x+${f(Math.sin(TURN))}*p.y,${f(-Math.sin(TURN))}*p.x-${f(Math.cos(TURN))}*p.y);}`;
/** Light on level ground without shadows, wet or dry, and the haze. pud: how much water stands there, 0 to 1. */
const LIT = /*glsl*/`
uniform vec3 uKeyUp;uniform float uLevelSun;uniform sampler2D uGrain;uniform vec2 uShipAt;uniform vec3 uBeams;uniform mat3 uNoseRays,uWingRays;${FLOOD_LIGHT}${CAR_LIGHT}
#ifdef OUTSIDE
${LIVE_SHADOW}
#endif
/**
 * The light of lamps, which are so far aft in the aircraft, at d from it, see carryLight(): how far from the aircraft its ray meets the ground
 * when the aircraft stands, the cosine to straight ahead there, and how much of it is left. Beyond 150 m that is never more than all: a level ray has no end.
 */
vec3 rayOf(mat3 rays,float aft,vec2 d){
  vec3 q=rays*vec3(d,1.);float w=max(q.z,min(1.,length(d)/150.));vec2 at=q.xy/w-vec2(aft,0.);float r=length(at)+.01;
  return vec3(r,at.x/r,smoothstep(3.,14.,r)/(w*w*w));
}
/** On level ground at p: sun and sky, and the lights of the aircraft itself. */
vec3 levelLight(vec2 p){
  vec3 light=uSun*(dot(uKeyUp,uKey)*uLevelSun);
  #ifdef OUTSIDE
  light*=sunReaches(vec3(p.x,${f(GROUND)},p.y));
  #endif
  light+=uAmb;
  if(uBeams.x+uBeams.y+uBeams.z>0.){
    vec2 d=p-uShipAt;vec3 n=rayOf(uNoseRays,${f(LAMPS_AT.nose[0])},d),w=rayOf(uWingRays,${f(LAMPS_AT.wing[0])},d);
    light+=vec3(1.,.95,.86)*(n.z*(uBeams.x*1.8*smoothstep(.86,.985,n.y)/(1.+n.x*n.x/4500.)+uBeams.z*smoothstep(.3,.75,n.y)*(1.-smoothstep(.93,1.,n.y))/(1.+n.x*n.x/500.))
      +w.z*uBeams.y*(1.35*smoothstep(.955,.997,w.y)+.22*smoothstep(.80,.97,w.y))/(1.+w.x*w.x/26000.));
  }
  return light;
}
/** What the lamps of cars and those of the runway add on level ground: p in the scene, at along and across the runway, dist from the eye. Those of the runway light what is at their feet, 示意; far away that is less than a pixel. */
vec3 lampsAround(vec3 p,vec2 at,float dist){
  vec3 light=carLight(p,vec3(0.,1.,0.));
  if(uLamp>0.&&at.x>0.&&at.x<${f(RUNWAY.length)}){
    vec2 edge=vec2(mod(at.x,60.)-30.,abs(at.y)-31.5),mid=vec2(mod(at.x,30.)-15.,at.y-.4);
    light+=vec3(1.,.93,.78)*(uLamp*(1.-smoothstep(150.,500.,dist))*(.4/(1.+dot(edge,edge)/5.)+.35/(1.+dot(mid,mid)*2.)));
  }
  return light;
}
vec3 lit(vec3 alb,vec3 light,vec3 d,float dist,float pud){
  vec3 c=alb*(1.-.5*uWet)*light;
  if(uWet>0.){
    float up=max(-d.y/dist,.004),fr=.02+.98*pow(1.-up,5.);
    vec3 refl=skyAt(vec3(d.x,abs(d.y)*2.+.06*dist,d.z)/dist);
    #ifdef OUTSIDE
    refl=mix(refl,uAmb*.42+vec3(.10,.09,.075)*uLamp,mirrorsAircraft(cameraPosition+d,normalize(vec3(d.x,abs(d.y),d.z)))*.9);
    #endif
    c+=refl*(fr*uWet*mix(.10,.55,pud));
  }
  return fogged(c,skyAt(normalize(vec3(d.x,length(d.xz)*.035,d.z))),dist);
}`;
const SURFACE_VS = /*glsl*/`${SCENERY_PARS}${AT}
attribute float apron;varying vec3 vPos;varying vec2 vAt;varying float vApron;
void main(){vPos=position;vAt=runwayFrame(position.xz);vApron=apron;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);${under(DEPTH.asphalt+"+apron")}}`;
const SURFACE_FS = /*glsl*/`${SCENERY_PARS}${LIT}
varying vec3 vPos;varying vec2 vAt;varying float vApron;
void main(){
  vec3 d=vPos-cameraPosition;float dist=length(d);
  float fine=texture2D(uGrain,vAt*.23).r,broad=texture2D(uGrain,vAt*.021+.3).r,wide=texture2D(uGrain,vAt*.0037+.7).r,n=.35+.4*fine+.5*broad+.4*wide;
  float side=abs(vAt.y),runway=clamp((${f(RUNWAY.width / 2)}-side)/max(fwidth(vAt.y),.02)+.5,0.,1.);
  vec3 alb=mix(vec3(.082,.081,.080),vec3(.066,.066,.068),runway);
  // Rubber where aircraft touch down, in streaks along the runway.
  float end=min(vAt.x,${f(RUNWAY.length)}-vAt.x),streak=texture2D(uGrain,vec2(vAt.x*.0021,vAt.y*.19)).r;
  alb*=1.-runway*smoothstep(150.,330.,end)*(1.-smoothstep(650.,1000.,end))*exp(-side*side/70.)*(.25+.5*streak);
  if(vApron>.5){ // slabs of concrete; a joint thinner than a pixel becomes paler
    vec2 cell=fract(vAt/5.)*5.,w=fwidth(vAt);cell=min(cell,5.-cell);
    vec2 joint=(1.-smoothstep(vec2(.02),vec2(.05)+w,cell))*.07/(.07+w);
    alb=vec3(.27,.262,.243)*(1.-.6*max(joint.x,joint.y));
  }
  alb*=n;
  float slope=smoothstep(.02,.15,${f(GROUND)}-vPos.y);
  alb=mix(alb,mix(vec3(.052,.092,.02),vec3(.13,.128,.04),broad),slope);
  vec3 flood=floodLight(vPos.xz)*uLamp;
  #ifdef OUTSIDE
  flood*=lampReaches(vPos); // as on the picture of the ground, so that the shadow crosses its edge
  #endif
  vec3 light=levelLight(vPos.xz)+flood;
  light+=lampsAround(vPos,vAt,dist);
  gl_FragColor=vec4(lit(alb,light,d,dist,(1.-slope)*smoothstep(.45,.72,broad*.6+wide*.4)),1.);${FINISH}
}`;
// A line thinner than a pixel would flicker: it gets the width of a pixel and is as much paler instead.
const PAINT_VS = /*glsl*/`${SCENERY_PARS}${AT}
attribute vec4 line;uniform vec2 uHalfPicture;varying vec3 vPos;varying vec2 vAt;varying vec3 vLine;varying float vSide,vPale;
void main(){
  float side=sign(line.z),halfWidth=abs(line.z)*.05;vec2 out2=normalize(line.xy);
  vec2 way=vec2(${f(-Math.cos(TURN))}*out2.x-${f(Math.sin(TURN))}*out2.y,${f(Math.sin(TURN))}*out2.x-${f(Math.cos(TURN))}*out2.y);
  vec3 p=vec3(position.x,${f(GROUND)},position.y);
  vec4 c=projectionMatrix*viewMatrix*vec4(p,1.),e=projectionMatrix*viewMatrix*vec4(way.x,0.,way.y,0.);
  float w=max(c.w,1.),pixels=length((e.xy*w-c.xy*e.w)*uHalfPicture)/(w*w)*halfWidth; // half the width of the line
  float wider=c.w>0.?clamp(.6/max(pixels,1e-4),1.,60.):1.;
  p.xz+=way*(halfWidth*(wider-1.));
  vPos=p;vAt=runwayFrame(p.xz);vSide=side;vPale=wider;vLine=vec3(halfWidth,pixels,line.w);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);${under(DEPTH.paint)}
}`;
const PAINT_FS = /*glsl*/`${SCENERY_PARS}${LIT}
varying vec3 vPos;varying vec2 vAt;varying vec3 vLine;varying float vSide,vPale;
void main(){
  vec3 d=vPos-cameraPosition;float dist=length(d),n=texture2D(uGrain,vAt*.31).r,broad=texture2D(uGrain,vAt*.021+.3).r,a=(.72+.4*n)/vPale;
  if(vLine.z>${f(PAINT.doubleYellow - .5)})a*=mix(.67,step(1./3.,abs(vSide)),clamp(vLine.y-1.,0.,1.));
  vec3 alb=vLine.z>${f(PAINT.yellow - .5)}?vec3(.62,.40,.045):vec3(.60,.60,.57);
  gl_FragColor=vec4(lit(alb,levelLight(vPos.xz)+floodLight(vPos.xz)*uLamp+lampsAround(vPos,vAt,dist),d,dist,smoothstep(.45,.72,broad*.6+n*.4)),1.);${FINISH}
  gl_FragColor.a=min(a,1.);
}`;
const FIELD_VS = /*glsl*/`${SCENERY_PARS}${AT}
varying vec3 vPos,vFog;varying vec2 vAt;uniform float uReach;
void main(){
  // position: a direction and a distance from 0 to 1; the rings lie closer together near the eye.
  float r=3.+uReach*position.y*position.y*position.y;vec3 p=vec3(cameraPosition.x+position.x*r,${f(GROUND - SLOPE.drop)},cameraPosition.z+position.z*r);
  vPos=p;vAt=runwayFrame(p.xz);vec3 d=p-cameraPosition;vFog=skyAt(normalize(vec3(position.x,.035,position.z)));
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);${under(DEPTH.field)}
}`;
const FIELD_FS = /*glsl*/`${SCENERY_PARS}${LIT}
varying vec3 vPos,vFog;varying vec2 vAt;
void main(){
  vec3 d=vPos-cameraPosition;float dist=length(d);
  float fine=texture2D(uGrain,vAt*.11).r,broad=texture2D(uGrain,vAt*.013).r,wide=texture2D(uGrain,vAt*.0011).r;
  vec3 alb=mix(vec3(.052,.092,.02),vec3(.13,.128,.04),clamp(broad*.55+wide*.75-.15,0.,1.))*(.6+.8*fine);
  vec2 beyond=max(vec2(-200.,-330.)-vAt,vAt-vec2(2800.,620.));float town=smoothstep(0.,300.,max(beyond.x,beyond.y));
  alb=mix(alb,vec3(.115,.118,.108)*(.55+.9*texture2D(uGrain,vAt*.0045).r),town); // 示意 of a town, no picture of one
  vec3 c=alb*(1.-.4*uWet)*levelLight(vPos.xz);
  gl_FragColor=vec4(fogged(c,vFog,dist),1.);${FINISH}
}`;

/** A disc of directions: [cos, share of the reach, sin]. */
function disc(rings, sectors) {
  const position = [], index = [];
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= sectors; i++) {
    const a = i / sectors * 2 * Math.PI, k = position.push(Math.cos(a), j / rings, Math.sin(a)) / 3 - 1;
    if (j && i) index.push(k - 1, k - sectors - 2, k, k, k - sectors - 2, k - sectors - 1);
  }
  return {position, index};
}
const geometryOf = (attributes, index) => {
  const g = new THREE.BufferGeometry();
  for (const [name, array, size, normalized] of attributes) g.setAttribute(name, new THREE.BufferAttribute(array, size, normalized));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
};

/**
 * make, add, pattern: how environment.mjs builds a material, a mesh in its scene and a texture that repeats. levelSun: its
 * uniform. random(seed) returns a generator. ship: see viewer-pose.mjs.
 */
export function createPavement({make, add, pattern, random, levelSun, ship}) {
  const size = 256, {surface, paint, lamps} = placePavement(), {position, index} = disc(24, 48);
  const uniforms = {uGrain: {value: pattern(grain(size, random(23)), size, size, THREE.RedFormat)}, uLevelSun: levelSun,
    uShipAt: {value: ship.at}, uNoseRays: {value: ship.noseRays}, uWingRays: {value: ship.wingRays}, uBeams: {value: new THREE.Vector3()},
    uKeyUp: {value: new THREE.Vector3(...KEY_HOURS.map(hour => Math.max(0, sunPosition(hour).direction[1])))}};
  uniforms.uGrain.value.anisotropy = 4;
  const picture = {value: new THREE.Vector2(1, 1)}, reach = {value: 700};
  const both = {side: THREE.DoubleSide}, paintLies = {...both, transparent: true, depthWrite: false}, painted = {...uniforms, uHalfPicture: picture};
  /** The three materials; shared: the uniforms of the outside views, or null. */
  const materials = shared => {
    const more = shared ? {...outsideGroundUniforms(shared), uToShip: {value: ship.toShip}} : {}, defines = shared ? {OUTSIDE: 1} : {};
    return [[FIELD_VS, FIELD_FS, {...uniforms, uReach: reach}, both], [SURFACE_VS, SURFACE_FS, uniforms, both], [PAINT_VS, PAINT_FS, painted, paintLies]]
      .map(([vs, fs, own, options]) => make(vs, fs, {...own, ...more}, {...options, defines}));
  };
  const inside = materials(null);
  let outside = null, open = false;
  const meshes = [
    add(geometryOf([["position", Float32Array.from(position), 3]], Uint16Array.from(index)), inside[0], 1.3, "field"),
    add(geometryOf([["position", surface.position, 3], ["apron", surface.apron, 1, true]], surface.index), inside[1], 1.1, "pavement"),
    add(geometryOf([["position", paint.position, 2], ["line", paint.line, 4]], paint.index), inside[2], 1.2, "paint")];
  // Not drawn before show(). No sphere is asked for.
  for (const mesh of meshes) {mesh.frustumCulled = false; mesh.visible = false; mesh.geometry.boundingSphere = new THREE.Sphere();}
  return {
    meshes, lamps,
    show() {open = true;},
    /** The shared uniforms of the outside views (see setOutside() in environment.mjs), or null in the flight deck. */
    setOutside(shared) {
      if (shared && outside?.shared !== shared) {
        outside?.list.forEach(m => m.dispose());
        outside = {shared, list: materials(shared)};
      }
      meshes.forEach((mesh, i) => {mesh.material = shared ? outside.list[i] : inside[i];});
    },
    dispose() {outside?.list.forEach(m => m.dispose());},
    /** Before every picture. eye: height above the ground in metres. width, height: of the picture in pixels. dark: 0 to 1. land: the real ground is there. */
    update(eye, width, height, dark, land) {
      meshes.forEach((mesh, i) => {mesh.visible = open && (i > 0 || !land);});
      uniforms.uBeams.value.copy(ship.beams).multiplyScalar(dark);
      picture.value.set(width / 2, height / 2);
      // As low as the panorama begins, whatever the height: 0.38 degrees below the horizon, as from the stand.
      reach.value = Math.min(45000, Math.max(500, eye * 150));
    }
  };
}
