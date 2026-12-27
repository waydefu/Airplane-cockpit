// SPDX-License-Identifier: GPL-2.0-only
// Shaders of the scenery outside: ground, horizon, near objects, sky, lights and rain. environment.mjs makes the
// materials from them; OUTSIDE marks what only the ground of the outside views has (environment-outside.mjs). uAway is 1
// as soon as the aircraft has left its stand: until then the eye is always near the origin, for which the pictures were made.
import * as L from "./environment-logic.mjs";
import {TRACK} from "./aircraft-size-logic.mjs";
import {LOOK,MARKS_REACH,PAINTS,PICTURE_NORTH,RUBBER_REACH} from "./painted-lines-logic.mjs";
import {DEPTH,under} from "./depth-steps.mjs";
import * as D from "./glass-drops-logic.mjs";
import {AIRCRAFT_MIRROR,CAR_LIGHT,FLOOD_LIGHT,MIRROR_COLUMN,OUTSIDE_PARS,OUTSIDE_SURFACE} from "./environment-outside.mjs";
import {PAVING} from "./ground-grain.mjs";
import {WET_SHINE} from "./ground-wet.mjs";
import {TURN} from "./scene-frame-logic.mjs";
import {SHIP_LIGHT} from "./ship-light-logic.mjs";

const {RAD,STAND}=L,GROUND=STAND.groundY,EYE=GROUND+STAND.eyeHeight;
const f=(x,d=5)=>x.toFixed(d);

/** Light, sky and air as every part of the scenery sees them; the uniforms are `shared` in environment.mjs. */
export const SCENERY_PARS=/*glsl*/`
precision highp float;
uniform vec3 uKey,uSun,uAmb,uSunDir,uBeta,uOverCol;uniform vec2 uSunAz;uniform float uOver,uLamp,uWet;uniform sampler2D uSky;
vec3 skyAt(vec3 d){
  float h=max(length(d.xz),1e-4),c=clamp(dot(d.xz,uSunAz)/h,-1.,1.),e=max(d.y,0.);
  vec2 uv=vec2(sqrt(acos(c)*${f(1/Math.PI)}),sqrt(asin(min(e,1.))*${f(2/Math.PI)}));
  return textureLod(uSky,uv*${f((L.SKY_W-1)/L.SKY_W)}+${f(.5/L.SKY_W)},0.).rgb;
}
vec3 fogged(vec3 c,vec3 fogCol,float dist){vec3 t=exp(-uBeta*dist);return c*t+fogCol*(1.-t);}`;
export const FINISH=/*glsl*/`
#include <tonemapping_fragment>
#include <colorspace_fragment>`;

/**
 * uReach: metres from the stand to where the picture ends; towards taxiway N1 sooner. Rings farther away lie together at its edge.
 * With MARKS it draws the lines on the apron instead, see painted-lines-logic.mjs: never thinner than a pixel, and paler instead.
 */
export const GROUND_VS=/*glsl*/`${SCENERY_PARS}
varying vec2 vUv;varying vec3 vPos,vFog;uniform float uReach;
#ifdef MARKS
attribute vec4 mark;attribute vec2 place;uniform vec2 uHalfPicture;varying vec3 vMark;
#endif
void main(){
  #ifdef MARKS
  vUv=place;vPos=vec3(position.x,${f(GROUND)},position.y);float across=mark.z;
  if(mark.w<${f(LOOK.rubber-.5)}){ // a line of paint
    vec4 at=projectionMatrix*viewMatrix*vec4(vPos,1.),to=projectionMatrix*viewMatrix*vec4(mark.x,0.,mark.y,0.);
    float w=max(at.w,1.),pixels=length((to.xy*w-at.xy*to.w)*uHalfPicture)/(w*w); // of one metre across the line
    if(at.w>0.){float more=min(1.2/max(pixels,1e-3),4.);vPos.xz+=mark.xy*more;across+=sign(across)*more;}
  }
  vMark=vec3(across,mark.w,abs(mark.z));
  #else
  vUv=uv;vPos=position;float r=length(position.xz),north=dot(position.xz,vec2(${f(-Math.sin(TURN))},${f(-Math.cos(TURN))}));
  r=max(r/uReach,north*${f(MARKS_REACH/PICTURE_NORTH)}/uReach);if(r>1.)vPos.xz/=r;
  #endif
  vec3 d=vPos-cameraPosition;vFog=skyAt(normalize(vec3(d.x,length(d.xz)*.035,d.z)));gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
  #ifdef MARKS
  ${under(DEPTH.marks)}
  #endif
}`;
/** What the lines on the apron are: how much of the pixel is paint, or rubber beside them. As worn() and filmAt() in the scripts have it. */
const MARKS=/*glsl*/`
varying vec3 vMark; // metres beside the middle of the line, LOOK, half its width
float dice(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float grit(vec2 p){vec2 i=floor(p),q=p-i;q*=q*(3.-2.*q);return mix(mix(dice(i),dice(i+vec2(1.,0.)),q.x),mix(dice(i+vec2(0.,1.)),dice(i+1.),q.x),q.y);}
float ofPaint(vec2 p){
  float w=max(fwidth(vMark.x),.002),covers=max(min(vMark.x+.5*w,vMark.z)-max(vMark.x-.5*w,-vMark.z),0.)/w;
  float far=smoothstep(.05,.2,max(fwidth(p.x),fwidth(p.y)));if(covers<=0.||far>=1.)return covers*.77;
  float flaked=smoothstep(.64,.68,.75*(.35*grit(p*4.3)+.35*grit(p*11.1+7.3)+.3*grit(p*27.+vec2(3.1,1.7)))+.25*grit(p*.5)); // some 7 % of it, in small pieces
  return covers*mix(.9*mix(.96,.04,flaked)*(.88+.12*grit(p*31.)),.77,far);
}
/** along: metres before the flight deck of the stand. The main wheels stop far behind it, the nose wheel just before it. */
float ofRubber(vec2 p,float along){
  float t=vMark.x-.45*(grit(vec2(along*.021,p.x*.03))-.5),off=(abs(t)-${f(TRACK/2)})/.62,own=p.x*.05;
  float streak=smoothstep(.3,.72,.6*grit(vec2(along*.035+own,t*4.6))+.4*grit(vec2(along*.07+own,t*9.3+5.))),often=.45+.9*grit(vec2(along*.09,t*.4+own));
  float much=.46*exp(-off*off)*(.4+.9*streak)*(1.-smoothstep(-15.5,-12.,along))+.30*exp(-t*t*6.25)*(.5+.7*streak)+.06*exp(-t*t/14.)*(1.-smoothstep(4.5,${f(RUBBER_REACH)},abs(vMark.x)));
  return clamp(much*often,0.,1.)*(1.-smoothstep(-4.,-1.5,along));
}`;
export const GROUND_FS=/*glsl*/`${SCENERY_PARS}
varying vec2 vUv;varying vec3 vPos,vFog;uniform sampler2D uColor,uLight,uNight,uMirror;uniform float uLevelSun,uAway,uReach;uniform vec3 uOpenSun;${FLOOD_LIGHT}${SHIP_LIGHT}${CAR_LIGHT}
#if defined(WET)||defined(MARKS)
${MIRROR_COLUMN}
#endif
${OUTSIDE_PARS}
#ifdef OUTSIDE
#define WORN_PICTURE
${PAVING}
#ifdef WET
${WET_SHINE}
#endif
#endif
#ifdef MARKS
${MARKS}
#endif
void main(){
  vec3 sheen_=vec3(0.);vec2 lean=vec2(0.);float covers=1.,column=vUv.x;
  #ifdef MARKS
  vec2 spot=-vec2(dot(vPos.xz,vec2(${f(Math.cos(TURN))},${f(-Math.sin(TURN))})),dot(vPos.xz,vec2(${f(Math.sin(TURN))},${f(Math.cos(TURN))})));
  if(vMark.y>${f(LOOK.rubber-.5)}){ // it only takes light away: what is left of the pixel is about the root of what is left of the light
    covers=1.-pow(1.-.8*ofRubber(spot,vUv.x)*clamp((vMark.y-${f(LOOK.rubber)})/.8,0.,1.),.46);gl_FragColor=vec4(0.,0.,0.,covers*exp(-uBeta.y*distance(vPos,cameraPosition)));return;
  }
  int look=int(vMark.y+.5);covers=ofPaint(spot);if(covers<.004)discard;
  vec2 at=vec2(mirrorColumn(vPos.xz),vUv.y);vec4 a=vec4(0.,0.,0.,textureLod(uColor,at,1.).a*.75),l=textureLod(uLight,at,0.);
  vec3 n=mix(textureLod(uNight,at,0.).rgb,floodLight(vPos.xz)/1.6,toPavement(vPos.xz,uReach));
  a.rgb=(look==${LOOK.white}?vec3(${PAINTS.white.map(x=>f(x))}):look==${LOOK.yellow}?vec3(${PAINTS.yellow.map(x=>f(x))}):vec3(${PAINTS.red.map(x=>f(x))}))/vec3(${L.CONCRETE_TINT.map(x=>f(x))});
  #else
  vec4 a=texture2D(uColor,vUv),l=texture2D(uLight,vUv);vec3 n=mix(texture2D(uNight,vUv).rgb,floodLight(vPos.xz)/1.6,toPavement(vPos.xz,uReach));
  // Concrete has no hue of its own here: what little there is comes from blocks of the compressed picture that share their colours with a line.
  float grey=dot(a.rgb,vec3(1./3.)),hue=max(max(abs(a.r-grey),abs(a.g-grey)),abs(a.b-grey))/max(grey,.01);
  a.rgb=mix(vec3(grey),a.rgb,max(smoothstep(.12,.3,hue),1.-smoothstep(.06,.14,a.a)));
  #endif
  ${OUTSIDE_SURFACE}
  vec3 d=vPos-cameraPosition;float dist=length(d);
  vec3 alb=a.rgb*vec3(${L.CONCRETE_TINT.map(x=>f(x))})*(1.-.50*uWet);
  vec3 c=alb*(uSun*(dot(l.rgb,uKey)*uLevelSun)+uAmb*l.a+n*(1.6*uLamp)+shipLight(vPos,vec3(0.,1.,0.))+carLight(vPos,vec3(0.,1.,0.)))+sheen_;
  #ifdef WET
  float up=max(-d.y/dist,.004),fr=.02+.98*pow(1.-up,5.);
  float pud=smoothstep(.30,.62,a.a),plain=.1,edge=toPavement(vPos.xz,uReach);
  #ifdef OUTSIDE
  if(uFine>.5)plain=smoothstep(.45,.72,blots.y*.6+blots.z*.4);
  #endif
  pud=mix(pud,plain,edge); // the puddles of the pavement, as pavement.mjs has them, so that the picture ends without a line
  // A blurred, slightly broken reflection of the baked surroundings: wet concrete, not a mirror.
  vec2 q=vPos.xz*.9;float rip=sin(q.x*1.7+sin(q.y*2.3))*sin(q.y*1.9+sin(q.x*1.3));
  #ifdef OUTSIDE
  column=mirrorColumn(d.xz);
  #else
  if(uAway>.5)column=mirrorColumn(d.xz);
  #endif
  vec2 m=vec2(column+rip*.0011*(1.2-pud),up*${f(1/(L.MIRROR_TOP*RAD))}+rip*.012);
  float much=.16;vec3 refl;
  #ifdef OUTSIDE
  if(shine>.5&&uFine>.5){refl=wetMirror(vPos,d,dist,pud,lean+vec2(rip*.12));much=.36;}else{
  vec4 r=textureLod(uMirror,m,mix(4.2,2.8,pud)); // nearer to the ground than the cockpit, the picture is stretched more
  #else
  vec4 r=textureLod(uMirror,m,mix(3.2,1.6,pud));
  #endif
  vec3 sky=skyAt(vec3(d.x,abs(d.y)*2.+.06*dist,d.z)/dist);
  refl=mix(sky,uAmb*.10,r.a*.85)+r.rgb*(3.4*uLamp);
  #ifdef OUTSIDE
  refl=mix(refl,uAmb*.42+vec3(.10,.09,.075)*uLamp,mirrorsAircraft(vPos,normalize(vec3(d.x+rip*.012*dist,abs(d.y),d.z)))*.9);
  }
  #endif
  c+=refl*(fr*uWet*mix(much,mix(.62,.88,step(.17,much)),pud)*step(.08,a.a));
  #endif
  gl_FragColor=vec4(fogged(c,vFog,dist),covers);${FINISH}
}`;

export const PANO_VS=/*glsl*/`${SCENERY_PARS}
varying vec2 vUv;varying vec3 vFog;uniform float uAway;
void main(){vUv=uv;vFog=skyAt(normalize(vec3(position.x,length(position.xz)*.035,position.z)));gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
  // Later as far away as the sky, whatever way the aircraft goes.
  if(uAway>.5){gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(position-vec3(0.,${f(EYE)},0.)),1.);gl_Position.z=gl_Position.w*.99999;}
}`;
export const PANO_FS=/*glsl*/`${SCENERY_PARS}
varying vec2 vUv;varying vec3 vFog;uniform sampler2D uColor,uLight,uNight;uniform float uShow;
void main(){
  vec4 a=texture2D(uColor,vUv);a.a*=smoothstep(.002,.014,vUv.y)*uShow;if(a.a<.004)discard;
  vec4 l=texture2D(uLight,vUv),n=texture2D(uNight,vUv);
  vec3 c=a.rgb*(uSun*dot(l.rgb,uKey)+uAmb*l.a)*(1.-.28*uWet)+n.rgb*(1.9*uLamp);
  c=fogged(c,vFog,100.*exp2(n.a*9.45));
  gl_FragColor=vec4(c,1.);${FINISH}
  gl_FragColor=vec4(gl_FragColor.rgb*a.a,a.a);
}`;

export const NEAR_VS=/*glsl*/`${SCENERY_PARS}
attribute vec4 day,night;varying vec2 vUv;varying vec4 vDay,vNight;varying vec3 vN,vPos,vFog;uniform mat3 uKeys;uniform float uLevelSun;
#ifdef MOVERS
attribute float mover;uniform vec4 uMovers[MOVERS]; // x, z, cosine and sine of the turn of each vehicle
vec3 turned(vec3 p,vec4 m){return vec3(p.x*m.z+p.z*m.w,p.y,p.z*m.z-p.x*m.w);}
#endif
void main(){
  #ifdef MOVERS
  vec4 m=uMovers[int(mover+.5)];vec4 w=vec4(turned(position,m)+vec3(m.x,${f(GROUND)},m.y),1.);
  #else
  vec4 w=modelMatrix*vec4(position,1.);
  #endif
  vUv=uv;vPos=w.xyz;
  #ifdef MOVERS
  vN=normalize(turned(normal,m));vDay=vec4(max(uKeys*vN,vec3(0.)),day.a);
  #else
  vN=normal;vDay=day;
  #endif
  vDay.rgb*=mix(1.,uLevelSun,max(vN.y,0.));
  vNight=vec4(night.rgb*night.rgb*1.6,night.a*4.);
  vec3 d=vPos-cameraPosition;vFog=skyAt(normalize(vec3(d.x,length(d.xz)*.035,d.z)));gl_Position=projectionMatrix*viewMatrix*w;
}`;
export const NEAR_FS=/*glsl*/`${SCENERY_PARS}
varying vec2 vUv;varying vec4 vDay,vNight;varying vec3 vN,vPos,vFog;uniform sampler2D uColor,uGlowMap;${SHIP_LIGHT}${CAR_LIGHT}
void main(){
  vec4 a=texture2D(uColor,vUv);vec3 e=texture2D(uGlowMap,vUv).rgb,n=normalize(vN),v=vPos-cameraPosition;float dist=length(v);v/=dist;
  float sun=dot(vDay.rgb,uKey),nv=clamp(-dot(n,v),0.,1.),fr=1.-nv;fr*=fr;fr*=fr;
  float gloss=max(a.a,uWet*.55);vec3 r=reflect(v,n);
  vec3 c=a.rgb*(uSun*sun+uAmb*vDay.a+vNight.rgb*uLamp+shipLight(vPos,n)+carLight(vPos,n))+e*(vNight.a*2.1*uLamp);
  vec3 sky=r.y>0.?skyAt(r):uAmb*.16;
  c+=sky*((mix(.045,.15,smoothstep(.8,.95,a.a))+.80*fr)*gloss*gloss*(.35+.65*vDay.a));
  float s=max(dot(r,uSunDir),0.);s*=s;s*=s;s*=s;s*=s;s*=s;c+=uSun*(s*s*gloss*gloss*min(sun*3.,1.)*2.2);
  gl_FragColor=vec4(fogged(c,vFog,dist),1.);${FINISH}
}`;

/** A sky without clouds, until the pictures of sky.mjs have come. */
export const SKY_FS=/*glsl*/`${SCENERY_PARS}
varying vec3 vDir;
void main(){
  vec3 d=normalize(vDir);vec3 c=skyAt(d)+uSun*(smoothstep(.999962,.999978,dot(d,uSunDir))*max(0.,1.-uOver*1.5)*60.);
  gl_FragColor=vec4(c,1.);${FINISH}
  gl_FragColor.rgb+=(fract(sin(dot(gl_FragCoord.xy,vec2(127.1,311.7)))*43758.5)-.5)/255.; // hides 8-bit banding in smooth skies
}`;

// info: size, kind (see build script), phase.
export const POINT_VS=/*glsl*/`
attribute vec3 color,info;varying vec3 vColor;varying float vSoft,vCore;uniform float uPix,uOn,uDark,uTime,uHaze,uMirrored,uOutside;uniform mat4 uToShip;${AIRCRAFT_MIRROR}
void main(){
  vec3 p=position;float g=${f(GROUND)},hidden=0.;
  if(uMirrored>.5){ // where the wet apron shows the lamp to this camera
    float h=max(p.y-g,0.),eye=max(cameraPosition.y-g,.1);p.xz=mix(cameraPosition.xz,p.xz,eye/(eye+h));p.y=g+.06;
    if(uOutside>.5)hidden=meetsAircraft((uToShip*vec4(p,1.)).xyz,mat3(uToShip)*normalize(position-p));
  }
  vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;float d=length(v.xyz),k=info.y,on=uOn,t=fract(uTime*.72+info.z);
  float wand=step(6.5,k); // light wands go by the light of the day, as seen from outside, and fog does not blow them up
  if(k>6.5)on=uDark;
  else if(k>.5&&k<1.5)on=max(uOn,.75);
  else if(k>1.5&&k<2.5)on=max(uOn,.55)*smoothstep(.80,.88,t)*(1.-smoothstep(.93,1.,t))*2.2;
  else if(k>3.5&&k<4.5)on=uOn*step(.94,fract(uTime*2.-info.z*.5))*2.5;
  else if(k>5.5)on=uOn*smoothstep(.10,.0,abs(fract(uTime*.125+info.z)-.5))*2.6;
  float halo=k>4.5&&k<5.5?1.:wand;vSoft=halo;
  float px=info.x*uPix*(1.05+150./(d+60.))*(1.+uHaze*(1.-wand)*(1.2+halo)),fade=clamp(1250./(d+260.),.22,1.7);vCore=mix(.16,.02,halo);
  // A lamp is a dazzling point with a glow: the point stays as small as it is, the glow grows with how strong the lamp is and hardly shrinks with the distance.
  if(k<1.5||k>3.5&&k<5.5){
    float glow=info.x*uPix*(halo>.5?5.+900./(d+90.):8.+300./(d+45.))*(1.+uHaze*mix(1.1,.45,halo)),point=max(1.5,px*.55);
    fade=clamp(1500./(d+400.),.5,1.7);vCore=min(.25,point*point/(glow*glow)*mix(.25,.14,halo));px=glow;vSoft=1.;
  }else if(position.y<${f(GROUND+1.5)}){float among=smoothstep(60.,200.,length(cameraPosition.xz));px*=1.+.9*among;on*=1.+.6*among;} // from among them more than specks
  vColor=color*(on*exp(-d*uHaze*.0011)*fade);gl_PointSize=clamp(px,1.6,64.)*(uMirrored>.5?1.5:1.);if(on<.01||hidden>.5)gl_Position=vec4(2.,2.,2.,1.);
}`;
export const POINT_FS=/*glsl*/`precision mediump float;varying vec3 vColor;varying float vSoft,vCore;uniform highp float uMirrored;
void main(){vec2 p=gl_PointCoord*2.-1.;if(uMirrored>.5)p.x*=3.2;float r=dot(p,p);if(r>1.)discard;float q=1.-r,g=vSoft>.5?q*q*vCore/(vCore+r)*3.6:q*q*q*.55+(1.-smoothstep(0.,vCore,r))*1.25;gl_FragColor=vec4(vColor*g*(uMirrored>.5?.30:1.),1.);}`;

export const RAIN_VS=/*glsl*/`${SCENERY_PARS}${SHIP_LIGHT}
varying vec2 vUv;varying vec3 vCol;void main(){vUv=uv;vCol=skyAt(normalize(vec3(position.x,3.,position.z)))+uLamp*vec3(.05,.045,.036)+shipLight(position+cameraPosition,vec3(0.))*.12;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`;
export const RAIN_FS=/*glsl*/`${SCENERY_PARS}
varying vec2 vUv;varying vec3 vCol;uniform sampler2D uStreaks;uniform float uTime,uRain;
void main(){
  float a=texture2D(uStreaks,vec2(vUv.x*9.+vUv.y*.10,vUv.y*1.5+uTime*2.6)).r*.34,b=texture2D(uStreaks,vec2(vUv.x*17.+.37+vUv.y*.16,vUv.y*3.+uTime*3.3)).r*.22;
  gl_FragColor=vec4(vCol*1.35,1.);${FINISH}
  gl_FragColor.a=(a+b)*uRain;
}`;
export const SPLASH_VS=/*glsl*/`
attribute vec2 seed;varying float vT;uniform float uTime,uPix,uAway;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){float t=uTime*2.3+seed.x*9.,k=floor(t);vT=fract(t);vec2 r=vec2(h(seed+k),h(seed.yx+k*1.7));
  float d=11.+46.*r.x*r.x,a=(r.y-.62)*2.5;vec3 p=vec3(-cos(a)*d,${f(GROUND+.03)},-sin(a)*d);
  if(uAway>.5)p.xz=cameraPosition.xz+mod(r*917.-cameraPosition.xz,70.)-35.; // on the ground around the eye, wherever that is; a ring stays where it is
  vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=uPix*(70.+190.*vT)/max(-v.z,1.);}`;
export const SPLASH_FS=/*glsl*/`${SCENERY_PARS}
varying float vT;void main(){vec2 p=gl_PointCoord*2.-1.;p.y*=3.4;float r=length(p),ring=(1.-smoothstep(0.,.22,abs(r-.75)))*(1.-vT);if(ring<.02)discard;gl_FragColor=vec4(uOverCol*uOver*1.3+uLamp*.10,1.);${FINISH} gl_FragColor.a=ring*.55;}`;
// Rain on the glass. Drawn with the outside view but pinned to its near plane, so cockpit parts always cover it.
export const PANE_VS=/*glsl*/`${SCENERY_PARS}
varying vec2 vUv;varying vec3 vDir;
uniform mat4 uShipView;uniform mat3 uShipTurn;uniform vec3 uShipEye; // the glass belongs to the aircraft: seen in its frame, which is also exact far from the origin
void main(){vUv=uv;vDir=uShipTurn*(position-uShipEye);vec4 p=projectionMatrix*uShipView*vec4(position,1.);p.z=-p.w*.9995;gl_Position=p;}`;
export const PANE_FS=/*glsl*/`${SCENERY_PARS}
varying vec2 vUv;varying vec3 vDir;uniform sampler2D uDrops;uniform float uTime,uBlown; // vUv: metres on the glass
float h1(float p){return fract(sin(p*91.7+3.1)*4758.5453);}
/** How much of a point is covered by something round that is r wide, as d from its middle; what is smaller than a point fades. */
float cover(float d,float r,float px){return clamp((r-d)/px+.5,0.,1.)*min(1.,2.*r/px);}
/** Now and then a drop runs down, by fits and starts. The thread behind it soon falls to beads, which stay where they are. xy as in the picture of the drops, z water, w how much of a thread it is. */
vec4 runner(vec2 g,float px){
  const float WIDE=.043,LONG=.34;
  float x=(g.x+g.y*.10)/WIDE,i=floor(x),own=h1(i),t=uTime*(.08+.09*own)+own*9.;
  float s=g.y/LONG+t+.045*sin(t*31.),n=floor(s),one=h1(i*1.7+n*5.3);if(one<.25)return vec4(0.);
  float up=(fract(s)-.06)*LONG,r=mix(${f(D.RUNNER.least)},${f(D.RUNNER.most)},h1(one*7.)),wave=.0016*sin(g.y*47.+own*40.)+.0008*sin(g.y*113.+own*9.);
  float side=(x-i-.5-.5*(h1(one*3.)-.5))*WIDE+wave,behind=up/r;
  vec2 q=vec2(side/mix(1.,.45,clamp(behind*.4,0.,1.)),behind>0.?up*.42:up);
  float head=cover(length(q),r,px);vec4 a=vec4(clamp(q/r,-1.,1.),head,0.);
  float along=up/(${f(D.RUNNER.longest)}*(.45+.55*h1(one*11.)));if(up<0.||along>1.)return a;
  float k=g.y*105.+own*17.,m=floor(k),pick=h1(m+i*3.1),b=${f(D.RUNNER.bead)}*(.45+.75*pick);vec2 e=vec2(side,(fract(k)-.5-.3*(pick-.5))/105.);
  float bead=cover(length(e),b,px)*step(.25,pick)*(1.-along*along),thread=cover(abs(side),${f(D.RUNNER.thread)},px)*smoothstep(.42,.05,along);
  float w=max(bead,thread);return w>head?vec4(bead>thread?clamp(e/b,-1.,1.):vec2(clamp(side/${f(D.RUNNER.thread)},-1.,1.),0.),w,bead>thread?.35:1.):a;
}
void main(){
  float px=max(length(dFdx(vUv)),length(dFdy(vUv)))*.8;vec2 at=vUv*${f(1/D.TILE)};
  vec4 a=texture2D(uDrops,at,-.8);float life=fract(a.b*7.13+h1(dot(floor(at),vec2(1.,7.)))+uTime*.021),lies=a.a*smoothstep(0.,.03,life)*(1.-smoothstep(.62,.66,life));
  vec4 b=runner(vUv,px);float m=max(lies,b.z)*(1.-uBlown);if(m<.03)discard;
  bool runs=b.z>lies;vec2 n=runs?b.xy:a.rg*2.-1.;float thread=runs?b.w:0.,r=min(length(n),1.);
  // Drops invert the scene: bright sky low in the drop, dark ground at its top edge. A thread only gathers light.
  vec3 d=normalize(vDir),s=skyAt(normalize(vec3(d.x+n.x*.3,.12+.55*max(-n.y,0.),d.z)));
  vec3 c=mix(s*1.22,uAmb*.16+uLamp*vec3(.075,.062,.045),smoothstep(-.25,.95,n.y))+(s*.9+uLamp*vec3(.05,.045,.036))*pow(max(dot(normalize(vec3(n,.8)),vec3(-.38,-.525,.76)),0.),22.);
  c=mix(c,s*(1.27+.3*n.x)+uLamp*vec3(.05,.043,.033),thread);
  gl_FragColor=vec4(c,1.);${FINISH} gl_FragColor.a=m*mix(.55+.35*r*r,.62,thread)*(1.-.55*uLamp);
}`;
