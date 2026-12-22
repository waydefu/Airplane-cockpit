// SPDX-License-Identifier: GPL-2.0-only
// The view outside a parked A320 at Taipei Songshan. Heavy work is baked offline by scripts/build-terrain.mjs;
// this module only relights it. See public/assets/rcss/NOTICE.txt for sources: apart from elevation data and
// the parked aircraft, buildings and airport details are illustrative, not a survey.
import * as THREE from "three";
import {openFile,readList,DownloadError,PRIORITY} from "./download.mjs";
import {smallPicture,soon} from "./small-pictures.mjs";
import * as L from "./environment-logic.mjs";

const {RAD,PANO,STAND,clamp,smooth}=L;
const EYE=STAND.eyeHeight,GROUND=STAND.groundY,FRONT=128,REAR=32,RINGS=96;
const f=(x,d=5)=>x.toFixed(d);

const COMMON=/*glsl*/`
precision highp float;
uniform vec3 uKey,uSun,uAmb,uSunDir,uBeta,uOverCol,uGlow;uniform vec2 uSunAz;uniform float uSkyGain,uOver,uLamp,uWet;uniform sampler2D uSky;
vec3 skyAt(vec3 d){
  float h=max(length(d.xz),1e-4),c=clamp(dot(d.xz,uSunAz)/h,-1.,1.),e=max(d.y,0.);
  vec2 uv=vec2(sqrt(acos(c)*${f(1/Math.PI)}),sqrt(asin(min(e,1.))*${f(2/Math.PI)}));
  vec3 s=textureLod(uSky,uv*${f((L.SKY_W-1)/L.SKY_W)}+${f(.5/L.SKY_W)},0.).rgb*uSkyGain;
  s=mix(s,uOverCol*(.80+.34*e),uOver);
  return s+uGlow*(.10+exp(-e*7.));
}
vec3 fogged(vec3 c,vec3 fogCol,float dist){vec3 t=exp(-uBeta*dist);return c*t+fogCol*(1.-t);}`;
const FINISH=/*glsl*/`
#include <tonemapping_fragment>
#include <colorspace_fragment>`;

const GROUND_VS=/*glsl*/`${COMMON}
varying vec2 vUv;varying vec3 vPos,vFog;
void main(){vUv=uv;vPos=position;vec3 d=position-cameraPosition;vFog=skyAt(normalize(vec3(d.x,length(d.xz)*.035,d.z)));gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`;
const GROUND_FS=/*glsl*/`${COMMON}
varying vec2 vUv;varying vec3 vPos,vFog;uniform sampler2D uColor,uLight,uNight,uMirror;uniform float uLevelSun;
void main(){
  vec4 a=texture2D(uColor,vUv),l=texture2D(uLight,vUv);vec3 n=texture2D(uNight,vUv).rgb;
  vec3 d=vPos-cameraPosition;float dist=length(d);
  vec3 alb=a.rgb*(1.-.50*uWet);
  vec3 c=alb*(uSun*(dot(l.rgb,uKey)*uLevelSun)+uAmb*l.a+n*(1.6*uLamp));
  #ifdef WET
  float up=max(-d.y/dist,.004),fr=.02+.98*pow(1.-up,5.);
  float pud=smoothstep(.30,.62,a.a);
  // A blurred, slightly broken reflection of the baked surroundings: wet concrete, not a mirror.
  vec2 q=vPos.xz*.9;float rip=sin(q.x*1.7+sin(q.y*2.3))*sin(q.y*1.9+sin(q.x*1.3));
  vec2 m=vec2(vUv.x+rip*.0011*(1.2-pud),up*${f(1/(16*RAD))}+rip*.012);
  vec4 r=textureLod(uMirror,m,mix(3.2,1.6,pud));
  vec3 sky=skyAt(vec3(d.x,abs(d.y)*2.+.06*dist,d.z)/dist);
  vec3 refl=mix(sky,uAmb*.10,r.a*.85)+r.rgb*(3.4*uLamp);
  c+=refl*(fr*uWet*mix(.16,.62,pud)*step(.08,a.a));
  #endif
  gl_FragColor=vec4(fogged(c,vFog,dist),1.);${FINISH}
}`;

const PANO_VS=/*glsl*/`${COMMON}
varying vec2 vUv;varying vec3 vFog;
void main(){vUv=uv;vFog=skyAt(normalize(vec3(position.x,length(position.xz)*.035,position.z)));gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`;
const PANO_FS=/*glsl*/`${COMMON}
varying vec2 vUv;varying vec3 vFog;uniform sampler2D uColor,uLight,uNight;
void main(){
  vec4 a=texture2D(uColor,vUv);a.a*=smoothstep(.002,.014,vUv.y);if(a.a<.004)discard;
  vec4 l=texture2D(uLight,vUv),n=texture2D(uNight,vUv);
  vec3 c=a.rgb*(uSun*dot(l.rgb,uKey)+uAmb*l.a)*(1.-.28*uWet)+n.rgb*(1.9*uLamp);
  c=fogged(c,vFog,100.*exp2(n.a*9.45));
  gl_FragColor=vec4(c,1.);${FINISH}
  gl_FragColor=vec4(gl_FragColor.rgb*a.a,a.a);
}`;

const NEAR_VS=/*glsl*/`${COMMON}
attribute vec4 day,night;varying vec2 vUv;varying vec4 vDay,vNight;varying vec3 vN,vPos,vFog;uniform mat3 uKeys;uniform float uLevelSun;
void main(){
  vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vPos=w.xyz;
  #ifdef MOVER
  vN=normalize(mat3(modelMatrix)*normal);vDay=vec4(max(uKeys*vN,vec3(0.)),day.a);
  #else
  vN=normal;vDay=day;
  #endif
  vDay.rgb*=mix(1.,uLevelSun,max(vN.y,0.));
  vNight=vec4(night.rgb*night.rgb*1.6,night.a*4.);
  vec3 d=vPos-cameraPosition;vFog=skyAt(normalize(vec3(d.x,length(d.xz)*.035,d.z)));gl_Position=projectionMatrix*viewMatrix*w;
}`;
const NEAR_FS=/*glsl*/`${COMMON}
varying vec2 vUv;varying vec4 vDay,vNight;varying vec3 vN,vPos,vFog;uniform sampler2D uColor,uGlowMap;
void main(){
  vec4 a=texture2D(uColor,vUv);vec3 e=texture2D(uGlowMap,vUv).rgb,n=normalize(vN),v=vPos-cameraPosition;float dist=length(v);v/=dist;
  float sun=dot(vDay.rgb,uKey),nv=clamp(-dot(n,v),0.,1.),fr=1.-nv;fr*=fr;fr*=fr;
  float gloss=max(a.a,uWet*.55);vec3 r=reflect(v,n);
  vec3 c=a.rgb*(uSun*sun+uAmb*vDay.a+vNight.rgb*uLamp)+e*(vNight.a*2.1*uLamp);
  vec3 sky=r.y>0.?skyAt(r):uAmb*.16;
  c+=sky*((mix(.045,.15,smoothstep(.8,.95,a.a))+.80*fr)*gloss*gloss*(.35+.65*vDay.a));
  float s=max(dot(r,uSunDir),0.);s*=s;s*=s;s*=s;s*=s;s*=s;c+=uSun*(s*s*gloss*gloss*min(sun*3.,1.)*2.2);
  gl_FragColor=vec4(fogged(c,vFog,dist),1.);${FINISH}
}`;

const SKY_VS=/*glsl*/`
varying vec3 vDir;varying vec2 vUv;
void main(){vDir=position;vUv=uv;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=vec4(p.xy,p.w*.999995,p.w);}`;
const SKY_FS=/*glsl*/`${COMMON}
varying vec3 vDir;varying vec2 vUv;uniform sampler2D uClouds;uniform vec3 uCloudSun,uCloudAmb,uMoonDir,uMoonX,uMoonY;uniform float uMoon,uCloudFade;
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
float n2(vec2 p){vec2 i=floor(p),q=fract(p);q=q*q*(3.-2.*q);return mix(mix(h2(i),h2(i+vec2(1,0)),q.x),mix(h2(i+vec2(0,1)),h2(i+1.),q.x),q.y);}
void main(){
  vec3 d=normalize(vDir);vec3 c=skyAt(d);float cs=dot(d,uSunDir);
  c+=uSun*(smoothstep(.999962,.999978,cs)*(1.-uOver)*60.);
  if(uMoon>0.){
    float cm=dot(d,uMoonDir);if(cm>.985){
      vec2 p=vec2(dot(d,uMoonX),dot(d,uMoonY))/.0072;float r=dot(p,p);c+=vec3(.55,.66,.9)*(uMoon*.055*exp(-(1.-cm)*900.));
      if(r<1.1){vec3 m=vec3(p,sqrt(max(0.,1.-r)));float lit=smoothstep(-.08,.35,dot(m,vec3(-.72,.42,.55)));
        float mare=.66+.40*n2(p*1.9+3.)+.16*n2(p*7.);c+=vec3(1.,.96,.88)*(uMoon*lit*mare*.95*smoothstep(1.06,.94,r));}
    }
  }
  vec4 k=texture2D(uClouds,vUv);
  float a=k.a*uCloudFade,e=max(d.y,0.),haze=exp(-e*13.)*(.75-.35*uOver);
  vec3 lit=uCloudSun*(dot(k.rgb,uKey)*1.35)+uCloudAmb*(.62+.38*k.g);
  lit=mix(lit,uOverCol*(.62+.62*k.g),uOver*.9);
  c=mix(c,mix(lit,c,haze),a);
  gl_FragColor=vec4(c,1.);${FINISH}
  gl_FragColor.rgb+=(h2(gl_FragCoord.xy)-.5)/255.; // hides 8-bit banding in smooth skies
}`;

// info: size, kind (see build script), phase.
const POINT_VS=/*glsl*/`
attribute vec3 color,info;varying vec3 vColor;varying float vSoft;uniform float uPix,uOn,uTime,uHaze,uMirrored;
void main(){
  vec3 p=position;float g=${f(GROUND)};
  if(uMirrored>.5){float h=max(p.y-g,0.),k=${f(EYE)}/(${f(EYE)}+h);p.xz*=k;p.y=g+.06;}
  vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;float d=length(v.xyz),k=info.y,on=uOn,t=fract(uTime*.72+info.z);
  if(k>.5&&k<1.5)on=max(uOn,.75);
  else if(k>1.5&&k<2.5)on=max(uOn,.55)*smoothstep(.80,.88,t)*(1.-smoothstep(.93,1.,t))*2.2;
  else if(k>3.5&&k<4.5)on=uOn*step(.94,fract(uTime*2.-info.z*.5))*2.5;
  else if(k>5.5)on=uOn*smoothstep(.10,.0,abs(fract(uTime*.125+info.z)-.5))*2.6;
  float halo=k>4.5&&k<5.5?1.:0.;vSoft=halo;
  float px=info.x*uPix*(1.05+150./(d+60.))*(1.+uHaze*(1.2+halo));
  vColor=color*(on*exp(-d*uHaze*.0011)*clamp(1250./(d+260.),.22,1.7));gl_PointSize=clamp(px,1.6,64.)*(uMirrored>.5?1.5:1.);if(on<.01)gl_Position=vec4(2.,2.,2.,1.);
}`;
const POINT_FS=/*glsl*/`precision mediump float;varying vec3 vColor;varying float vSoft;uniform highp float uMirrored;
void main(){vec2 p=gl_PointCoord*2.-1.;if(uMirrored>.5)p.x*=3.2;float r=dot(p,p);if(r>1.)discard;float q=1.-r,g=q*q*q*mix(.55,.20,vSoft)+q*q*q*q*q*q*vSoft*.35+(1.-smoothstep(0.,mix(.16,.02,vSoft),r))*1.25;gl_FragColor=vec4(vColor*g*(uMirrored>.5?.30:1.),1.);}`;

const STAR_VS=/*glsl*/`attribute float size;varying float vA;uniform float uPix;void main(){vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=vec4(p.xy,p.w*.99999,p.w);gl_PointSize=(1.1+size*1.1)*uPix;vA=(.25+.75*size)*smoothstep(.06,.5,position.y);}`;
const STAR_FS=/*glsl*/`precision mediump float;varying float vA;uniform float uStars;void main(){vec2 p=gl_PointCoord*2.-1.;float g=max(0.,1.-dot(p,p));gl_FragColor=vec4(vec3(.85,.92,1.)*g*vA*uStars,1.);}`;

const RAIN_VS=/*glsl*/`${COMMON}
varying vec2 vUv;varying vec3 vCol;void main(){vUv=uv;vCol=skyAt(normalize(vec3(position.x,3.,position.z)))+uLamp*vec3(.05,.045,.036);gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`;
const RAIN_FS=/*glsl*/`${COMMON}
varying vec2 vUv;varying vec3 vCol;uniform sampler2D uStreaks;uniform float uTime,uRain;
void main(){
  float a=texture2D(uStreaks,vec2(vUv.x*9.+vUv.y*.10,vUv.y*1.5+uTime*2.6)).r*.34,b=texture2D(uStreaks,vec2(vUv.x*17.+.37+vUv.y*.16,vUv.y*3.+uTime*3.3)).r*.22;
  gl_FragColor=vec4(vCol*1.35,1.);${FINISH}
  gl_FragColor.a=(a+b)*uRain;
}`;
const SPLASH_VS=/*glsl*/`
attribute vec2 seed;varying float vT;uniform float uTime,uPix;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){float t=uTime*2.3+seed.x*9.,k=floor(t);vT=fract(t);vec2 r=vec2(h(seed+k),h(seed.yx+k*1.7));
  float d=11.+46.*r.x*r.x,a=(r.y-.62)*2.5;vec3 p=vec3(-cos(a)*d,${f(GROUND+.03)},-sin(a)*d);
  vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=uPix*(70.+190.*vT)/max(-v.z,1.);}`;
const SPLASH_FS=/*glsl*/`${COMMON}
varying float vT;void main(){vec2 p=gl_PointCoord*2.-1.;p.y*=3.4;float r=length(p),ring=(1.-smoothstep(0.,.22,abs(r-.75)))*(1.-vT);if(ring<.02)discard;gl_FragColor=vec4(uOverCol*uOver*1.3+uLamp*.10,1.);${FINISH} gl_FragColor.a=ring*.55;}`;
// Rain on the glass. Drawn with the outside view but pinned to its near plane, so cockpit parts always cover it.
const PANE_VS=/*glsl*/`${COMMON}
varying vec2 vUv;varying vec3 vDir;void main(){vUv=uv;vDir=position-cameraPosition;vec4 p=projectionMatrix*viewMatrix*vec4(position,1.);p.z=-p.w*.9995;gl_Position=p;}`;
const PANE_FS=/*glsl*/`${COMMON}
varying vec2 vUv;varying vec3 vDir;uniform sampler2D uDrops;uniform float uTime;
void main(){
  vec4 a=texture2D(uDrops,vUv*2.3);float life=fract(a.b*7.13+uTime*.055),ma=a.a*smoothstep(0.,.04,life)*(1.-smoothstep(.55,.98,life));
  vec2 q=vUv*vec2(3.1,1.05)+vec2(.31,0.);float sp=fract(sin(floor(q.x*6.)*91.7)*47.3);q.y+=uTime*(.012+.09*sp*sp)+sp;
  vec4 b=texture2D(uDrops,q);float mb=b.a*step(.45,sp)*.9;
  float m=max(ma,mb);if(m<.03)discard;vec2 n=(ma>mb?a.rg:b.rg)*2.-1.;
  // Drops invert the scene: bright sky low in the drop, dark ground at its top edge.
  vec3 d=normalize(vDir),s=skyAt(normalize(vec3(d.x+n.x*.3,.16+.5*max(-n.y,0.),d.z)));
  vec3 c=mix(s*1.25,uAmb*.07+uLamp*vec3(.035,.03,.022),smoothstep(-.35,.75,n.y))+s*(pow(max(dot(normalize(vec3(n,.8)),vec3(-.38,-.525,.76)),0.),22.)*.9);
  gl_FragColor=vec4(c,1.);${FINISH} gl_FragColor.a=m*.5;
}`;

/** textures: see textures.mjs. progress: see progress-logic.mjs. onGroup() is called whenever something new can be seen. */
export function createEnvironment({renderer,tier="phone",textures:pictures,progress,onGroup=()=>{}}={}){
  const scene=new THREE.Scene();scene.matrixAutoUpdate=false;
  const skyData=new Float32Array(L.SKY_W*L.SKY_H*4),skyHalf=new Uint16Array(skyData.length);
  const skyTex=new THREE.DataTexture(skyHalf,L.SKY_W,L.SKY_H,THREE.RGBAFormat,THREE.HalfFloatType);skyTex.minFilter=skyTex.magFilter=THREE.LinearFilter;
  const pixel=(r,g,b,a,srgb)=>{const t=new THREE.DataTexture(new Uint8Array([r,g,b,a]),1,1);if(srgb)t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;return t;};
  const stub={grey:pixel(120,120,116,90,true),lit:pixel(70,250,70,255),black:pixel(0,0,0,255),none:pixel(0,0,0,0)};
  const v3=()=>({value:new THREE.Vector3()}),v1=(x=0)=>({value:x});
  const shared={uKey:v3(),uSun:v3(),uAmb:v3(),uSunDir:v3(),uBeta:v3(),uOverCol:v3(),uGlow:v3(),uSunAz:{value:new THREE.Vector2(1,0)},uSkyGain:v1(1),uOver:v1(),uLamp:v1(),uWet:v1(),uSky:{value:skyTex}};
  const extra={uLevelSun:v1(1),uTime:v1(),uPix:v1(1),uOn:v1(),uHaze:v1(),uRain:v1()};
  const make=(vs,fs,uniforms={},o={})=>new THREE.ShaderMaterial({vertexShader:vs,fragmentShader:fs,uniforms:{...shared,...uniforms},...o});
  const owned=new Set(),keep=x=>{owned.add(x);return x;},textures=new Set([skyTex,...Object.values(stub)]);
  const place=(o,order,name)=>{o.name="env:"+name;o.renderOrder=order;o.matrixAutoUpdate=false;scene.add(o);return o;};
  const add=(geometry,material,order,name)=>place(new THREE.Mesh(keep(geometry),keep(material)),order,name);
  const bearingAt=u=>L.panoRel(u>=1?0:u)*RAD; // the last column must land exactly on the first
  const buffer=(position,uv,index)=>{const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(position,3));g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));if(index)g.setIndex(index);g.computeBoundingSphere();return g;};

  // ---- ground: a polar grid whose texture is laid out as seen from the stand, but which lies on the true plane.
  const angles=L.sectorAngles(FRONT,REAR),rings=L.groundRings(RINGS),sectorU=s=>s<=FRONT?s/FRONT*PANO.frontShare:PANO.frontShare+(s-FRONT)/REAR*(1-PANO.frontShare);
  function polar(from,to){
    const n=to-from+1,p=[],t=[],idx=[];
    for(let j=0;j<=RINGS;j++)for(let i=0;i<n;i++){const a=angles[from+i]*RAD,r=rings[j],k=j*n+i;p.push(-Math.cos(a)*r,GROUND,-Math.sin(a)*r);t.push(sectorU(from+i),j/RINGS);
      if(i<n-1&&j<RINGS)idx.push(k,k+1,k+n+1,k,k+n+1,k+n);}
    return buffer(p,t,idx);
  }
  const groundU={uColor:{value:stub.grey},uLight:{value:stub.lit},uNight:{value:stub.black},uMirror:{value:stub.none},uLevelSun:extra.uLevelSun};
  const groundDry=keep(make(GROUND_VS,GROUND_FS,groundU,{side:THREE.DoubleSide})),groundWet=keep(make(GROUND_VS,GROUND_FS,groundU,{side:THREE.DoubleSide,defines:{WET:1}}));
  const half=FRONT/2,ground=[add(polar(0,half),groundDry,1,"ground-left"),add(polar(half,FRONT),groundDry,1,"ground-right"),add(polar(FRONT,FRONT+REAR),groundDry,1,"ground-rear")];

  // ---- sky dome with cloud rows matching the baked layout
  const moonDir=new THREE.Vector3(...L.directionFromBearing(L.MOON.bearing,L.MOON.elevation)),moonX=moonDir.clone().cross(new THREE.Vector3(0,1,0)).normalize(),moonY=moonX.clone().cross(moonDir);
  const skyU={uClouds:{value:stub.none},uCloudSun:v3(),uCloudAmb:v3(),uMoonDir:{value:moonDir},uMoonX:{value:moonX},uMoonY:{value:moonY},uMoon:v1(),uCloudFade:v1(1)};
  {
    const A=FRONT/2,S=A+REAR/2,rows=26,p=[],t=[],idx=[];
    for(let j=0;j<=rows;j++)for(let i=0;i<=S;i++){const v=j/rows,el=j===rows?-.35:L.cloudElevation(v),u=sectorU(i*2),a=bearingAt(u),c=Math.cos(el);p.push(-Math.cos(a)*c,Math.sin(el),-Math.sin(a)*c);t.push(u,Math.min(v,.998));
      if(i<S&&j<rows){const k=j*(S+1)+i;idx.push(k,k+S+1,k+1,k+1,k+S+1,k+S+2);}}
    add(buffer(p,t,idx),make(SKY_VS,SKY_FS,skyU,{side:THREE.DoubleSide,depthWrite:false}),2,"sky").frustumCulled=false;
  }
  // ---- stars
  const starU={uStars:v1(),uPix:extra.uPix};let stars;
  {
    const n=700,p=[],s=[];let q=1;const r=()=>(q=q*16807%2147483647)/2147483647;
    for(let i=0;i<n;i++){const y=.05+.92*r(),a=r()*6.2832,h=Math.sqrt(1-y*y);p.push(Math.cos(a)*h,y,Math.sin(a)*h);s.push(r()**3.2);}
    const g=keep(new THREE.BufferGeometry());g.setAttribute("position",new THREE.Float32BufferAttribute(p,3));g.setAttribute("size",new THREE.Float32BufferAttribute(s,1));
    stars=place(new THREE.Points(g,keep(new THREE.ShaderMaterial({vertexShader:STAR_VS,fragmentShader:STAR_FS,uniforms:starU,blending:THREE.AdditiveBlending,depthWrite:false,transparent:true}))),2.5,"stars");stars.frustumCulled=false;stars.visible=false;
  }

  let hours=10,weather="clear",time=0,idle=0,disposed=false,pending=true,interior=null,moving=true;
  let points=null,wetPoints=null,rain=null,splash=null,panes=null,paneData=null,movers=[],cloudWanted="",cloudHeld="",cloudBusy=false,files=null,signal,eager=false;
  const base=new URL("../public/assets/rcss/",import.meta.url);
  const colour=(t,c,k)=>t.value.set(c[0]*k,c[1]*k,c[2]*k);

  function relight(){
    const w=L.weatherParams(weather),sky=L.computeSky(hours,skyData),sun=sky.sunColor,el=sky.sun.elevation,dir=sky.sun.direction;
    for(let i=0;i<skyData.length;i++)skyHalf[i]=THREE.DataUtils.toHalfFloat(skyData[i]);skyTex.needsUpdate=true;
    const e=L.exposureFor(hours,weather),lamp=L.lampFactor(hours),night=1-smooth(-9,-1,el),o=w.overcast;
    shared.uKey.value.set(...L.keyWeights(hours));shared.uSunDir.value.set(...dir);const h=Math.hypot(dir[0],dir[2])||1;shared.uSunAz.value.set(dir[0]/h,dir[2]/h);
    shared.uSkyGain.value=e;colour(shared.uSun,sun,e*w.sun/Math.PI);extra.uLevelSun.value=L.groundSunScale(hours);
    const tint=[.95,1,1.06],moon=[.0085,.0115,.0185],rise=Math.sin(Math.max(el,0)*RAD),amb=sky.ambient.map((x,c)=>(x*1.45*w.ambient+sun[c]*w.sun*(.05+.10*rise)*[1,.97,.90][c])*e/Math.PI); // sky plus light bounced off the ground
    const grey=L.luma(amb)*1.15+L.luma(sun)*Math.max(.12,rise)*e/Math.PI*.42;
    for(let c=0;c<3;c++)amb[c]=amb[c]*(1-o)+grey*tint[c]*o+moon[c]*night;
    shared.uAmb.value.set(...amb);shared.uOver.value=o;colour(shared.uOverCol,tint,grey*(weather==="rain"?.62:1)+.0030*night);
    colour(shared.uGlow,weather==="clear"?[.034,.033,.043]:[.075,.063,.054],night*(weather==="fog"?1.7:1));
    const b=3/w.visibility;shared.uBeta.value.set(b*.86,b,b*1.22);
    const low=weather==="fog"?.55:weather==="rain"?.4:0;shared.uLamp.value=Math.max(lamp,low*.35);extra.uOn.value=Math.max(lamp,low);extra.uHaze.value=weather==="fog"?3:weather==="rain"?1:0;
    shared.uWet.value=w.wet;extra.uRain.value=w.rain;
    // Clouds stay lit a little after the ground has lost the sun.
    const late=smooth(-5,1,el)*(1-smooth(1,9,el)),k=e*w.sun*(weather==="cloudy"?.62:.36),q=1-late*.3;
    skyU.uCloudSun.value.set((sun[0]*q+late*5.2)*k,(sun[1]*q+late*1.75)*k,(sun[2]*q+late*.95)*k);
    skyU.uCloudAmb.value.set(amb[0]*1.25+.010*night,amb[1]*1.18+.009*night,amb[2]*1.05+.010*night);
    skyU.uMoon.value=o>.8?0:night*(1-o);starU.uStars.value=night*(1-o)*(weather==="cloudy"?.35:1.1);stars.visible=starU.uStars.value>.02;skyU.uCloudFade.value=o>.8?.5-.4*night:1;
    for(const m of ground)m.material=w.wet>0?groundWet:groundDry;
    if(points){points.visible=true;wetPoints.visible=w.wet>0&&extra.uOn.value>.05;}
    weatherParts(w);interior=L.interiorLight(hours,weather);pending=true;
    const kind=weather==="clear"?"fair":"broken";if(kind!==cloudWanted){cloudWanted=kind;useClouds();}
  }
  async function useClouds(){
    if(!files||cloudBusy)return; // one request at a time; the loop below picks up a change made meanwhile
    cloudBusy=true;
    while(!disposed&&cloudHeld!==cloudWanted){
      const kind=cloudWanted,ok=await group("clouds",[["clouds-"+kind,true]],([t])=>{
        const old=skyU.uClouds.value;skyU.uClouds.value=t;cloudHeld=kind;
        // Only one cloud map stays in GPU memory. Its large mipmaps are no longer wanted either.
        if(old!==stub.none){const name=old.name.slice(5);made.delete(name);plans.delete(name);for(const j of late)if(j.t===old)late.delete(j);textures.delete(old);old.dispose();}
      },()=>useClouds());
      if(!ok)break;
    }
    cloudBusy=false;
    if(cloudHeld===cloudWanted&&broken.delete("clouds"))progress.done("clouds"); // the ones that failed are no longer wanted
  }

  // ---- weather parts are only built when first needed
  const pattern=(data,w,h,format)=>{const t=new THREE.DataTexture(data,w,h,format);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;textures.add(t);return t;};
  const random=q=>()=>(q=q*16807%2147483647)/2147483647;
  function weatherParts(w){
    if(w.rain&&!rain){
      const S=256,H=512,d=new Uint8Array(S*H),r=random(77);
      for(let i=0;i<210;i++){const x=r()*S|0,y=r()*H|0,len=12+r()**2*52,k=70+r()*150;for(let j=0;j<len;j++){const g=Math.sin(j/len*Math.PI)*k,o=((y+j)%H)*S;d[o+x]=Math.max(d[o+x],g);d[o+(x+1)%S]=Math.max(d[o+(x+1)%S],g*.4);}}
      rain=add(new THREE.CylinderGeometry(9,9,16,40,1,true),make(RAIN_VS,RAIN_FS,{uStreaks:{value:pattern(d,S,H,THREE.RedFormat)},uTime:extra.uTime,uRain:extra.uRain},{side:THREE.BackSide,transparent:true,depthWrite:false}),6,"rain");rain.frustumCulled=false;
      const n=240,s=new Float32Array(n*2);for(let i=0;i<n*2;i++)s[i]=r();const g=keep(new THREE.BufferGeometry());g.setAttribute("position",new THREE.BufferAttribute(new Float32Array(n*3),3));g.setAttribute("seed",new THREE.BufferAttribute(s,2));
      splash=place(new THREE.Points(g,keep(make(SPLASH_VS,SPLASH_FS,{uTime:extra.uTime,uPix:extra.uPix},{transparent:true,depthWrite:false}))),5,"splash");splash.frustumCulled=false;
    }
    if(rain)rain.visible=splash.visible=w.rain>0;
    if(w.rain&&paneData&&!panes){panes=add(buffer(paneData.position,paneData.uv),make(PANE_VS,PANE_FS,{uDrops:{value:dropTexture()},uTime:extra.uTime},{transparent:true,depthWrite:false,side:THREE.DoubleSide}),7,"windscreen-drops");panes.frustumCulled=false;}
    if(panes)panes.visible=w.rain>0;
  }
  function dropTexture(){
    const S=512,d=new Uint8Array(S*S*4),r=random(4321);for(let i=0;i<d.length;i+=4)d[i]=d[i+1]=128;
    for(let i=0;i<620;i++){const cx=r()*S|0,cy=r()*S|0,rad=1.6+r()**4*11,id=r()*255,sq=.85+r()*.4,m=Math.ceil(rad*1.4);
      for(let y=-m;y<=m;y++)for(let x=-m;x<=m;x++){const u=x/rad,v=y/rad*sq,k=u*u+v*v;if(k>1)continue;const o=(((cy+y+S)%S)*S+(cx+x+S)%S)*4,a=Math.min(1,(1-k)*2.4)*255;if(a<d[o+3])continue;d[o]=128+u*126;d[o+1]=128+v*126;d[o+2]=id;d[o+3]=a;}}
    return pattern(d,S,S,THREE.RGBAFormat);
  }

  // ---- loading: sky and a plain apron are always there, the rest arrives in groups that do not depend on each other
  const anisotropy=()=>Math.min(renderer.capabilities.getMaxAnisotropy(),tier==="high"?8:tier==="low"?1:3);
  const made=new Map(),late=new Set(),plans=new Map(); // pictures by name; large mipmaps still to come; what is needed first of each file
  const broken=new Set();let stale=false; // groups that failed; whether the list of files belongs to an older version of the site
  const list=new URL("manifest.json",base);
  const file=name=>{if(!files.files[name])throw new DownloadError("清單裡沒有 "+name);return openFile(new URL(name,base),{bytes:files.files[name],sha256:files.sha256?.[name],what:"窗外素材"});};
  // Clouds change with the weather. Old and new texture share one file object, so that one is kept (about 1 MB each).
  const release=(name,f)=>{if(!name.startsWith("clouds-"))f.release();};
  // plan: what the group needs of each file, for the progress display.
  async function texture(name,wrap,plan){
    if(made.has(name))return made.get(name);
    const f=file(name+".ktx2"),options={priority:PRIORITY.outside,signal},part={f,to:f.bytes};plan.push(part);plans.set(name,part);
    await f.restored();
    let t=null;
    if(!eager&&f.left)try{ // the small mipmaps first, so that a slow connection shows the airport soon
      const small=await smallPicture(f,0,f.bytes,options,end=>{part.to=end;});
      if(!small.complete&&f.left)t=await pictures.parse(small.bytes);
    }catch(error){if(signal.aborted||error instanceof DownloadError)throw error;} // unreadable, perhaps damaged: whole() compares the checksum
    const small=!!t;
    if(!small){part.to=f.bytes;t=await pictures.parse(await f.whole(options));}
    if(disposed){t.dispose();throw Error("disposed");}
    t.wrapS=wrap?THREE.RepeatWrapping:THREE.ClampToEdgeWrapping;t.wrapT=THREE.ClampToEdgeWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=t.mipmaps?.length>1?THREE.LinearMipmapLinearFilter:THREE.LinearFilter;
    t.anisotropy=anisotropy();t.name="rcss:"+name;textures.add(t);t.needsUpdate=true;await pictures.upload(t);
    if(small)late.add({name,f,t});else release(name,f);
    made.set(name,t);return t;
  }
  /** Loads one group and shows it when it is complete. A failed group keeps what has arrived and can be tried again. */
  async function group(id,names,build,again=()=>group(id,names,build)){
    const plan=[];
    progress.start(id,{total:sumOf(plan,p=>p.to),received:sumOf(plan,p=>p.f.received(0,p.to))});
    if(stale)try{files=await readList(list,signal);stale=false;}catch{/* the old one may still do */}
    const results=await Promise.allSettled(names.map(([name,wrap])=>name==="airport"?loadAirport(plan):texture(name,wrap,plan)));
    if(disposed)return false;
    try{
      const bad=results.find(r=>r.status==="rejected");if(bad)throw bad.reason;
      build(results.map(r=>r.value));pending=true;broken.delete(id);progress.done(id);onGroup();if(settled)void sharpen();return true;
    }catch(error){broken.add(id);if(error.damaged)stale=true;progress.fail(id,error,again);return false;}
  }
  const sumOf=(parts,of)=>()=>{let sum=0;for(const part of parts.values())sum+=of(part);return sum;};
  const announceSharp=()=>progress.start("outside-sharp",{total:sumOf(plans,p=>p.f.bytes-p.to),received:sumOf(plans,p=>p.f.received(p.to))});
  /** The large mipmaps, when everything else is there. */
  let sharpening=false,settled=false; // settled: the first round of groups is over
  async function sharpen(){
    if(sharpening)return;
    if(!late.size){progress.done("outside-sharp",broken.size?"等待失敗的部分":"");return;}
    sharpening=true;announceSharp();
    const results=await Promise.allSettled([...late].map(async j=>{
      const bytes=await j.f.whole({priority:PRIORITY.rest,signal});if(!late.has(j))return;
      await pictures.sharpen([j.t],bytes);pending=true;
      if(late.delete(j))release(j.name,j.f);else j.t.dispose(); // replaced by other clouds during the last step
    }));
    sharpening=false;if(disposed)return;
    const bad=results.find(r=>r.status==="rejected");
    if(bad?.reason.damaged)progress.offer("outside-sharp","有新版本");
    else if(bad)progress.fail("outside-sharp",bad.reason,sharpen);
    else await sharpen(); // the weather may have asked for other clouds meanwhile
  }
  let airport=null;
  async function loadAirport(plan){
    if(airport)return airport;
    const f=file("airport.bin.gz");plan.push({f,to:f.bytes});
    let data=(await f.whole({priority:PRIORITY.outside,signal})).buffer;f.release();
    data=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    const head=new DataView(data);if(head.getUint32(0,true)!==0x53534352)throw Error("機場資料格式不符");
    const size=head.getUint32(4,true),json=JSON.parse(new TextDecoder().decode(new Uint8Array(data,8,size))),types={Float32Array,Int8Array,Uint16Array,Uint32Array,Uint8Array};
    return airport={json,view:n=>{const b=json.buffers[n];return new types[b.type](data,8+size+b.offset,b.length);}};
  }
  function buildObjects({json,view},maps){
    const attribute=(g,name,array,size,normalized)=>g.setAttribute(name,new THREE.BufferAttribute(array,size,normalized));
    const geometry=n=>{const g=new THREE.BufferGeometry();attribute(g,"position",view(n+".position"),3);attribute(g,"normal",view(n+".normal"),4,true);attribute(g,"uv",view(n+".uv"),2,true);attribute(g,"day",view(n+".day"),4,true);attribute(g,"night",view(n+".night"),4,true);g.setIndex(new THREE.BufferAttribute(view(n+".index"),1));return g;};
    const v=new THREE.Vector3(),part=(g,p)=>{const q=new THREE.BufferGeometry(),b=new THREE.Box3();for(const k in g.attributes)q.setAttribute(k,g.attributes[k]);q.setIndex(g.index);q.setDrawRange(p.start,p.count);
      for(let i=p.start;i<p.start+p.count;i++)b.expandByPoint(v.fromBufferAttribute(g.attributes.position,g.index.array[i]));q.boundingBox=b;q.boundingSphere=b.getBoundingSphere(new THREE.Sphere());return q;};
    const keys={value:new THREE.Matrix3()},k=L.KEY_HOURS.map(h=>L.sunPosition(h).direction);keys.value.set(...k[0],...k[1],...k[2]);
    const mat=(m,o={})=>make(NEAR_VS,NEAR_FS,{uColor:{value:m[0]},uGlowMap:{value:m[1]},uLevelSun:extra.uLevelSun,uKeys:keys},o);
    for(const [n,m] of [["airport",mat(maps.airport)],["plane",mat(maps.aircraft)]]){const g=geometry(n);for(const p of json.meshes[n].parts)add(part(g,p),m,0,n+p.group);}
    // Slow traffic on the service road behind the gates and beside the taxilane, clear of the parked aircraft.
    const mg=geometry("movers"),mm=mat(maps.airport,{defines:{MOVER:1}}),parts=Object.fromEntries(json.meshes.movers.parts.map(p=>[p.name,p]));
    const route=points=>L.makeRoute(points.map(([a,b])=>{const [e,n]=L.runwayToEnu(a,b),w=L.enuToWorld(e,n,0);return [w[0],w[2]];}));
    const road=route([[-300,66],[60,66],[66,62],[68,57],[230,57],[238,52],[232,47],[60,47],[20,55],[4,69.8],[-300,69.8]]),north=route([[-420,-78],[420,-78],[430,-84],[420,-88],[-420,-88],[-430,-84]]);
    for(const [name,path,speed,distance] of [["train",road,5.2,40],["pickup",north,8.5,560],["bus",road,7,470],["fuel",north,6,120]]){if(!parts[name])continue;const m=add(part(mg,parts[name]),mm,0,"mover-"+name);m.matrixAutoUpdate=true;movers.push({m,path,speed,distance});}
    moveTraffic(0);
    const g=keep(new THREE.BufferGeometry());attribute(g,"position",view("lights.position"),3);attribute(g,"color",view("lights.color"),4,true);attribute(g,"info",view("lights.info"),3);
    const lamps=mirrored=>{const m=place(new THREE.Points(g,keep(new THREE.ShaderMaterial({vertexShader:POINT_VS,fragmentShader:POINT_FS,uniforms:{uPix:extra.uPix,uOn:extra.uOn,uTime:extra.uTime,uHaze:extra.uHaze,uMirrored:v1(mirrored?1:0)},blending:THREE.AdditiveBlending,transparent:true,depthWrite:false}))),4,mirrored?"lamps-wet":"lamps");m.frustumCulled=false;m.visible=false;return m;};
    wetPoints=lamps(true);points=lamps(false);paneData={position:view("panes.position"),uv:view("panes.uv")};
  }
  const spot=[0,0,0];
  function moveTraffic(dt){
    for(const q of movers){q.distance+=q.speed*dt;q.path.at(q.distance,spot);q.m.position.set(spot[0],GROUND,spot[1]);
      // Models face -x; turn gently towards the direction of travel.
      const want=Math.PI-spot[2],now=q.m.rotation.y,d=((want-now+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;q.m.rotation.y=now+(dt?d*Math.min(1,dt*2.2):d);}
  }
  function buildPanorama(color,light,night){
    const m=make(PANO_VS,PANO_FS,{uColor:{value:color},uLight:{value:light},uNight:{value:night}},{transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor});
    const strip=(from,to,n)=>{const p=[],t=[],idx=[],r=900,rows=10;for(let i=0;i<=n;i++){const u=from+(to-from)*i/n,a=bearingAt(u);for(let j=0;j<=rows;j++){const v=j/rows,el=(PANO.elMax-(PANO.elMax-PANO.elMin)*v)*RAD;p.push(-Math.cos(a)*r,GROUND+EYE+Math.tan(el)*r,-Math.sin(a)*r);t.push(u,v);if(i<n&&j<rows){const k=i*(rows+1)+j;idx.push(k,k+1,k+rows+1,k+1,k+rows+2,k+rows+1);}}}return buffer(p,t,idx);};
    const F=PANO.frontShare;add(strip(0,F/2,48),m,3,"panorama-left");add(strip(F/2,F,48),m,3,"panorama-right");add(strip(F,1,40),m,3,"panorama-rear");
  }
  /** Resolves when every group has either arrived or failed; progress knows which, and how to try again. */
  async function load(cancel){
    signal=cancel;const all=["horizon","airport","ground","clouds"];for(const id of all)progress.start(id);
    try{files=await readList(list,signal);}
    catch(error){if(!disposed)all.forEach((id,i)=>progress.fail(id,error,i?undefined:()=>load(cancel)));return;}
    if(disposed)return;
    eager=soon(files.downloadBytes);announceSharp();
    await Promise.all([
      group("horizon",[["pano-color",true],["pano-light",true],["pano-night",true]],([color,light,night])=>buildPanorama(color,light,night)),
      group("airport",[["airport"],["airport-color"],["airport-night"],["aircraft-color"],["aircraft-night"]],([data,ac,an,pc,pn])=>{
        buildObjects(data,{airport:[ac,an],aircraft:[pc,pn]});airport=null;relight();}),
      group("ground",[["ground-color",true],["ground-light",true],["ground-night",true],["mirror",true]],([color,light,night,mirror])=>{
        groundU.uColor.value=color;groundU.uLight.value=light;groundU.uNight.value=night;groundU.uMirror.value=mirror;}),
      useClouds()
    ]);
    settled=true;if(!disposed)await sharpen();
  }
  relight();
  return {
    scene,load,
    setTime(value){const h=L.wrapHours(Number(value));if(h===hours)return;hours=h;relight();},
    setWeather(id){const w=L.WEATHERS[id]?id:"clear";if(w===weather)return;weather=w;relight();},
    setTier(id){tier=id;const a=anisotropy();for(const t of textures)if(t.isCompressedTexture&&t.anisotropy!==a){t.anisotropy=a;t.needsUpdate=true;}pending=true;},
    /** Stops traffic and other ambient motion; rain keeps falling. */
    setAmbientMotion(on){moving=!!on;pending=true;},
    update(dt,camera){
      const step=clamp(dt||0,0,.1);time+=step;idle+=step;extra.uTime.value=time%4096;if(moving)moveTraffic(step);
      extra.uPix.value=Math.max(.7,renderer.domElement.height/900)*clamp(60/(camera?.fov||60),.75,1.6);
      // Rain animates every frame; otherwise the parked scene only needs about 30 updates a second.
      const need=pending||extra.uRain.value>0||moving&&movers.length>0&&idle>=.0325;
      if(need){pending=false;idle=0;}return need;
    },
    getInteriorLight:()=>interior,
    // headingDeg is magnetic because the flight-deck instruments show it; the scene itself is laid out in true bearings.
    info:Object.freeze({headingDeg:L.magneticHeading(STAND.trueHeadingDeg),trueHeadingDeg:STAND.trueHeadingDeg,elevationFt:STAND.elevationFt,icao:STAND.icao,presets:L.TIME_PRESETS,weathers:Object.freeze(Object.keys(L.WEATHERS))}),
    dispose(){if(disposed)return;disposed=true;for(const x of owned)x.dispose();for(const t of textures)t.dispose();scene.clear();}
  };
}
