// SPDX-License-Identifier: GPL-2.0-only
// From the upstream model to the triangles this project shows: which objects, the gear pressed down by the weight of the
// aircraft, what can never be seen, and what each surface is made of.
import path from "node:path";
import {AIRCRAFT_PARTS,FLAPS_FULL,RIVETED,SLATS_FULL,partOfObject,placesOf} from "../../src/aircraft-parts.mjs";
import {STRUTS,linksOf} from "../../src/aircraft-gear.mjs";
import {add,moved,turnedAbout} from "../../src/aircraft-linkage-logic.mjs";
import {parkedAirframe,travelTo} from "../../src/aircraft-moves-logic.mjs";
import {DOOR_IDS} from "../../src/doors-logic.mjs";
import {SPOILERS} from "../../src/flight-controls-logic.mjs";
import {buildBvh,trace} from "../raytrace.mjs";
import {ACCESS_IDS} from "../../src/access-logic.mjs";
import {COWL} from "../../src/access-parts.mjs";
import {LAMP} from "../../src/aircraft-lamps.mjs";
import {readAc3d,triangulate} from "./ac3d.mjs";
import {areaOf,cutAt} from "./atlas.mjs";
import {DISC,FAN,deepInEngine,guideVanes,isLining,isVane} from "./engine.mjs";
import {fit} from "../../src/aircraft-fit.mjs";
import {fairingDistance} from "./fairing.mjs";
import {windowFrames,wipers} from "./nose.mjs";
import {roundOff} from "./round.mjs";
import {roundTyres,splitSlats} from "./parts.mjs";
import {moveAlong} from "./fittings.mjs";
import {gapsAt} from "./openings.mjs";
import {smoothOut} from "./smooth.mjs";
import {strips,wicks} from "./pieces.mjs";
import {lamps} from "./lamps.mjs";
import {bulges} from "./tyres.mjs";
import {RADOME} from "../../src/service-parts.mjs";
import {accessories} from "./accessories.mjs";
import {wellFittings} from "./wells.mjs";
import {mend} from "./mend.mjs";
import {cutHatches} from "./hatches.mjs";
import {cowlSeals,cowlShapes,cutCowls,nacelleRadius} from "./cowls.mjs";

// Other engine and wing tip options, a sample container, small stickers (painted into the skin instead, see livery.mjs), loose
// helper objects, and the second of the two domes on the roof: this aircraft has one, a choice of ours, see docs/REFERENCES.zh-TW.md.
const LEFT_OUT=/^(WingtipFence|navglass|Antenna2|ULD45|FlapMechanismL|FlapL2\.001|NurbsPath\.004|EngineLEAPR\.003)$|Placards$/;
export const PLACARDS=/Placards$/;
/** The clear covers in front of the wing tip lamps. */
const COVERS=/^navglass\.sharklet$/;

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
/** A sticker of the upstream model lies across the front edge of the cowls: it moves back onto them. */
function clearOfCut(t){
  const x=t.corners.map(c=>c.p[0]),low=Math.min(...x);if(!t.object.startsWith("EngineLEAP")||low>=COWL.front||Math.max(...x)<=COWL.front)return t;
  return {...t,corners:t.corners.map(c=>({...c,p:add(c.p,[COWL.front+.025-low,0,0])}))};
}
/** The skin of the body with the doors in it: they share edges, so they are curved together. */
const SKIN=/^(Fuselage|MLGGearDoor[LR]|NLGForewardDoor[LR]|RatDoor[LR]|ApuFlap|GPUServiceDoor|AvionicsVentDoor|OutflowValveDoor\d|Door[LR][14]|Cargo\d)$/;
/** Metres that an edge may be off the curve: little where people stand close and the outline is seen, more on the straight tube. */
const skinError=([x,y])=>x>34.9&&y<1.5?.0008:x<.6?.0022:x>8&&x<20&&y<-.5?.0034:x>31&&y<2?.0028:.0065;
const curved=triangles=>[[SKIN,skinError,p=>p[0]>34.75&&p[1]<1.5],[/^Sharklet/,.0022],[/^(Hstabs|Elevator[LR]|Rudder)$/,.003],[/^Wings$/,.003],[/^Pylon/,.003]]
  .reduce((list,[name,error,rims])=>smoothOut(list,t=>name.test(t.object)&&!/^glass/.test(t.colour.material),error,rims),triangles);
/** The right main wheels are the left ones moved, as upstream but for the order of the faces: so the file can hold them once. */
function sameWheels(triangles){
  const left=triangles.filter(t=>t.object==="MLGWheelsL"),[from,to]=["L","R"].map(s=>partOfObject("MLGWheels"+s).pivot),move=p=>p.map((x,k)=>x+to[k]-from[k]);
  if(left.length!==triangles.filter(t=>t.object==="MLGWheelsR").length)throw new Error("The main wheels differ");
  return [...triangles.filter(t=>t.object!=="MLGWheelsR"),...left.map(t=>({...t,object:"MLGWheelsR",corners:t.corners.map(c=>({...c,p:move(c.p)}))}))];
}
/** Everything of the source that is used: {triangles, placards, covers, strips, gaps}; gaps as in openings.mjs. `folder` holds the two AC3D files. */
export function loadModel(folder,Earcut){
  const all=loadObjects(folder),given=triangulate(all.filter(o=>!LEFT_OUT.test(o.name)&&!COVERS.test(o.name)&&!/^WindshildWiper/.test(o.name)),Earcut);
  const thin=wicks(given),lit=lamps(thin.triangles),bare=strips(lit.triangles,RADOME.x),plain=sameWheels(moveAlong(bare.triangles,curved(bare.triangles),"Fuselage"));
  const glass=plain.filter(t=>t.object==="Windsheild"),front=plain.filter(t=>t.object==="Fuselage"&&t.corners.some(c=>c.p[0]<2)),frames=windowFrames(glass,front);
  const radii=[0,1].map(i=>nacelleRadius(plain,i)),cut=cutCowls(plain);
  return {
    triangles:[...cutHatches(cut),...cowlSeals(cut),...cowlShapes(radii),...accessories(radii),...wellFittings(),...thin.made,...lit.made,...bulges(plain),...guideVanes(),...frames,...wipers([...glass,...front,...frames])],
    placards:triangulate(all.filter(o=>PLACARDS.test(o.name)&&!LEFT_OUT.test(o.name.replace(".Placards",""))),Earcut).map(clearOfCut),
    covers:smoothOut(triangulate(all.filter(o=>COVERS.test(o.name)),Earcut),()=>true,.0004),strips:bare.lines,gaps:gapsAt(bare.triangles,plain)
  };
}

/** Upstream skin on a cowl or oil door, not the latches and linings of our own. */
const isCowlSkin=t=>/^(FanCowl|OilDoor)/.test(t.object)&&t.texture!==null;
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
    axes.push({test:t=>(/^(EngineLEAP|Reverser|Exhaust)/.test(t.object)||isCowlSkin(t))&&!/\.Inner$/.test(t.object)&&own(t),at,direction:[1,0,0],from:.1});
  }
  const left=new Set(triangles),out=[];
  for(const axis of axes){const list=triangles.filter(axis.test);for(const t of list)left.delete(t);out.push(...roundOff(list,axis));}
  return [...left,...out];
}

// ---------------------------------------------------------------- poses

const doors=open=>Object.fromEntries(DOOR_IDS.map(id=>[id,open]));
const access=open=>({at:Object.fromEntries(ACCESS_IDS.map(id=>[id,open]))});
const pose=change=>({
  slats:0,flaps:0,spoilers:SPOILERS.map(()=>0),aileronDroop:0,elevatorDroop:0,apu:{flap:0},access:access(0),externalConnected:false,
  doors:doors(0),exteriorLights:{landing:[0,0]},airframe:parkedAirframe(),...change
});
const CLOSED=pose(),OPEN=pose({
  slats:SLATS_FULL,flaps:FLAPS_FULL,spoilers:SPOILERS.map(panel=>panel.speedBrake),apu:{flap:1},access:access(1),externalConnected:true,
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
export const besideDoors=object=>/^(Fuselage|Wings|MLGGearDoor[LR]|NLGForewardDoor[LR]|Radome|Hatch\w+)$/.test(object);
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
 * Looks from every triangle for which mine(i) is true: {seen, rare}, 1 where a ray gets away in some pose, and where one
 * does on the way only; what shows there through a slit alone does not count.
 * What lies deep in an engine stays: a few directions between the blades lead there, and random rays miss them. So do
 * the ends of the slats, which face each other over a gap of a centimetre, and the small shapes at the windows.
 */
export function lookOut(triangles,mine=()=>true){
  const always=t=>deepInEngine(t.object)||t.object==="WindowFrames"||/^(Slat.[2-5]|WindshildWiper)/.test(t.object);
  const seen=Uint8Array.from(triangles,t=>always(t)?1:0),rare=new Uint8Array(seen.length),hit={},d=[0,0,0];
  for(const state of [CLOSED,OPEN,MOVED,...UNDERWAY]){
    const bvh=posedBvh(triangles,state),moves=new Map(),parked=state===CLOSED||state===OPEN,enough=parked?1:SLIT;
    triangles.forEach((t,i)=>{
      if(seen[i]||!mine(i))return;
      if(!moves.has(t.object))moves.set(t.object,placement(t.object,state));
      const move=moves.get(t.object),q=t.corners.map(c=>move?move(c.p,1):c.p);
      const e=[0,1,2].map(k=>q[1][k]-q[0][k]),f=[0,1,2].map(k=>q[2][k]-q[0][k]);
      let n=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]];const l=Math.hypot(...n);n=n.map(x=>x/l);
      let away=0;
      for(const [spot,w] of SPOTS.entries()){
        const o=[0,1,2].map(k=>q[0][k]*w[0]+q[1][k]*w[1]+q[2][k]*w[2]+n[k]*.001);
        for(let r=0;r<RAYS;r++){
          aroundNormal(n,(r+.5)/RAYS,(radical(r,2)+spot*.23)%1,d);
          if(!trace(bvh,o[0],o[1],o[2],d[0],d[1],d[2],BEYOND,hit)&&++away>=enough){seen[i]=1;if(!parked)rare[i]=1;return;}
        }
      }
    });
  }
  return {seen,rare};
}
/** Drops the triangles that nobody ever sees; those that show on the way only are marked `rare`. */
export function dropHidden(triangles,{seen,rare}=lookOut(triangles)){
  triangles.forEach((t,i)=>{if(rare[i])t.rare=true;});keepTwins(triangles,seen);
  return triangles.filter((_,i)=>seen[i]);
}
/**
 * A part that is `like` another one keeps the same triangles, or the file could not hold the shape once for both. So does
 * everything on the engines, where the right one is the left one moved: what is inside shares its picture.
 */
export function keepTwins(triangles,seen){
  const places=new Map();triangles.forEach((t,i)=>{if(!places.has(t.object))places.set(t.object,[]);places.get(t.object).push(i);});
  const engines=[...places.keys()].filter(name=>/LEAPL(\.Inner)?$/.test(name)).map(name=>[name.replace("LEAPL","LEAPR"),name]);
  for(const [id,like] of [...AIRCRAFT_PARTS.filter(p=>p.like).map(p=>[p.id,p.like]),...engines]){
    const other=places.get(like),own=places.get(id);if(own?.length!==other.length)continue;
    own.forEach((i,k)=>{const j=other[k],rare=(!seen[i]||triangles[i].rare)&&(!seen[j]||triangles[j].rare);seen[i]=seen[j]=seen[i]||seen[j];triangles[i].rare=triangles[j].rare=rare;});
    // Inside, the left one's picture does for both: the upstream model has two that show the same.
    if(/^(Exhaust|Intake)|\.Inner$/.test(id)&&own.every((i,k)=>triangles[i].texture===triangles[other[k]].texture))
      own.forEach((i,k)=>{const from=triangles[other[k]].corners;if(triangles[i].corners.every((c,n)=>Math.abs(c.p[0]-from[n].p[0])<.002&&Math.abs(c.p[1]-from[n].p[1])<.002))triangles[i].corners.forEach((c,n)=>{c.uv=[...from[n].uv];});});
  }
}

// ---------------------------------------------------------------- surfaces

function lampOf(t){
  const material=t.colour.material,{p}=t.corners[0];
  if(t.colour.lamp)return LAMP[t.colour.lamp];
  if(t.object==="CabinWindows")return LAMP.cabin;
  if(t.object==="Windsheild")return LAMP.cockpit;
  if(material==="glass.red")return t.object==="Fuselage"?(p[1]>0?LAMP.beaconTop:LAMP.beaconBottom):LAMP.navRed;
  if(material==="glass.green")return LAMP.navGreen;
  if(material==="glass.white")return LAMP.strobe;
  return 0;
}
/** Roughness, metalness, lamp number and occlusion of a triangle, four bytes. Occlusion comes from the picture. */
export function surfaceOf(t){
  const name=t.object,make=(rough,metal)=>[Math.round(rough*255),Math.round(metal*255),lampOf(t),255];
  if(name==="CabinWindows"||name==="Windsheild")return make(.05,0);
  if(/^glass/.test(t.colour.material))return make(.15,0);
  if(COVERS.test(name))return make(.04,0);
  if(t.look?.finish)return make(...t.look.finish);
  if(t.colour.finish)return make(...t.colour.finish);
  if(isLining(t))return make(.62,0);
  if(/^Intake/.test(name))return make(.22,.95); // polished inlet lip
  if(/^Exhaust/.test(name))return make(.42,.85);
  if(partOfObject(name)?.disc)return make(DISC.roughness,DISC.metalness);
  if(/^Fan(LEAP|Spinning)/.test(name)||isVane(name))return make(.35,.35);
  if(t.texture==="LandingGears.png")return /Wheels/.test(name)?make(.75,.1):make(.45,.25);
  if(t.texture==="Static-Elements.png"||/\.Inner$/.test(name))return make(.7,.1);
  if(/^Slat/.test(name))return make(.34,.55); // bare metal noses
  if(!t.texture)return make(.4,.6);
  return make(.33,rivetedAs(t)/255); // gloss paint
}
/** Which rows of rivets a painted triangle has. Composite parts have none, nor has the fin. */
function rivetedAs({object,texture,corners}){
  const p=[0,1,2].map(k=>(corners[0].p[k]+corners[1].p[k]+corners[2].p[k])/3);
  if(object==="Wings")return RIVETED.wing;
  if(/^(Flap|Spoiler|Aileron|Hstabs|Elevator)/.test(object))return RIVETED.film;
  if(/^EngineLEAP[LR]$/.test(object)&&p[0]<COWL.front)return RIVETED.lip;
  if(object==="Fuselage"&&texture==="Fuse-Main.png"&&p[1]<2.1&&fairingDistance(p)>0||/^Cargo\d$/.test(object))return RIVETED.body;
  return RIVETED.none;
}

/** Where long parts are cut, across which axis, so that their pieces fit on a sheet and leave little space unused. */
const X=0,Y=1,Z=2,both=list=>[...list.map(z=>-z).reverse(),...list];
const CUTS=[
  [/^Fuselage$/,X,[4.6,11,20.5,28.5]],[/^(Fuselage|Rudder)$/,Y,[3.6,5.2,6.6]],
  // Swept wings and tails, and a nacelle without its cowls, would leave three quarters of their squares empty.
  [/^Wings$/,Z,both([4.6,8,11.4])],[/^Flap[LR]/,Z,both([4.2,8.5,10.8])],[/^(Hstabs|Elevator)/,Z,both([2.2,3.4,4.8])],[/^EngineLEAP[LR]$/,X,[COWL.front,COWL.rear]]
];
/**
 * For makeCharts(). The blades of a fan are one shape, whatever part of each is hidden. The outside of an engine has the
 * fuselage on one side, so left and right differ in light.
 */
export function kindOfChart(list){
  if(/^FanLEAP/.test(list[0].object))return "blade";
  if(!/^(EngineLEAP|FanCowl|OilDoor|Reverser|Pylon)[^.]*$/.test(list[0].object))return list.length;
  const [,y,z]=COWL.centres[list[0].corners[0].p[2]<0?1:0];
  return list.reduce((s,t)=>s+areaOf(t)*(t.corners[0].n[1]*(t.corners[0].p[1]-y)+t.corners[0].n[2]*(t.corners[0].p[2]-z)),0)>0?list[0].object+list.length:list.length;
}
/** Long parts in pieces, for makeCharts(). */
export function inPieces(triangles){
  const byObject=new Map();for(const t of triangles){if(!byObject.has(t.object))byObject.set(t.object,[]);byObject.get(t.object).push(t);}
  return mend([...byObject].flatMap(([object,list])=>CUTS.filter(([name])=>name.test(object)).reduce((part,[,axis,places])=>places.reduce((all,at)=>cutAt(all,at,axis),part),list)),triangles);
}
/** Size of a texel in millimetres: small where views come close, large where nobody looks. */
export function texelSize(t){
  if(t.rare)return 30;
  const name=t.object,down=t.corners.reduce((s,c)=>s+c.n[1],0)<-1.2;
  if(t.texture==="Static-Elements.png"||/\.Inner$/.test(name)&&t.texture!=="engine-leap1a.png")return 24;
  if(/^(MLG|NLG|SideStay)/.test(name)&&t.texture==="LandingGears.png")return 7.5;
  if(t.colour.rgb)return /^(FanCase|CowlFrame)|Inner$/.test(name)?14:10;
  if(/^(FanCowl|OilDoor)/.test(name))return 9;
  if(/^Fan/.test(name))return 7;
  if(isVane(name))return 16;
  if(/^(WindowFrames|WindshildWiper)/.test(name))return 12;
  if(/^(EngineLEAP|Exhaust|Reverser)/.test(name))return /Inner$/.test(name)?30:9;
  if(/^(Pylon|Intake)/.test(name))return 10;
  if(/^(Fuselage|Radome$|Hatch\w+$|Door|Cargo\d|Rudder)/.test(name))return 10.5;
  if(/^Sharklet/.test(name))return 10;
  if(/^(Hstabs|Elevator)/.test(name))return 15;
  return down?21:13.5;
}
export {partOfObject};
