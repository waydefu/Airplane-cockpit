// SPDX-License-Identifier: GPL-2.0-only
// From the upstream model to the triangles this project shows: which objects, the gear pressed down by the weight of the
// aircraft, what can never be seen, and what each surface is made of.
import path from "node:path";
import {FLAPS_FULL,SLATS_FULL,partOfObject,placesOf} from "../../src/aircraft-parts.mjs";
import {STRUTS,linksOf} from "../../src/aircraft-gear.mjs";
import {add,moved,turnedAbout} from "../../src/aircraft-linkage-logic.mjs";
import {parkedAirframe,travelTo} from "../../src/aircraft-moves-logic.mjs";
import {DOOR_IDS} from "../../src/doors-logic.mjs";
import {SPOILERS} from "../../src/flight-controls-logic.mjs";
import {buildBvh,trace} from "../raytrace.mjs";
import {LAMP} from "../../src/aircraft-lamps.mjs";
import {readAc3d,triangulate} from "./ac3d.mjs";
import {DISC,FAN,deepInEngine,guideVanes,isVane} from "./engine.mjs";
import {fit} from "../../src/aircraft-fit.mjs";
import {windowFrames,wipers} from "./nose.mjs";
import {roundOff} from "./round.mjs";
import {roundTyres,splitSlats} from "./parts.mjs";

// Other engine and wing tip options, the clear covers in front of the wing tip lamps, the ram air turbine (stowed on the ground), a sample container, small stickers
// (painted into the skin instead, see livery.mjs) and loose helper objects.
const LEFT_OUT=/^(WingtipFence|navglass(?:\.sharklet)?|Rat|RatSpinner|ULD45|FlapMechanismL|FlapL2\.001|NurbsPath\.004|EngineLEAPR\.003)$|Placards$/;
export const PLACARDS=/Placards$/;

// ---------------------------------------------------------------- landing gear

/** Upstream models the struts without weight on them; the table in src/aircraft-gear.mjs says how far they give way. */
function pressDown(objects){
  const byName=new Map(objects.map(o=>[o.name,o])),apply=(name,f)=>{const o=byName.get(name);if(o)o.verts=o.verts.map(f);};
  for(const {shift,slide,links} of STRUTS){
    for(const name of slide)apply(name,p=>add(p,shift));
    for(const link of links){
      const folded=linksOf(link)(shift);
      [["1",folded.upper,link.points[0]],["2",folded.lower,link.points[1]]].forEach(([n,pose,hinge])=>apply(link.id+n,p=>add(turnedAbout(p,hinge,pose.axis,pose.angle),pose.shift)));
    }
  }
}

/**
 * The upstream objects with the gear pressed down; with fitted they also get the published dimensions, tyres of the right
 * size and five slats on each side.
 */
export function loadObjects(folder,{fitted=true}={}){
  let all=["A320-216.ac","CFMLEAP1A.ac"].flatMap(f=>readAc3d(path.join(folder,f)));
  pressDown(all);
  if(!fitted)return all;
  roundTyres(all);all=splitSlats(all);
  for(const o of all)o.verts=o.verts.map(p=>fit(o.name,p));
  return all;
}
/** Everything of the source that is used: {triangles, placards}. `folder` holds the two AC3D files. */
export function loadModel(folder,Earcut){
  const all=loadObjects(folder),plain=triangulate(all.filter(o=>!LEFT_OUT.test(o.name)&&!/^WindshildWiper/.test(o.name)),Earcut);
  const glass=plain.filter(t=>t.object==="Windsheild"),front=plain.filter(t=>t.object==="Fuselage"&&t.corners.some(c=>c.p[0]<2)),frames=windowFrames(glass,front);
  return {
    triangles:[...plain,...guideVanes(),...frames,...wipers([...glass,...front,...frames])],
    placards:triangulate(all.filter(o=>PLACARDS.test(o.name)&&!LEFT_OUT.test(o.name.replace(".Placards",""))),Earcut)
  };
}

/** Cuts the edges of tyres, engine inlets, cowls and nozzles until they look round from three metres. */
export function makeRound(triangles){
  const axes=[];
  for(const [name,from] of [["MLGWheelsL",.2],["MLGWheelsR",.2],["NLGWheels",.17]]){
    const p=triangles.filter(t=>t.object===name).flatMap(t=>t.corners.map(c=>c.p)),middle=[0,1,2].map(k=>{const v=p.map(q=>q[k]);return (v.reduce((a,b)=>Math.min(a,b))+v.reduce((a,b)=>Math.max(a,b)))/2;});
    axes.push({test:t=>t.object===name,at:middle,direction:[0,0,1],profile:true,from});
  }
  for(const side of [1,-1]){
    const at=[FAN[0],FAN[1],FAN[2]*side],own=t=>t.corners[0].p[2]*side>0;
    axes.push({test:t=>/^IntakeLEAP/.test(t.object)&&own(t),at,direction:[1,0,0],profile:true});
    axes.push({test:t=>/^(EngineLEAP|Reverser).*\.Inner$/.test(t.object)&&own(t),at,direction:[1,0,0],from:.47}); // the nozzle lip (.48), not what lies deep inside
    axes.push({test:t=>/^(EngineLEAP|Reverser|Exhaust)/.test(t.object)&&!/\.Inner$/.test(t.object)&&own(t),at,direction:[1,0,0],from:.1});
  }
  const left=new Set(triangles),out=[];
  for(const axis of axes){const list=triangles.filter(axis.test);for(const t of list)left.delete(t);out.push(...roundOff(list,axis));}
  return [...left,...out];
}

// ---------------------------------------------------------------- poses

const doors=open=>Object.fromEntries(DOOR_IDS.map(id=>[id,open]));
const pose=change=>({
  slats:0,flaps:0,spoilers:SPOILERS.map(()=>0),aileronDroop:0,elevatorDroop:0,apuMaster:false,externalConnected:false,
  doors:doors(0),exteriorLights:{landing:[0,0]},airframe:parkedAirframe(),...change
});
const CLOSED=pose(),OPEN=pose({
  slats:SLATS_FULL,flaps:FLAPS_FULL,spoilers:SPOILERS.map(panel=>panel.speedBrake),apuMaster:true,externalConnected:true,
  doors:doors(1),exteriorLights:{landing:[1,1]}
});
const travel=(...moves)=>moves.reduce((s,[id,share])=>travelTo(s,id,share),pose());
/** What only a moving aircraft shows: gear half way with its doors open, reversers and all spoilers fully open. */
const MOVED=travel(["compression",0],["gear",.5],["reverser",1],["spoilers",1],["flaps",1],["slats",1]);
/** Pictures without a state while the light is baked: the blurred discs are in front, where they are when needed. */
export const MOTION={fan:[0,0],disc:[0,0],blur:[1,1],wiper:[0,0],wheel:[0,0,0]};
/** The poses the light bake looks at: everything closed, everything open, what opens on the way only, and the gear up. */
export const POSES={closed:CLOSED,open:OPEN,moved:MOVED,up:travel(["compression",0],["gear",0])};
/** Doors that hang on a leg, outer and inner side: open on the parked aircraft, flush with the skin once the gear is up. */
const HANGING=/^(MLGWingDoor[LR][12]|NLGAftDoor[LR])(\.Inner)?$/;
/** Parked, but with these doors shut: how bright the skin around them is when the gear is up. */
export const flush=object=>placement(object,HANGING.test(object)?POSES.up:CLOSED);
/** Skin that surrounds those doors. Only there the light of the shut doors counts, see bake-aircraft.mjs. */
export const besideDoors=object=>/^(Fuselage|Wings|MLGGearDoor[LR]|NLGForewardDoor[LR])$/.test(object);
/** The gear a hanging door belongs to, for its outer skin: 0 nose, 1 left, 2 right. Otherwise -1. */
export const gearOfDoor=object=>HANGING.test(object)&&!object.endsWith(".Inner")?object.startsWith("NLG")?0:object[11]==="L"?1:2:-1;
/** Further places on the way: a surface that shows in none of all these is left out. */
const UNDERWAY=[
  ...[0,.1,.2,.3,.65,.9].map(k=>travel(["compression",0],["gear",k])),
  ...["stabiliser","elevator","aileron","rudder"].flatMap(id=>[0,1].map(k=>travel([id,k]))),travel(["spoilers",.4]),travel(["reverser",.4])
];
const places=new Map();
/** Function that moves a point (w=1) or direction (w=0) of an object into a pose, null if it stays. */
export function placement(object,state){
  const part=partOfObject(object);if(!part)return null;
  if(!places.has(state))places.set(state,placesOf(state,MOTION));
  const m=places.get(state).get(part.id);
  return m.every((x,i)=>x===(i%5?0:1))?null:(p,w)=>moved(m,p,w);
}
/** state: a state of the simulator, or a function that gives the placement of an object. */
export function posedBvh(triangles,state){
  const corners=new Float32Array(triangles.length*9),moves=new Map();
  triangles.forEach((t,i)=>{
    if(!moves.has(t.object))moves.set(t.object,typeof state==="function"?state(t.object):placement(t.object,state));
    // The disc that replaces turning fan blades must not cover them.
    if(partOfObject(t.object)?.disc){corners.fill(1e4,i*9,i*9+9);return;}
    const move=moves.get(t.object);
    t.corners.forEach((c,k)=>corners.set(move?move(c.p,1):c.p,i*9+k*3));
  });
  return buildBvh(corners);
}

// ---------------------------------------------------------------- hidden surfaces

const radical=(i,base)=>{let f=1,r=0;while(i){f/=base;r+=f*(i%base);i=Math.floor(i/base);}return r;};
/** Direction i of n around a normal, denser towards the normal. */
export function aroundNormal(n,u,v,out){
  const r=Math.sqrt(u),phi=v*2*Math.PI,lx=r*Math.cos(phi),ly=r*Math.sin(phi),lz=Math.sqrt(Math.max(0,1-u));
  const sign=n[2]>=0?1:-1,a=-1/(sign+n[2]),b=n[0]*n[1]*a;
  out[0]=lx*(1+sign*n[0]*n[0]*a)+ly*b+lz*n[0];
  out[1]=lx*sign*b+ly*(sign+n[1]*n[1]*a)+lz*n[1];
  out[2]=-lx*sign*n[0]-ly*n[1]+lz*n[2];
  return out;
}
const SPOTS=[[1/3,1/3,1/3],[.8,.1,.1],[.1,.8,.1],[.1,.1,.8]],RAYS=48,BEYOND=60,SLIT=4;
/**
 * Drops triangles from which no ray gets away in any pose. Those that show on the way only are marked `rare`; what shows
 * there through a slit alone is left out.
 * What lies deep in an engine stays: a few directions between the blades lead there, and random rays miss them. So do
 * the ends of the slats, which face each other over a gap of a centimetre, and the small shapes at the windows.
 */
export function dropHidden(triangles){
  const seen=Uint8Array.from(triangles,t=>deepInEngine(t.object)||t.object==="WindowFrames"||/^(Slat.[2-5]|WindshildWiper)/.test(t.object)?1:0),hit={},d=[0,0,0];
  for(const state of [CLOSED,OPEN,MOVED,...UNDERWAY]){
    const bvh=posedBvh(triangles,state),moves=new Map(),parked=state===CLOSED||state===OPEN,enough=parked?1:SLIT;
    triangles.forEach((t,i)=>{
      if(seen[i])return;
      if(!moves.has(t.object))moves.set(t.object,placement(t.object,state));
      const move=moves.get(t.object),q=t.corners.map(c=>move?move(c.p,1):c.p);
      const e=[0,1,2].map(k=>q[1][k]-q[0][k]),f=[0,1,2].map(k=>q[2][k]-q[0][k]);
      let n=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]];const l=Math.hypot(...n);n=n.map(x=>x/l);
      let away=0;
      for(const [spot,w] of SPOTS.entries()){
        const o=[0,1,2].map(k=>q[0][k]*w[0]+q[1][k]*w[1]+q[2][k]*w[2]+n[k]*.001);
        for(let r=0;r<RAYS;r++){
          aroundNormal(n,(r+.5)/RAYS,(radical(r,2)+spot*.23)%1,d);
          if(!trace(bvh,o[0],o[1],o[2],d[0],d[1],d[2],BEYOND,hit)&&++away>=enough){seen[i]=1;if(!parked)t.rare=true;return;}
        }
      }
    });
  }
  return triangles.filter((_,i)=>seen[i]);
}

// ---------------------------------------------------------------- surfaces

/** Lens of a lamp on the nose gear: the forward faces around the places the upstream lights have. */
const NOSE_LENSES=[["nose",[2.962,-2.212,.185],.13],["nose",[3.013,-2.193,-.204],.13],["turnoff",[2.971,-2.744,.21],.1],["turnoff",[2.971,-2.744,-.21],.1]]
  .map(([name,at,reach])=>[name,fit("NLGFitting",at),reach]);
function lampOf(t){
  const material=t.colour.material,[p]=[0,1,2].map(k=>t.corners[k].p),n=t.corners[0].n;
  if(t.object==="CabinWindows")return LAMP.cabin;
  if(t.object==="Windsheild")return LAMP.cockpit;
  if(material==="glass.red")return t.object==="Fuselage"?(p[1]>0?LAMP.beaconTop:LAMP.beaconBottom):LAMP.navRed;
  if(material==="glass.green")return LAMP.navGreen;
  if(material==="glass.white")return LAMP.strobe;
  if(/^LightWing/.test(t.object))return placement(t.object,POSES.open)(n,0)[0]<-.8?t.object.endsWith("L")?LAMP.landingLeft:LAMP.landingRight:0;
  if(t.object==="NLGFitting"&&n[0]<-.8)for(const [name,at,reach] of NOSE_LENSES)if(Math.hypot(...p.map((x,k)=>x-at[k]))<reach)return LAMP[name];
  return 0;
}
/** Roughness, metalness, lamp number and occlusion of a triangle, four bytes. Occlusion comes from the picture. */
export function surfaceOf(t){
  const name=t.object,make=(rough,metal)=>[Math.round(rough*255),Math.round(metal*255),lampOf(t),255];
  if(name==="CabinWindows"||name==="Windsheild")return make(.05,0);
  if(/^glass/.test(t.colour.material))return make(.15,0);
  if(t.colour.finish)return make(...t.colour.finish);
  if(/^Intake/.test(name))return make(.22,.95); // polished inlet lip
  if(/^Exhaust/.test(name))return make(.42,.85);
  if(partOfObject(name)?.disc)return make(DISC.roughness,DISC.metalness);
  if(/^Fan/.test(name)||isVane(name))return make(.35,.35);
  if(t.texture==="LandingGears.png")return /Wheels/.test(name)?make(.75,.1):make(.45,.25);
  if(t.texture==="Static-Elements.png"||/\.Inner$/.test(name))return make(.7,.1);
  if(/^Slat/.test(name))return make(.34,.55); // bare metal noses
  if(!t.texture)return make(.4,.6);
  return make(.33,0); // gloss paint
}

/** The fuselage is cut at these x, so that its long pieces fit on a sheet and leave little space unused. */
export const FUSELAGE_CUTS=[4.6,11,20.5,28.5];
/** Size of a texel in millimetres: small where views come close, large where nobody looks. */
export function texelSize(t){
  if(t.rare)return 30;
  const name=t.object,down=t.corners.reduce((s,c)=>s+c.n[1],0)<-1.2;
  if(t.texture==="Static-Elements.png"||/\.Inner$/.test(name)&&t.texture!=="engine-leap1a.png")return 24;
  if(/^(MLG|NLG|SideStay)/.test(name)&&t.texture==="LandingGears.png")return 7.5;
  if(/^Fan/.test(name))return 7;
  if(isVane(name))return 16;
  if(/^(WindowFrames|WindshildWiper)/.test(name))return 12;
  if(/^(EngineLEAP|Exhaust|Reverser)/.test(name))return /Inner$/.test(name)?30:9;
  if(/^(Pylon|Intake)/.test(name))return 10;
  if(/^(Fuselage|Door|Cargo\d|Rudder)/.test(name))return 10.5;
  if(/^Sharklet/.test(name))return 10;
  if(/^(Hstabs|Elevator)/.test(name))return 15;
  return down?21:13.5;
}
export {partOfObject};
