// SPDX-License-Identifier: GPL-2.0-only
// What the scenery does for the outside views: the apron around the aircraft in detail with live shadows, and the
// light of the scene as plain numbers for everything that src/outside-material.mjs draws.
import * as THREE from "three";
import * as L from "./environment-logic.mjs";
import {download,readList,PRIORITY} from "./download.mjs";

const f=x=>x.toFixed(4),{x:PX,z:PZ,width:PW,depth:PD}=L.APRON_PATCH;
// The baked ground light contains the shadow of our own aircraft, standing still at three sun positions. Around the
// aircraft it is replaced by open light and the live shadow map.
const CENTRE=[15,0],OPEN_FROM=52,OPEN_TO=66,EDGE=4;
// Concrete slabs as scripts/build-terrain.mjs paints them, in metres along and beside the runway. Beyond the sharp
// picture their joints and grain are drawn by the shader, because the ground picture is made for the cockpit's eye point.
const SLAB=6.1,CONCRETE=[-85,138],TURN=(L.STAND.trueHeadingDeg-L.STAND.runwayBearing)*L.RAD;
/** What dims the floodlit ground picture's colour to its brightness: its dark tones are compressed into coloured blocks. */
const NIGHT_TINT=[1.07,.97,.80];

/**
 * How much of a mirrored ray hits our own aircraft: 0 to 1, soft with distance. Simple shapes that match the outline of
 * the model closely enough for wet concrete: fuselage and engines as thick lines, wing and fin as flat outlines.
 */
export const AIRCRAFT_MIRROR=/*glsl*/`
float meetsLine(vec3 p,vec3 r,vec3 a,vec3 b,float radius){
  vec3 u=b-a,w=p-a;float k=dot(r,u),c=dot(u,u),d=dot(r,w),e=dot(u,w),s=clamp((e-k*d)/max(c-k*k,.001),0.,1.),t=max(k*s-d,0.);
  return 1.-smoothstep(radius*.9-.03*t,radius*1.05+.05*t,length(w+t*r-s*u));
}
float meetsAircraft(vec3 p,vec3 r){
  float h=max(meetsLine(p,r,vec3(1.8,-.1,0.),vec3(27.,.2,0.),2.),meetsLine(p,r,vec3(27.,.4,0.),vec3(34.,1.2,0.),1.1));
  h=max(h,max(meetsLine(p,r,vec3(9.6,-2.24,5.65),vec3(13.6,-2.2,5.65),1.15),meetsLine(p,r,vec3(9.6,-2.24,-5.65),vec3(13.6,-2.2,-5.65),1.15)));
  float y=max(r.y,.01);vec3 w=p+r*((-.7-p.y)/y);w=p+r*((-1.25+.08*abs(w.z)-p.y)/y); // the wing rises outwards
  float z=abs(w.z),front=11.6+.53*(z-2.),back=max(18.2,16.9+.17*z);
  h=max(h,smoothstep(-.3,.3,min(min(w.x-front,back-w.x),17.4-z)));
  float t=-p.z/(abs(r.z)<.002?.002:r.z);vec3 q=p+r*t;
  return max(h,t<0.?0.:smoothstep(-.3,.3,min(min(q.x-28.6-.88*(q.y-2.),35.2-q.x),min(q.y-1.5,7.9-q.y))));
}`;

/** GLSL for the ground shader when OUTSIDE is defined: parameters, surface and light, wet reflection. */
export const OUTSIDE_PARS=/*glsl*/`
#ifdef OUTSIDE
uniform sampler2D uApron,uGrain;uniform float uApronOn,shadowTexel,shadowFromLamp;uniform vec3 uOpenSun;uniform mat4 shadowMatrix;uniform highp sampler2DShadow shadowMap;
float sunReaches(vec3 p){
  vec3 q=(shadowMatrix*vec4(p+vec3(0.,shadowTexel,0.),1.)).xyz;
  if(shadowTexel<=0.||shadowFromLamp>.5||any(lessThan(q,vec3(0.)))||any(greaterThan(q,vec3(1.))))return 1.;
  vec2 s=1.2/vec2(textureSize(shadowMap,0));float r=0.;
  for(int i=0;i<9;i++)r+=texture(shadowMap,q+vec3(float(i%3-1),float(i/3-1),0.)*vec3(s,1.));
  return r/9.;
}
float mirrorColumn(vec2 d){ // the column of the surroundings that lies in this direction, as panoU() in environment-logic
  float r=mod(degrees(atan(-d.y,-d.x))-(${f(L.PANO.left)}),360.),w=${f(L.PANO.right-L.PANO.left)};
  return r<=w?r/w*${f(L.PANO.frontShare)}:${f(L.PANO.frontShare)}+(r-w)/(360.-w)*${f(1-L.PANO.frontShare)};
}
/** Brightness of the concrete next to its average: grain in three sizes and the joints between the slabs. */
float concrete(vec2 xz){
  vec2 p=-vec2(${f(Math.cos(TURN))}*xz.x-(${f(Math.sin(TURN))})*xz.y,${f(Math.sin(TURN))}*xz.x+${f(Math.cos(TURN))}*xz.y);
  float on=smoothstep(${f(CONCRETE[0])},${f(CONCRETE[0]+1)},p.y)*(1.-smoothstep(${f(CONCRETE[1]-2)},${f(CONCRETE[1]-1)},p.y));
  float grain=texture2D(uGrain,p*.9).r*.45+texture2D(uGrain,p*.21+.37).r*.75+texture2D(uGrain,p*.043+.11).r*.8; // average 1
  vec2 cell=fract(p/${f(SLAB)})*${f(SLAB)},width=fwidth(p);cell=min(cell,${f(SLAB)}-cell);
  // A joint thinner than a pixel becomes a paler line of one pixel, and fades once whole slabs shrink to pixels.
  vec2 joint=(1.-smoothstep(vec2(.02),vec2(.05)+width,cell))*.07/(.07+width);
  return mix(1.,grain*(1.-.65*max(joint.x,joint.y)),on);
}
${AIRCRAFT_MIRROR}
#endif`;
export const OUTSIDE_SURFACE=/*glsl*/`
  #ifdef OUTSIDE
  vec2 fromCentre=vPos.xz-vec2(${f(CENTRE[0])},${f(CENTRE[1])});float open=1.-smoothstep(${f(OPEN_FROM)},${f(OPEN_TO)},length(fromCentre));
  vec2 place=(vPos.xz-vec2(${f(PX)},${f(PZ)}))/vec2(${f(PW)},${f(PD)}),rim=min(place,1.-place)*vec2(${f(PW)},${f(PD)});
  float inside=smoothstep(0.,${f(EDGE)},min(rim.x,rim.y))*uApronOn;vec4 near=texture2D(uApron,place);
  a.rgb=mix(a.rgb*concrete(vPos.xz),near.rgb,inside);
  n=mix(n,dot(n,vec3(.2126,.7152,.0722))*vec3(${NIGHT_TINT.map(f)}),open);
  l=mix(l,vec4(uOpenSun,1.),open);l.a*=mix(1.,near.a,inside);l.rgb*=sunReaches(vPos);
  #endif`;

export function aimFloodlights({lampDirection,lampDirection2}){[lampDirection,lampDirection2].forEach((d,i)=>d?.value.set(...LAMP_DIRECTIONS[i]).normalize());}

/** Uniforms the ground shader needs in addition; those of the outside views are shared, not copied. */
export function outsideGroundUniforms(shared){
  const pick=({shadowMap,shadowMatrix,shadowTexel,shadowFromLamp})=>({shadowMap,shadowMatrix,shadowTexel,shadowFromLamp});
  return {...pick(shared),uOpenSun:{value:new THREE.Vector3(...L.KEY_HOURS.map(h=>L.sunPosition(h).direction[1]))}};
}
/** Brightness noise that repeats without a seam, 0 to 255, 128 on average. */
function grain(size,random){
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
 * The apron around the aircraft in detail, for the ground shader. Its picture is fetched when an outside view is first
 * opened; without it the apron is only as sharp as the cockpit needs it, so a failure is told and can be repaired.
 * folder: URL of the scenery. parse(bytes, name) makes a texture. blank: texture until then. pattern: see environment.mjs.
 */
export function createApron({folder,parse,blank,pattern,random,progress,onChange}){
  const size=256,uniforms={uApron:{value:blank},uApronOn:{value:0},uGrain:{value:pattern(grain(size,random),size,size,THREE.RedFormat)}};
  const stopped=new AbortController(),file="apron.ktx2";let asked=false;
  async function load(){
    if(asked)return;
    asked=true;let received=0;progress?.start("apron");
    try{
      const {files,sha256}=await readList(new URL("manifest.json",folder),stopped.signal);
      progress?.start("apron",{total:files[file],received:()=>received});
      const bytes=await download(new URL(file,folder),{bytes:files[file],sha256:sha256[file],what:"停機坪近景",priority:PRIORITY.rest,signal:stopped.signal,onProgress:n=>{received=n;}});
      uniforms.uApron.value=await parse(bytes,"apron");uniforms.uApronOn.value=1;progress?.done("apron");onChange();
    }catch(error){
      asked=false;if(stopped.signal.aborted)return;
      console.warn("停機坪近景載入失敗",error);progress?.fail("apron",error,()=>void load());
    }
  }
  return {uniforms,load,dispose(){stopped.abort();}};
}

// Towards the two nearest floodlight masts (MASTS in scripts/build-terrain.mjs, 138 m and 161 m away, 26 m high).
const LAMP_DIRECTIONS=[[-.91,.18,-.37],[-.44,.16,-.88]];
// How bright a surface is that faces the floodlights: 示意, chosen so that the apron gets what ground-night.ktx2 holds
// for it near our stand, .16/.145/.12 times 1.6 in the shader.
const FLOOD=[1.1,.99,.81],FLOOD_ON_APRON=.233,APRON_COLOUR=[.27,.265,.25];
/** Fills one reused object: arrays of three numbers and plain numbers. `sky` is the table of computeSky(). */
export function createOutsideLight(){
  const light={sunDirection:[0,1,0],sunColor:[0,0,0],skyColor:[0,0,0],groundColor:[0,0,0],lampColor:FLOOD.slice(),night:0,wet:0,haze:[0,0,0],fogColor:[0,0,0],rain:0,overcast:0};
  const row=Math.round(Math.sqrt(.035/(Math.PI/2))*(L.SKY_H-1));
  return (shared,sky,levelSun,weather)=>{
    const {uSun,uAmb,uSunDir,uBeta,uOverCol,uGlow,uSkyGain,uOver,uLamp,uWet}=shared;
    uSunDir.value.toArray(light.sunDirection);uSun.value.toArray(light.sunColor);uAmb.value.toArray(light.skyColor);uBeta.value.toArray(light.haze);
    const over=uOverCol.value.toArray(),glow=uGlow.value.toArray(),level=Math.max(0,light.sunDirection[1])*levelSun;
    light.night=uLamp.value;light.wet=uWet.value;light.rain=weather.rain;light.overcast=weather.overcast;
    for(let c=0;c<3;c++){
      let horizon=0;for(let i=0;i<L.SKY_W;i++)horizon+=sky[(row*L.SKY_W+i)*4+c]/L.SKY_W;
      light.fogColor[c]=horizon*uSkyGain.value*(1-uOver.value)+over[c]*.81*uOver.value+glow[c]*.88;
      light.groundColor[c]=APRON_COLOUR[c]*(1-.5*light.wet)*(light.sunColor[c]*level+light.skyColor[c]+FLOOD[c]*FLOOD_ON_APRON*light.night);
    }
    return light;
  };
}
