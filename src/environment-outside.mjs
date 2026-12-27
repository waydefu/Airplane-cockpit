// SPDX-License-Identifier: GPL-2.0-only
// What the scenery does for the outside views: the apron around the aircraft in detail with live shadows, and the
// light of the scene as plain numbers for everything that src/outside-material.mjs draws.
import * as THREE from "three";
import {MARKS_REACH,PICTURE_NORTH} from "./painted-lines-logic.mjs";
import * as L from "./environment-logic.mjs";
import {bounceFrom,darkFor} from "./ship-light-logic.mjs";
import {VEHICLES} from "./traffic-logic.mjs";
import {JOINTS} from "./ground-grain-logic.mjs";

const f=x=>x.toFixed(4),{x:PX,z:PZ,width:PW,depth:PD}=L.APRON_PATCH;
// The baked ground light contains the shadow of our own aircraft, standing still at three sun positions. Around the
// aircraft it is replaced by open light and the live shadow map.
const CENTRE=[15,0],OPEN_FROM=52,OPEN_TO=66,EDGE=4;
// Concrete slabs as scripts/build-terrain.mjs paints them, in metres along and beside the runway. Beyond the sharp
// picture their joints and grain are drawn by the shader, because the ground picture is made for the cockpit's eye point.
const CONCRETE=[215,438].map(v=>v-L.STAND.right),TURN=(L.STAND.trueHeadingDeg-L.STAND.runwayBearing)*L.RAD;
/** What dims the floodlit ground picture's colour to its brightness: its dark tones are compressed into coloured blocks. */
const NIGHT_TINT=[1.07,.97,.80];

/**
 * How much of a mirrored ray hits our own aircraft: 0 to 1, soft with distance. Simple shapes that match the outline of
 * the model closely enough for wet concrete: fuselage and engines as thick lines, wing and fin as flat outlines.
 */
export const AIRCRAFT_MIRROR=/*glsl*/`
float metUp=0.,metAll=0.; // how far the side that the last ray met faces up, -1 to 1, mixed where parts overlap
float blurred=0.; // how much the outline widens on each metre of the ray, beyond a calm surface
float meetsLine(vec3 p,vec3 r,vec3 a,vec3 b,float radius){
  vec3 u=b-a,w=p-a;float k=dot(r,u),c=dot(u,u),d=dot(r,w),e=dot(u,w),s=clamp((e-k*d)/max(c-k*k,.001),0.,1.),t=max(k*s-d,0.);
  vec3 off=w+t*r-s*u;float far=length(off),h=1.-smoothstep(radius*.9-(.03+blurred)*t,radius*1.05+(.05+blurred)*t,far);
  metAll+=h*h;metUp+=h*h*clamp(off.y/radius-r.y*sqrt(max(1.-far*far/(radius*radius),0.)),-1.,1.);
  return h;
}
float ofTail=0.; // how much of what the last ray met is the fin
float meetsAircraft(vec3 p,vec3 r){
  metUp=0.;metAll=1e-5;float h=max(meetsLine(p,r,vec3(1.8,-.1,0.),vec3(27.,.2,0.),2.),meetsLine(p,r,vec3(27.,.4,0.),vec3(34.,1.2,0.),1.1));
  h=max(h,max(meetsLine(p,r,vec3(9.37,-2.24,5.76),vec3(13.36,-2.2,5.76),1.15),meetsLine(p,r,vec3(9.37,-2.24,-5.76),vec3(13.36,-2.2,-5.76),1.15)));
  float y=max(r.y,.01);vec3 w=p+r*((-.7-p.y)/y);w=p+r*((-1.25+.08*abs(w.z)-p.y)/y); // the wing rises outwards
  float z=abs(w.z),front=11.6+.53*(z-2.),back=max(18.2,16.9+.17*z);
  float soft=.3+blurred*length(w-p),under=smoothstep(-soft,soft,min(min(w.x-front,back-w.x),17.4-z));h=max(h,under);metAll+=under*under*3.;metUp-=under*under*3.;
  float t=-p.z/(abs(r.z)<.002?.002:r.z);vec3 q=p+r*t;soft=.3+blurred*max(t,0.);
  ofTail=t<0.?0.:smoothstep(-soft,soft,min(min(q.x-28.6-.88*(q.y-2.),35.2-q.x),min(q.y-1.5,7.9-q.y)));metUp/=metAll;h=max(h,ofTail);ofTail=ofTail*ofTail/(ofTail*ofTail+metAll);return h;
}`;

/** How much longer this light is exposed because of the clouds, see longerUnderCloud(): lamps are measured against the day, not against the picture of it. */
const heightOf=uSunDir=>Math.asin(Math.min(1,uSunDir.value.y))*180/Math.PI,longerThen=(uOver,uSunDir)=>L.longerUnderCloud(uOver.value,heightOf(uSunDir));
/** The uniforms of SHIP_LIGHT in ship-light-logic.mjs, one set for all that is drawn. dark: 0 to 1, for every lamp that is off by
 * day. relight(): after the light of the scenery, shared, has changed; follow(): before every picture. */
export function createShipLight(ship){
  const uniforms={uBeamFrame:{value:ship.toShip},uBeams:{value:new THREE.Vector4()},uBounce:{value:new THREE.Vector4()},uBeacon:{value:0}},dark={value:0},bounce=[0,0,0,0];
  return {
    uniforms,dark,
    relight({uAmb,uSun,uOver,uSunDir}){dark.value=darkFor((uAmb.value.y+uSun.value.y)/longerThen(uOver,uSunDir));},
    follow(){const on=uniforms.uBeams.value.copy(ship.beams).multiplyScalar(dark.value);uniforms.uBounce.value.fromArray(bounceFrom(ship.toScene.elements,on,bounce));}
  };
}

/** GLSL: the column of the picture of the surroundings that lies in the direction d, as panoU() in environment-logic. */
export const MIRROR_COLUMN=/*glsl*/`
float mirrorColumn(vec2 d){
  float r=mod(degrees(atan(-d.y,-d.x))-(${f(L.PANO.left)}),360.),w=${f(L.PANO.right-L.PANO.left)};
  return r<=w?r/w*${f(L.PANO.frontShare)}:${f(L.PANO.frontShare)}+(r-w)/(360.-w)*${f(1-L.PANO.frontShare)};
}`;
// The masts south of stand 88 and the front of the terminal, in the runway frame; MASTS and TERMINAL in scripts/build-terrain.mjs. Strength and reach: 示意.
const NEAR_MASTS=[[1374.5,382],[1440,378],[1490.6,370],[1567.5,344],[1652,316]].map(([u,v])=>L.runwayPose([u,v,0],[]).slice(0,2)),FRONT=[1268,246,510];
/**
 * GLSL: the floodlight on level ground at p of the scene, falling smoothly to nothing with the distance from the masts. The pavement is lit
 * by it, and the picture of the ground goes over to it before its edge (toPavement: how far), so that there is no line between them.
 */
export const FLOOD_LIGHT=/*glsl*/`
vec3 floodLight(vec2 p){
  float near=0.;${NEAR_MASTS.map(([x,z])=>`near+=1.-smoothstep(0.,300.,distance(p,vec2(${f(x)},${f(z)})));`).join("")}
  vec2 r=vec2(${f(L.STAND.runwayLength/2+L.STAND.along)},${f(L.STAND.right)})-vec2(${f(Math.cos(TURN))}*p.x-(${f(Math.sin(TURN))})*p.y,${f(Math.sin(TURN))}*p.x+${f(Math.cos(TURN))}*p.y);
  float front=length(max(vec2(abs(r.x-${f(FRONT[0])})-${f(FRONT[1])},${f(FRONT[2])}-r.y),0.));
  return vec3(.25,.225,.19)*min(.35*near+exp(-front/110.)*(1.-smoothstep(200.,400.,front)),1.5);
}
float toPavement(vec2 p,float reach){
  float north=dot(p,vec2(${f(Math.sin(TURN))},${f(Math.cos(TURN))}))*${f(-MARKS_REACH/PICTURE_NORTH)};
  return smoothstep(.7*reach,.97*reach,max(length(p),north))*(1.-smoothstep(400.,500.,reach));
}`;
/**
 * GLSL: the headlights of the vehicles on the service roads at p with the normal n, on the ground and on whatever stands in their way. Reach and strength:
 * 示意, and the lamps shine from higher up than they are, else the ground gets nothing beside a wall.
 */
export const CAR_LIGHT=/*glsl*/`
uniform float uCars;uniform vec4 uMovers[${VEHICLES.length}]; // uCars: whether they have lamps; x, z, cosine and sine of the turn of each vehicle
vec3 carLight(vec3 p,vec3 n){
  float sum=0.;if(uLamp*uCars<.05)return vec3(0.);
  const float front[${VEHICLES.length}]=float[](${VEHICLES.map(v=>f(v.front)).join(",")});
  for(int i=0;i<${VEHICLES.length};i++){
    vec2 ahead=vec2(-uMovers[i].z,uMovers[i].w);vec3 l=vec3(uMovers[i].x+ahead.x*front[i],${f(L.STAND.groundY+1.6)},uMovers[i].y+ahead.y*front[i])-p;
    float d2=dot(l,l);if(d2>2500.)continue;
    l*=inversesqrt(d2);sum+=smoothstep(.80,.97,-dot(l.xz,ahead))*max(dot(n,l),0.)*(1.-d2/2500.)*110./(d2+25.);
  }
  return vec3(1.,.93,.80)*(min(sum,1.6)*uLamp);
}`;
/** GLSL: the live shadow map of the outside views on level ground, for the sun and for the floodlights, and whether a mirrored ray meets the aircraft, wherever it is. */
export const LIVE_SHADOW=/*glsl*/`
uniform float shadowTexel,shadowFromLamp,lampFine;uniform mat4 shadowMatrix,uToShip;uniform highp sampler2DShadow shadowMap;
float sunReaches(vec3 p){
  vec3 q=(shadowMatrix*vec4(p+vec3(0.,shadowTexel,0.),1.)).xyz;
  if(shadowTexel<=0.||shadowFromLamp>.5||any(lessThan(q,vec3(0.)))||any(greaterThan(q,vec3(1.))))return 1.;
  vec2 s=1.2/vec2(textureSize(shadowMap,0));float r=0.;
  for(int i=0;i<9;i++)r+=texture(shadowMap,q+vec3(float(i%3-1),float(i/3-1),0.)*vec3(s,1.));
  return r/9.;
}
/** Share of the floodlights at p. Reads the map five times, once on small phones, and by day never. */
float lampReaches(vec3 p){
  float much=${f(L.FLOOD_SHADOW.nearest)}*smoothstep(${f(L.FLOOD_SHADOW.from)},${f(L.FLOOD_SHADOW.full)},uLamp);
  if(much<=0.||shadowTexel<=0.||shadowFromLamp<.5)return 1.;
  vec3 q=(shadowMatrix*vec4(p+vec3(0.,shadowTexel,0.),1.)).xyz;
  if(any(lessThan(q,vec3(0.)))||any(greaterThan(q,vec3(1.))))return 1.;
  vec2 s=1.5/vec2(textureSize(shadowMap,0));float r;
  if(lampFine<.5)r=texture(shadowMap,q);
  else{r=(2.*texture(shadowMap,q)+texture(shadowMap,q+vec3(s.x*.55,s.y,0.))+texture(shadowMap,q+vec3(-s.x*.55,-s.y,0.))
    +texture(shadowMap,q+vec3(-s.x,s.y*.55,0.))+texture(shadowMap,q+vec3(s.x,-s.y*.55,0.)))/6.;}
  return 1.-much*(1.-r);
}
${AIRCRAFT_MIRROR}
float mirrorsAircraft(vec3 p,vec3 r){return meetsAircraft((uToShip*vec4(p,1.)).xyz,mat3(uToShip)*r);}`;
/** GLSL for the ground shader when OUTSIDE is defined: parameters, surface and light, wet reflection. */
export const OUTSIDE_PARS=/*glsl*/`
#ifdef OUTSIDE
uniform sampler2D uApron,uGrain;uniform float uApronOn,uFine;${LIVE_SHADOW}${JOINTS}
/** Brightness of the concrete next to its average: grain in three sizes, and the joints where paving() does not draw them. */
vec2 apronFrame(vec2 xz){return -vec2(${f(Math.cos(TURN))}*xz.x-(${f(Math.sin(TURN))})*xz.y,${f(Math.sin(TURN))}*xz.x+${f(Math.cos(TURN))}*xz.y);}
vec3 blots=vec3(.5); // what concrete() has read last; the third, over 160 m, is read only for the grain
float concrete(vec2 xz){
  vec2 p=apronFrame(xz);
  float on=smoothstep(${f(CONCRETE[0])},${f(CONCRETE[0]+1)},p.y)*(1.-smoothstep(${f(CONCRETE[1]-2)},${f(CONCRETE[1]-1)},p.y));
  blots=vec3(texture2D(uGrain,p*.21+.37).r,texture2D(uGrain,p*.043+.11).r,.5);
  float grain=.225;if(uFine<.5||uFine>1.5)grain=texture2D(uGrain,p*.9).r*.45; // at the medium quality the stones stand for it
  grain=1.+.45*(grain+blots.x*.75+blots.y*.8-1.); // stains and wear are in the picture, this is only for what it is too coarse
  if(uFine<.5)grain*=1.-.6*joints(p,fwidth(p));
  return mix(1.,grain,on);
}
#endif`;
export const OUTSIDE_SURFACE=/*glsl*/`
  float open=1.-smoothstep(${f(OPEN_FROM)},${f(OPEN_TO)},length(vPos.xz-vec2(${f(CENTRE[0])},${f(CENTRE[1])})));
  #ifdef OUTSIDE
  vec2 place=(vPos.xz-vec2(${f(PX)},${f(PZ)}))/vec2(${f(PW)},${f(PD)}),rim=min(place,1.-place)*vec2(${f(PW)},${f(PD)});
  float inside=smoothstep(0.,${f(EDGE)},min(rim.x,rim.y))*uApronOn;vec4 near=texture2D(uApron,place);
  a.rgb*=concrete(vPos.xz);
  #ifndef MARKS
  a.rgb=mix(a.rgb,near.rgb,inside); // the lines are in neither picture
  #endif
  n=mix(n,dot(n,vec3(.2126,.7152,.0722))*vec3(${NIGHT_TINT.map(f)}),open);
  l=mix(l,vec4(uOpenSun,1.),open);l.a*=mix(1.,near.a,inside);l.rgb*=sunReaches(vPos);n*=lampReaches(vPos);
  if(uFine>.5)blots.z=texture2D(uGrain,apronFrame(vPos.xz)*.0061+.77).r;
  if(uFine>.5&&l.a>0.&&a.a>.08){ // what is no pavement holds no water
    float sunny=clamp(dot(l.rgb,uKey)*uLevelSun/max(uSunDir.y,.02),0.,1.);
    Paving o=paving(vPos.xz,apronFrame(vPos.xz),0.,blots);lean=o.lean;pave(a.rgb,sheen_,o,normalize(cameraPosition-vPos),sunny,n*(1.6*uLamp),0.);
  }
  #else
  l=mix(l,vec4(uOpenSun,1.),open*uAway); // the aircraft has gone and taken its shadow along
  #endif`;

export function aimFloodlights({lampDirection,lampDirection2}){[lampDirection,lampDirection2].forEach((d,i)=>d?.value.set(...LAMP_DIRECTIONS[i]).normalize());}

/** Uniforms the ground shader needs in addition; those of the outside views are shared, not copied. */
export function outsideGroundUniforms(shared){
  const {shadowMap,shadowMatrix,shadowTexel,shadowFromLamp,lampFine,shine,shineMap}=shared;return {shadowMap,shadowMatrix,shadowTexel,shadowFromLamp,lampFine,shine,shineMap};
}
/** Brightness noise that repeats without a seam, 0 to 255, 128 on average. */
export function grain(size,random){
  const field=new Float32Array(size*size);
  for(const [cells,share] of [[16,.30],[64,.30],[size,.40]]){
    const v=Float32Array.from({length:cells*cells},random),at=(x,y)=>v[(y%cells)*cells+x%cells];
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const p=x/size*cells,q=y/size*cells,i=Math.floor(p),j=Math.floor(q),a=p-i,b=q-j;
      field[y*size+x]+=share*((at(i,j)*(1-a)+at(i+1,j)*a)*(1-b)+(at(i,j+1)*(1-a)+at(i+1,j+1)*a)*b-.5);
    }
  }
  return Uint8Array.from(field,x=>L.clamp(128+x*190,0,255));
}
/**
 * The apron around the aircraft in detail, for the ground shader. Without its picture it is only as sharp as the cockpit
 * needs it. blank: texture until show(picture). pattern: see environment.mjs.
 */
export function createApron({blank,pattern,random}){
  const size=256,uniforms={uApron:{value:blank},uApronOn:{value:0},uGrain:{value:pattern(grain(size,random),size,size,THREE.RedFormat)}};
  let shared=null;
  const tell=()=>{for(const name of ["uApron","uApronOn"])if(shared?.[name])shared[name].value=uniforms[name].value;};
  return {uniforms,show(picture){uniforms.uApron.value=picture;uniforms.uApronOn.value=1;tell();},
    /** The uniforms of the outside views: the aircraft mirrors this apron. */
    join(next){shared=next;tell();}};
}

// Towards the two nearest floodlight masts (MASTS in scripts/build-terrain.mjs, 105 m and 110 m away, 26 m high).
const LAMP_DIRECTIONS=[[-.96,.22,-.17],[-.88,.21,.42]];
/** The first of them, of length 1. */
export const LAMP_WAY=Object.freeze(LAMP_DIRECTIONS[0].map(x=>x/Math.hypot(...LAMP_DIRECTIONS[0])));
// How bright a surface is that faces the floodlights: 示意, chosen so that the apron gets what ground-night.ktx2 holds
// for it near our stand, .16/.145/.12 times 1.6 in the shader.
const FLOOD=[1.1,.99,.81],FLOOD_ON_APRON=.233,APRON_COLOUR=[.217,.203,.176];
/** Fills one reused object: arrays of three numbers and plain numbers. `sky` is the table that skyAt() reads. */
export function createOutsideLight(){
  const light={sunDirection:[0,1,0],sunColor:[0,0,0],skyColor:[0,0,0],groundColor:[0,0,0],groundLamp:[0,0,0],groundAlbedo:[0,0,0],lampColor:FLOOD.slice(),night:0,wet:0,longer:1,soft:0,haze:[0,0,0],fogColor:[0,0,0],rain:0,overcast:0};
  const row=Math.round(Math.sqrt(.035/(Math.PI/2))*(L.SKY_H-1));
  return (shared,sky,levelSun,weather)=>{
    const {uSun,uAmb,uSunDir,uBeta,uLamp,uWet}=shared;
    uSunDir.value.toArray(light.sunDirection);uSun.value.toArray(light.sunColor);uAmb.value.toArray(light.skyColor);uBeta.value.toArray(light.haze);
    const level=Math.max(0,light.sunDirection[1])*levelSun;
    light.night=uLamp.value;light.wet=uWet.value;light.rain=weather.rain;light.overcast=weather.overcast;light.longer=longerThen(shared.uOver,uSunDir);light.soft=L.cloudShade(weather.overcast,heightOf(uSunDir));
    for(let c=0;c<3;c++){
      let horizon=0;for(let i=0;i<L.SKY_W;i++)horizon+=sky[(row*L.SKY_W+i)*4+c]/L.SKY_W;
      light.fogColor[c]=horizon;
      const apron=light.groundAlbedo[c]=APRON_COLOUR[c]*(1-.5*light.wet);
      light.groundColor[c]=apron*(light.sunColor[c]*level+light.skyColor[c]);light.groundLamp[c]=apron*FLOOD[c]*FLOOD_ON_APRON*light.night;
    }
    return light;
  };
}
