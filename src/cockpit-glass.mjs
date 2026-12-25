// SPDX-License-Identifier: GPL-2.0-only
// The flight deck windows from outside: what the glass mirrors and what shows through it. All of it happens in the
// shader of the panes: no further triangle, picture or pass. The flight deck behind is a handful of simple shapes with
// the places and sizes of the real model (cockpit-glass-logic.mjs); it is dark, as by day only the windows light it.
import * as THREE from "three";
import {MIRROR} from "./environment-mirror.mjs";
import {CORNERS,INSIDE,PANES,panesOf,deckLights} from "./cockpit-glass-logic.mjs";

const f=x=>x.toFixed(4),v3=a=>`vec3(${a.map(f).join()})`;
const {planes,shield,panel,screens,seats}=INSIDE;
// Colours of the flight deck and what the glass does to light: 示意.
const WALL=[.30,.30,.28],SHIELD=[.030,.031,.034],PANEL=[.13,.16,.19],SEAT=[.10,.14,.20];
/** Share of the light that comes through; that mirrored head-on, both faces and the heating film together; width of the dark seal in metres. */
const THROUGH=[.70,.74,.72],HEAD_ON=.15,SEAL=.014;
/** How much the panes bulge, as 1/radius in 1/m: nearly flat in front, a little rounder at the sides. */
const BULGE=[.05,.13,.13];

const PARS=/*glsl*/`${MIRROR}
uniform mat4 uToShip;uniform vec4 paneEdges[${PANES*CORNERS}],panePlanes[${PANES}];uniform vec3 paneMiddles[${PANES}],deckFlood,deckScreens;uniform int deckRays;
// Everything below is in the frame of the aircraft; only sky and ground are asked for in that of the scene.
vec3 shipSun;vec3 around(vec3 d){return mirrored(d*mat3(uToShip),groundColor);}
/** Metres from the edge of pane i, inside it; q has z>=0. */
float inPane(int i,vec3 q){float e=9.;for(int k=0;k<${CORNERS};k++)e=min(e,dot(paneEdges[i*${CORNERS}+k],vec4(q,1.)));return e;}
/** The same for the pane that is nearest. The planes of the two at the side are a few centimetres apart at most. */
float inGlass(vec3 q,out int pane){
  float best=-9.;pane=0;
  for(int i=0;i<${PANES};i++){float e=inPane(i,q)-2.*max(abs(dot(panePlanes[i].xyz,q)-panePlanes[i].w)-.05,0.);if(e>best){best=e;pane=i;}}
  return best;
}
/** Way from p to where the ray d leaves the flight deck; side: it meets the plane of a pane there. */
float wayOut(vec3 p,vec3 d,out bool side,out vec3 wall){
  float t=9.;side=false;wall=vec3(0.,1.,0.);
  for(int i=0;i<${PANES*2};i++){
    vec4 w=panePlanes[i%${PANES}];if(i>=${PANES})w.z=-w.z;
    float k=dot(w.xyz,d),s=(w.w-dot(w.xyz,p))/k;if(k>1e-4&&s>.01&&s<t){t=s;side=true;wall=-w.xyz;}
  }
  ${planes.map(([n,d])=>`{float k=dot(${v3(n)},d),s=(${f(d)}-dot(${v3(n)},p))/k;if(k>1e-4&&s>0.&&s<t){t=s;side=false;wall=-${v3(n)};}}`).join("\n  ")}
  return t;
}
/** 1 where the ray d from p leaves through glass, 0 where a wall or a frame is in the way. */
float openTo(vec3 p,vec3 d){bool side;int i;vec3 n;float t=wayOut(p,d,side,n);if(!side)return 0.;p+=d*t;p.z=abs(p.z);return smoothstep(0.,.02,inGlass(p,i));}
/** A cushion: a box whose corners an ellipsoid cuts off. Way to it, or -1. */
float cushion(vec3 p,vec3 d,vec3 at,vec3 half_,out vec3 n){
  vec3 o=p-at,k=1./d,a=-o*k,b=abs(k)*half_,near=a-b,far=a+b;n=vec3(0.);
  float from=max(max(near.x,near.y),near.z),to=min(min(far.x,far.y),far.z);if(from>=to||from<0.)return -1.;
  vec3 r=half_*1.27,q=o/r,w=d/r;float u=dot(w,w),v=dot(q,w),x=v*v-u*(dot(q,q)-1.);if(x<=0.)return -1.;
  x=sqrt(x);float into=(-v-x)/u;from=max(from,into);
  if(from>=min(to,(x-v)/u))return -1.;
  n=normalize((q+w*from)/r);return from; // round also where the box is flat: no edge between the two
}
/** What is seen from p, on the inner face of a pane, in the direction d. */
vec3 flightDeck(vec3 p,vec3 d,vec3 dome){
  bool side;int pane;vec3 n,m;float t=wayOut(p,d,side,n);vec3 colour=${v3(WALL)},glow=vec3(0.);bool walls=true;
  // Where the glass reaches below the top of the glareshield, that is right behind it.
  float over_=${f(shield.from)}+${f(shield.rise)}*p.x-p.y,s=p.x<${f(shield.end)}&&over_>0.?0.:over_/(d.y-${f(shield.rise)}*d.x);
  if(s>=0.&&s<t&&p.x+d.x*s<${f(shield.end)}){t=s;n=normalize(vec3(-${f(shield.rise)},1.,0.));colour=${v3(SHIELD)};walls=false;}
  s=(${f(panel)}-p.x)/d.x;
  if(d.x<0.&&s>0.&&s<t&&p.y+d.y*s<${f(shield.from+shield.rise*panel)}){ // over the glareshield one sees out of the windows on the other side
    t=s;n=vec3(1.,0.,0.);colour=${v3(PANEL)};walls=false;vec2 q=p.yz+d.yz*s;
    float e=min(min(abs(abs(q.y)-${f(screens.z[0])}),abs(abs(q.y)-${f(screens.z[1])})),abs(q.y-(${f(screens.z[2])})));
    float on=smoothstep(${f(screens.half)},${f(screens.half-.01)},max(e,abs(q.x-${f(screens.y)})));colour=mix(colour,vec3(.02),on);
    // The outer two show sky above ground, the others little on black.
    float outer=step(${f((screens.z[0]+screens.z[1])/2)},abs(q.y));glow=deckScreens*on*mix(vec3(.10,.20,.16),mix(vec3(.9,.42,.12),vec3(.45,1.,1.5),smoothstep(-.004,.004,q.x-${f(screens.y)})),outer);
  }
  ${seats.map(([at,half])=>[1,-1].map(side=>
    `s=cushion(p,d,${v3([at[0],at[1],at[2]*side])},${v3(half)},m);if(s>0.&&s<t){t=s;n=m;colour=${v3(SEAT)};walls=false;}`).join("\n  ")).join("\n  ")}
  vec3 at=p+d*t;
  if(walls&&!side&&abs(at.z)<${f(INSIDE.middle)})colour*=n.x<0.?(at.y<${f(INSIDE.door)}?.70:1.):n.y<0.?.35:1.; // the door in the rear wall, the overhead panel
  // Daylight comes in through the windows only: most of it reaches the top of the glareshield, little the floor.
  float high=smoothstep(-.35,.75,at.y),ahead=smoothstep(1.2,-.6,at.x);
  vec3 lit=(skyColor+groundColor*.35+lampColor*.45)*((.05+.24*high)*(.35+.65*ahead)*(.6+.4*n.y)*(1.+1.4*ahead*max(n.y,0.)));
  float sun=max(dot(n,shipSun),0.);if(sun>0.&&sunColor.g>.001)sun*=openTo(at+n*.004,shipSun);
  lit+=sunColor*(sun*.7+.018*high*smoothstep(0.,.35,sunDirection.y));
  // The dome light hangs from the ceiling between the seats, the floodlights shine on the panels from under the glareshield.
  vec3 l=vec3(.45,1.15,0.)-at;float far=dot(l,l);lit+=dome*(.25+.75*max(dot(n,l)*inversesqrt(far),0.))/(.45+far);
  l=vec3(${f(panel+.05)},.25,0.)-at;l.z-=clamp(l.z,-.6,.6);far=dot(l,l);
  float near=max(dot(n,l)*inversesqrt(far),0.)*.10/(.12+far);
  // With nothing but the displays on there is a faint glimmer: cold green from the panel, amber from the overhead panel. That tells it from a dark aircraft.
  lit+=deckFlood*near+deckScreens*mix(vec3(.24,1.,.66),vec3(.86,.62,.22),smoothstep(.3,1.15,at.y+at.x*.2))*(near*1.4+.07);
  vec3 c=colour*lit+glow;
  // The windows of the other side: daylight shines through both.
  if(walls&&side){vec3 q=at;q.z=abs(q.z);c=mix(c*.35,around(d)*${v3(THROUGH)},smoothstep(0.,.02,inGlass(q,pane)));}
  return c;
}
const vec2 RAYS[4]=vec2[4](vec2(-.125,-.375),vec2(.125,.375),vec2(.375,-.125),vec2(-.375,.125));
float drop(vec2 p,float size,float share,out vec2 lean){ // rain that stays on the glass: one drop in some cells of a grid
  vec2 cell=floor(p/size),x=fract(p/size)-.5;vec3 r=fract(sin(vec3(dot(cell,vec2(127.1,311.7)),dot(cell,vec2(269.5,183.3)),dot(cell,vec2(419.2,371.9))))*43758.5);
  x-=(r.xy-.5)*.5;float wide=.12+.22*r.z*r.z;lean=x/wide;x=fract(r.zx*17.3);
  return x.x<share?smoothstep(1.,.75,length(lean)):0.;
}
vec3 cockpitGlass(vec3 p,vec3 v,float sunlit,float lamplit,vec3 dome){
  vec3 eye=(uToShip*vec4(cameraPosition,1.)).xyz;p=(uToShip*vec4(p,1.)).xyz;v=mat3(uToShip)*v;shipSun=mat3(uToShip)*sunDirection;
  vec3 px=dFdx(p),py=dFdy(p);float side=p.z<0.?-1.:1.;vec3 q=vec3(p.xy,p.z*side),m;int pane;float inside=inGlass(q,pane);
  vec3 flat_=panePlanes[pane].xyz,away=q-paneMiddles[pane];float pixel=max(length(px),length(py));
  float glass=smoothstep(0.,max(pixel,.002),inside-${f(SEAL)});
  m=normalize(flat_+away*(pane==0?${f(BULGE[0])}:${f(BULGE[1])}));
  if(wet>.5&&pixel<.006){
    vec3 along=normalize(vec3(-flat_.z,0.,flat_.x)),rise=cross(along,flat_);vec2 at=vec2(dot(q,along),dot(q,rise)),a,b;
    float small=drop(at,.009,.7,a)*smoothstep(.003,.001,pixel),large=drop(at*vec2(1.,.8)+.37,.026,.5,b)*smoothstep(.006,.003,pixel);
    vec2 lean=large>.0?b*large:a*small;m=normalize(m+(along*lean.x+rise*lean.y)*.36);
  }
  m.z*=side;float nv=clamp(dot(m,v),0.,1.),share=${f(HEAD_ON)}+${f(1-HEAD_ON)}*pow(1.-nv,5.);
  skyBlur=max(log2(pixel*(1./length(eye-p)+${f(2*BULGE[1])})*650.),0.); // 2048 pixels of the picture for 180 degrees of sky
  vec3 r=reflect(-v,m),c=around(r)*share;
  if(glass>0.){
    // With a light on, seats and glareshield stand out against the walls: several rays through each pixel smooth their edges.
    vec3 seen=vec3(0.);float light=max(max(dome.g,deckFlood.g),deckScreens.g);
    if(deckRays>1&&light>.25*skyColor.g){
      for(int i=0;i<deckRays;i++){vec3 at=p+px*RAYS[i].x+py*RAYS[i].y;seen+=flightDeck(at,normalize(at-eye),dome);}
      seen/=float(deckRays);
    }
    else seen=flightDeck(p,-v,dome);
    c+=seen*${v3(THROUGH)}*((1.-share)*glass);
  }
  c+=vec3(.010)*(skyColor+lampColor*.3)*(1.-glass); // the seal is matt black
  return c+share*(sunColor*(highlight(m,v,shipSun,.075)*sunlit)+lampColor*(highlight(m,v,mat3(uToShip)*lampDirection,.13)*lamplit*.5));
}`;

/** Rays through a pixel while a light is on in the flight deck, for each step of the picture quality; at most as many as RAYS above. */
const RAYS={low:1,medium:2,high:4};

/** The panes of the glass that have this lamp number are drawn as flight deck windows, see createOutsideMaterial(). toShip: matrix from the scene to the frame of the aircraft, followed as it changes. */
export function createCockpitGlass({mirror,toShip=new THREE.Matrix4(),lamp,tier}){
  const list=(n,T)=>Array.from({length:n},()=>new T()),lights={},shown={};
  const uniforms={...mirror,uToShip:{value:toShip},paneEdges:{value:list(PANES*CORNERS,THREE.Vector4)},panePlanes:{value:list(PANES,THREE.Vector4)},paneMiddles:{value:list(PANES,THREE.Vector3)},
    deckFlood:{value:new THREE.Vector3()},deckScreens:{value:new THREE.Vector3()},deckRays:{value:RAYS[tier]||1}};
  let stale=false;
  return {
    /** For the option `special` of createOutsideMaterial(). */
    special:{uniforms,pars:PARS,colour:`if(vLamp==${lamp})c=cockpitGlass(vWorld,v,sunlit,lamplit,lamps[${lamp-1}]);`},
    /** corners: of the triangles of the glass, see panesOf(). */
    setPanes(corners){
      panesOf(corners).forEach(({normal,distance,middle,edges},i)=>{
        uniforms.panePlanes.value[i].set(...normal,distance);uniforms.paneMiddles.value[i].set(...middle);
        edges.forEach((e,k)=>uniforms.paneEdges.value[i*CORNERS+k].set(...e));
      });
    },
    setTier(id){uniforms.deckRays.value=RAYS[id]||1;},
    setState(state){deckLights(state,lights);if(lights.flood!==shown.flood||lights.screens!==shown.screens){Object.assign(shown,lights);stale=true;}},
    /** strength: how bright lamps are beside daylight. */
    relight(strength){uniforms.deckFlood.value.set(1,.86,.68).multiplyScalar(7*shown.flood*strength);uniforms.deckScreens.value.setScalar(1.8*shown.screens*strength);stale=false;},
    get stale(){return stale;}
  };
}
