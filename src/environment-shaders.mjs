// SPDX-License-Identifier: GPL-2.0-only
// Shaders of the scenery outside: ground, horizon, near objects, sky, lights and rain. environment.mjs makes the
// materials from them; OUTSIDE marks what only the ground of the outside views has (environment-outside.mjs), DEPART what an
// aircraft that moves needs: without it the eye of the flight deck is always near the origin.
import * as L from "./environment-logic.mjs";
import {AIRCRAFT_MIRROR,MIRROR_COLUMN,OUTSIDE_PARS,OUTSIDE_SURFACE} from "./environment-outside.mjs";

const {RAD,STAND}=L,GROUND=STAND.groundY,EYE=GROUND+STAND.eyeHeight;
const f=(x,d=5)=>x.toFixed(d);


export const COMMON=/*glsl*/`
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
export const FINISH=/*glsl*/`
#include <tonemapping_fragment>
#include <colorspace_fragment>`;

export const GROUND_VS=/*glsl*/`${COMMON}
varying vec2 vUv;varying vec3 vPos,vFog;
void main(){vUv=uv;vPos=position;vec3 d=position-cameraPosition;vFog=skyAt(normalize(vec3(d.x,length(d.xz)*.035,d.z)));gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`;
export const GROUND_FS=/*glsl*/`${COMMON}
varying vec2 vUv;varying vec3 vPos,vFog;uniform sampler2D uColor,uLight,uNight,uMirror;uniform float uLevelSun;${OUTSIDE_PARS}
#ifdef DEPART
${MIRROR_COLUMN}
#endif
void main(){
  vec4 a=texture2D(uColor,vUv),l=texture2D(uLight,vUv);vec3 n=texture2D(uNight,vUv).rgb;${OUTSIDE_SURFACE}
  vec3 d=vPos-cameraPosition;float dist=length(d);
  vec3 alb=a.rgb*(1.-.50*uWet);
  vec3 c=alb*(uSun*(dot(l.rgb,uKey)*uLevelSun)+uAmb*l.a+n*(1.6*uLamp));
  #ifdef WET
  float up=max(-d.y/dist,.004),fr=.02+.98*pow(1.-up,5.);
  float pud=smoothstep(.30,.62,a.a);
  // A blurred, slightly broken reflection of the baked surroundings: wet concrete, not a mirror.
  vec2 q=vPos.xz*.9;float rip=sin(q.x*1.7+sin(q.y*2.3))*sin(q.y*1.9+sin(q.x*1.3));
  float column=vUv.x;
  #if defined(OUTSIDE)||defined(DEPART)
  column=mirrorColumn(d.xz);
  #endif
  vec2 m=vec2(column+rip*.0011*(1.2-pud),up*${f(1/(16*RAD))}+rip*.012);
  #ifdef OUTSIDE
  vec4 r=textureLod(uMirror,m,mix(4.2,2.8,pud)); // nearer to the ground than the cockpit, the picture is stretched more
  #else
  vec4 r=textureLod(uMirror,m,mix(3.2,1.6,pud));
  #endif
  vec3 sky=skyAt(vec3(d.x,abs(d.y)*2.+.06*dist,d.z)/dist);
  vec3 refl=mix(sky,uAmb*.10,r.a*.85)+r.rgb*(3.4*uLamp);
  #ifdef OUTSIDE
  refl=mix(refl,uAmb*.42+vec3(.10,.09,.075)*uLamp,meetsAircraft(vPos,normalize(vec3(d.x+rip*.012*dist,abs(d.y),d.z)))*.9);
  #endif
  c+=refl*(fr*uWet*mix(.16,.62,pud)*step(.08,a.a));
  #endif
  gl_FragColor=vec4(fogged(c,vFog,dist),1.);${FINISH}
}`;

export const PANO_VS=/*glsl*/`${COMMON}
varying vec2 vUv;varying vec3 vFog;
void main(){vUv=uv;vFog=skyAt(normalize(vec3(position.x,length(position.xz)*.035,position.z)));
  #ifdef DEPART // as far away as the sky, whatever way the aircraft goes
  gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(position-vec3(0.,${f(EYE)},0.)),1.);gl_Position.z=gl_Position.w*.99999;
  #else
  gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
  #endif
}`;
export const PANO_FS=/*glsl*/`${COMMON}
varying vec2 vUv;varying vec3 vFog;uniform sampler2D uColor,uLight,uNight;
void main(){
  vec4 a=texture2D(uColor,vUv);a.a*=smoothstep(.002,.014,vUv.y);if(a.a<.004)discard;
  vec4 l=texture2D(uLight,vUv),n=texture2D(uNight,vUv);
  vec3 c=a.rgb*(uSun*dot(l.rgb,uKey)+uAmb*l.a)*(1.-.28*uWet)+n.rgb*(1.9*uLamp);
  c=fogged(c,vFog,100.*exp2(n.a*9.45));
  gl_FragColor=vec4(c,1.);${FINISH}
  gl_FragColor=vec4(gl_FragColor.rgb*a.a,a.a);
}`;

export const NEAR_VS=/*glsl*/`${COMMON}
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
export const NEAR_FS=/*glsl*/`${COMMON}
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

export const SKY_VS=/*glsl*/`
varying vec3 vDir;varying vec2 vUv;uniform float uCloudDrift;
void main(){vDir=position;vUv=vec2(uv.x-uCloudDrift,uv.y);vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=vec4(p.xy,p.w*.999995,p.w);}`;
export const SKY_FS=/*glsl*/`${COMMON}
varying vec3 vDir;varying vec2 vUv;uniform sampler2D uClouds;uniform vec3 uCloudSun,uCloudAmb,uMoonDir,uMoonX,uMoonY;uniform float uMoon,uCloudFade;
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
float n2(vec2 p){vec2 i=floor(p),q=fract(p);q=q*q*(3.-2.*q);return mix(mix(h2(i),h2(i+vec2(1,0)),q.x),mix(h2(i+vec2(0,1)),h2(i+1.),q.x),q.y);}
void main(){
  vec3 d=normalize(vDir);vec3 c=skyAt(d);float cs=dot(d,uSunDir);
  c+=uSun*(smoothstep(.999962,.999978,cs)*max(0.,1.-uOver*1.5)*60.);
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
export const POINT_VS=/*glsl*/`
attribute vec3 color,info;varying vec3 vColor;varying float vSoft;uniform float uPix,uOn,uTime,uHaze,uMirrored,uOutside;${AIRCRAFT_MIRROR}
void main(){
  vec3 p=position;float g=${f(GROUND)},hidden=0.;
  if(uMirrored>.5){ // where the wet apron shows the lamp to this camera
    float h=max(p.y-g,0.),eye=max(cameraPosition.y-g,.1);p.xz=mix(cameraPosition.xz,p.xz,eye/(eye+h));p.y=g+.06;
    if(uOutside>.5)hidden=meetsAircraft(p,normalize(position-p));
  }
  vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;float d=length(v.xyz),k=info.y,on=uOn,t=fract(uTime*.72+info.z);
  if(k>.5&&k<1.5)on=max(uOn,.75);
  else if(k>1.5&&k<2.5)on=max(uOn,.55)*smoothstep(.80,.88,t)*(1.-smoothstep(.93,1.,t))*2.2;
  else if(k>3.5&&k<4.5)on=uOn*step(.94,fract(uTime*2.-info.z*.5))*2.5;
  else if(k>5.5)on=uOn*smoothstep(.10,.0,abs(fract(uTime*.125+info.z)-.5))*2.6;
  float halo=k>4.5&&k<5.5?1.:0.;vSoft=halo;
  float px=info.x*uPix*(1.05+150./(d+60.))*(1.+uHaze*(1.2+halo));
  #ifdef DEPART // along runway and taxiways they show the way: from among them they are more than specks
  if(position.y<${f(GROUND+1.5)}){px*=1.9;on*=1.6;}
  #endif
  vColor=color*(on*exp(-d*uHaze*.0011)*clamp(1250./(d+260.),.22,1.7));gl_PointSize=clamp(px,1.6,64.)*(uMirrored>.5?1.5:1.);if(on<.01||hidden>.5)gl_Position=vec4(2.,2.,2.,1.);
}`;
export const POINT_FS=/*glsl*/`precision mediump float;varying vec3 vColor;varying float vSoft;uniform highp float uMirrored;
void main(){vec2 p=gl_PointCoord*2.-1.;if(uMirrored>.5)p.x*=3.2;float r=dot(p,p);if(r>1.)discard;float q=1.-r,g=q*q*q*mix(.55,.20,vSoft)+q*q*q*q*q*q*vSoft*.35+(1.-smoothstep(0.,mix(.16,.02,vSoft),r))*1.25;gl_FragColor=vec4(vColor*g*(uMirrored>.5?.30:1.),1.);}`;

export const STAR_VS=/*glsl*/`attribute float size;varying float vA;uniform float uPix;void main(){vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=vec4(p.xy,p.w*.99999,p.w);gl_PointSize=(1.1+size*1.1)*uPix;vA=(.25+.75*size)*smoothstep(.06,.5,position.y);}`;
export const STAR_FS=/*glsl*/`precision mediump float;varying float vA;uniform float uStars;void main(){vec2 p=gl_PointCoord*2.-1.;float g=max(0.,1.-dot(p,p));gl_FragColor=vec4(vec3(.85,.92,1.)*g*vA*uStars,1.);}`;

export const RAIN_VS=/*glsl*/`${COMMON}
varying vec2 vUv;varying vec3 vCol;void main(){vUv=uv;vCol=skyAt(normalize(vec3(position.x,3.,position.z)))+uLamp*vec3(.05,.045,.036);gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`;
export const RAIN_FS=/*glsl*/`${COMMON}
varying vec2 vUv;varying vec3 vCol;uniform sampler2D uStreaks;uniform float uTime,uRain;
void main(){
  float a=texture2D(uStreaks,vec2(vUv.x*9.+vUv.y*.10,vUv.y*1.5+uTime*2.6)).r*.34,b=texture2D(uStreaks,vec2(vUv.x*17.+.37+vUv.y*.16,vUv.y*3.+uTime*3.3)).r*.22;
  gl_FragColor=vec4(vCol*1.35,1.);${FINISH}
  gl_FragColor.a=(a+b)*uRain;
}`;
export const SPLASH_VS=/*glsl*/`
attribute vec2 seed;varying float vT;uniform float uTime,uPix;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){float t=uTime*2.3+seed.x*9.,k=floor(t);vT=fract(t);vec2 r=vec2(h(seed+k),h(seed.yx+k*1.7));
  float d=11.+46.*r.x*r.x,a=(r.y-.62)*2.5;vec3 p=vec3(-cos(a)*d,${f(GROUND+.03)},-sin(a)*d);
  #ifdef DEPART // on the ground around the eye, wherever that is; a ring stays where it is
  p.xz=cameraPosition.xz+mod(r*917.-cameraPosition.xz,70.)-35.;
  #endif
  vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=uPix*(70.+190.*vT)/max(-v.z,1.);}`;
export const SPLASH_FS=/*glsl*/`${COMMON}
varying float vT;void main(){vec2 p=gl_PointCoord*2.-1.;p.y*=3.4;float r=length(p),ring=(1.-smoothstep(0.,.22,abs(r-.75)))*(1.-vT);if(ring<.02)discard;gl_FragColor=vec4(uOverCol*uOver*1.3+uLamp*.10,1.);${FINISH} gl_FragColor.a=ring*.55;}`;
// Rain on the glass. Drawn with the outside view but pinned to its near plane, so cockpit parts always cover it.
export const PANE_VS=/*glsl*/`${COMMON}
varying vec2 vUv;varying vec3 vDir;
#ifdef DEPART // the glass belongs to the aircraft: seen in its frame, which is also exact far from the origin
uniform mat4 uShipView;uniform mat3 uShipTurn;uniform vec3 uShipEye;
#define FROM_EYE uShipTurn*(position-uShipEye)
#define GLASS_VIEW uShipView
#else
#define FROM_EYE position-cameraPosition
#define GLASS_VIEW viewMatrix
#endif
void main(){vUv=uv;vDir=FROM_EYE;vec4 p=projectionMatrix*GLASS_VIEW*vec4(position,1.);p.z=-p.w*.9995;gl_Position=p;}`;
export const PANE_FS=/*glsl*/`${COMMON}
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
