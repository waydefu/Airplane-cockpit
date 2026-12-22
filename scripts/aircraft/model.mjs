// SPDX-License-Identifier: GPL-2.0-only
// From the upstream model to the triangles this project shows: which objects, the gear pressed down by the weight of the
// aircraft, what can never be seen, and what each surface is made of.
import path from "node:path";
import {FLAPS_FULL,SLATS_FULL,partOfObject,writePartPose} from "../../src/aircraft-parts.mjs";
import {DOOR_IDS} from "../../src/doors-logic.mjs";
import {STAND} from "../../src/environment-logic.mjs";
import {SPOILERS} from "../../src/flight-controls-logic.mjs";
import {buildBvh,trace} from "../raytrace.mjs";
import {LAMP} from "../../src/aircraft-lamps.mjs";
import {readAc3d,toWorld,triangulate} from "./ac3d.mjs";
import {DISC,deepInEngine,guideVanes,isVane} from "./engine.mjs";

// Other engine and wing tip options, the clear covers in front of the wing tip lamps, the ram air turbine (stowed on the ground), a sample container, small stickers
// (painted into the skin instead, see livery.mjs) and loose helper objects.
const LEFT_OUT=/^(WingtipFence|navglass(?:\.sharklet)?|Rat|RatSpinner|ULD45|FlapMechanismL|FlapL2\.001|NurbsPath\.004|EngineLEAPR\.003)$|Placards$/;
export const PLACARDS=/Placards$/;

// ---------------------------------------------------------------- landing gear

// Upstream models the struts without weight on them: tyres end 0.29 and 0.24 m below the apron. The sliding tubes
// move up along the strut, and the links between tube and strut fold a little more.
const [,MAIN_LOW]=toWorld(0,-4.385,0),[,NOSE_LOW]=toWorld(0,-4.337,0),APRON=STAND.groundY;
const STRUTS=[
  ...["L","R"].map(side=>({
    rise:APRON-MAIN_LOW,along:[.137,-.99],slide:["MLGSlidingTubeAxle"+side,"MLGWheels"+side,"MLGCables"+side+"2"],
    links:[
      // hinge on the strut, elbow, hinge on the tube: x aft and y up, measured in the upstream model
      {upper:"MLGTorqueLink"+side+"1",lower:"MLGTorqueLink"+side+"2",top:[-1.408,-3.186],elbow:[-1.595,-3.53],bottom:[-1.25,-3.87]},
      {upper:"MLGSlaveLink"+side+"1",lower:"MLGSlaveLink"+side+"2",top:[-1.095,-3.156],elbow:[-.875,-3.43],bottom:[-1.0,-3.82]}
    ]
  })),
  {rise:APRON-NOSE_LOW,along:[-.15,-.988],slide:["NLGSlidingTubeAxle","NLGWheels"],
    links:[{upper:"NLGTorqueLink1",lower:"NLGTorqueLink2",top:[-13.468,-3.344],elbow:[-13.27,-3.675],bottom:[-13.56,-3.915]}]}
];
/** A turn in the x-y plane about `from` that lands on `to`. */
const turned=(from,to,angle)=>{
  const c=Math.cos(angle),s=Math.sin(angle);
  return p=>[to[0]+(p[0]-from[0])*c-(p[1]-from[1])*s,to[1]+(p[0]-from[0])*s+(p[1]-from[1])*c,p[2]];
};
function pressDown(objects){
  const byName=new Map(objects.map(o=>[o.name,o])),apply=(name,f)=>{const o=byName.get(name);if(o)o.verts=o.verts.map(f);};
  const flat=p=>toWorld(p[0],p[1],0),direction=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0]);
  for(const {rise,along,slide,links} of STRUTS){
    const shift=[along[0]*rise/along[1],rise];
    for(const name of slide)apply(name,p=>[p[0]+shift[0],p[1]+shift[1],p[2]]);
    for(const link of links){
      const top=flat(link.top),elbow=flat(link.elbow),bottom=flat(link.bottom),end=[bottom[0]+shift[0],bottom[1]+shift[1]];
      const a=Math.hypot(elbow[0]-top[0],elbow[1]-top[1]),b=Math.hypot(elbow[0]-bottom[0],elbow[1]-bottom[1]),d=Math.hypot(end[0]-top[0],end[1]-top[1]);
      // Two sides of known length meet at the new elbow, on the same side as before.
      const f=(a*a-b*b+d*d)/(2*d),h=Math.sqrt(Math.max(0,a*a-f*f)),ux=(end[0]-top[0])/d,uy=(end[1]-top[1])/d;
      const side=Math.sign(ux*(elbow[1]-top[1])-uy*(elbow[0]-top[0])),fresh=[top[0]+ux*f-uy*h*side,top[1]+uy*f+ux*h*side];
      apply(link.upper,turned(top,top,direction(top,fresh)-direction(top,elbow)));
      apply(link.lower,turned(elbow,fresh,direction(fresh,end)-direction(elbow,bottom)));
    }
  }
}

/** Everything of the source that is used: {triangles, placards}. `folder` holds the two AC3D files. */
export function loadModel(folder,Earcut){
  const all=["A320-216.ac","CFMLEAP1A.ac"].flatMap(f=>readAc3d(path.join(folder,f)));
  pressDown(all);
  return {
    triangles:[...triangulate(all.filter(o=>!LEFT_OUT.test(o.name)),Earcut),...guideVanes()],
    placards:triangulate(all.filter(o=>PLACARDS.test(o.name)&&!LEFT_OUT.test(o.name.replace(".Placards",""))),Earcut)
  };
}

// ---------------------------------------------------------------- poses

const doors=open=>Object.fromEntries(DOOR_IDS.map(id=>[id,open]));
const CLOSED={
  slats:0,flaps:0,spoilers:SPOILERS.map(()=>0),aileronDroop:0,elevatorDroop:0,apuMaster:false,externalConnected:false,
  doors:doors(0),exteriorLights:{landing:[0,0]}
};
const OPEN={
  ...CLOSED,slats:SLATS_FULL,flaps:FLAPS_FULL,spoilers:SPOILERS.map(panel=>panel.speedBrake),apuMaster:true,externalConnected:true,
  doors:doors(1),exteriorLights:{landing:[1,1]}
};
/** Pictures without a state while the light is baked: the blurred discs are in front, where they are when needed. */
export const MOTION={fan:[0,0],disc:[0,0],blur:[1,1],wiper:[0,0]};
/** The two poses the light bake looks at: everything closed, and everything open. */
export const POSES={closed:CLOSED,open:OPEN};
/** Function that moves a point (w=1) or direction (w=0) of an object into a pose. */
export function placement(object,state){
  const part=partOfObject(object);if(!part)return null;
  const o=writePartPose(part,state,MOTION,{}),a=o.angle*Math.PI/180;
  if(!o.angle&&!o.x&&!o.y&&!o.z)return null;
  const [x,y,z]=part.axis,c=Math.cos(a),s=Math.sin(a),t=1-c;
  const m=[t*x*x+c,t*x*y-s*z,t*x*z+s*y,t*x*y+s*z,t*y*y+c,t*y*z-s*x,t*x*z-s*y,t*y*z+s*x,t*z*z+c],q=part.pivot;
  return (p,w)=>{
    const v=w?[p[0]-q[0],p[1]-q[1],p[2]-q[2]]:p,r=[0,3,6].map(i=>m[i]*v[0]+m[i+1]*v[1]+m[i+2]*v[2]);
    return w?[r[0]+q[0]+o.x,r[1]+q[1]+o.y,r[2]+q[2]+o.z]:r;
  };
}
export function posedBvh(triangles,state){
  const corners=new Float32Array(triangles.length*9),moves=new Map();
  triangles.forEach((t,i)=>{
    if(!moves.has(t.object))moves.set(t.object,placement(t.object,state));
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
const SPOTS=[[1/3,1/3,1/3],[.8,.1,.1],[.1,.8,.1],[.1,.1,.8]],RAYS=48,BEYOND=60;
/**
 * Drops triangles from which no ray gets away, neither with everything closed nor with everything open.
 * What lies deep in an engine stays: a few directions between the blades lead there, and random rays miss them.
 */
export function dropHidden(triangles){
  const seen=Uint8Array.from(triangles,t=>deepInEngine(t.object)?1:0),hit={},d=[0,0,0];
  for(const state of Object.values(POSES)){
    const bvh=posedBvh(triangles,state),moves=new Map();
    triangles.forEach((t,i)=>{
      if(seen[i])return;
      if(!moves.has(t.object))moves.set(t.object,placement(t.object,state));
      const move=moves.get(t.object),q=t.corners.map(c=>move?move(c.p,1):c.p);
      const e=[0,1,2].map(k=>q[1][k]-q[0][k]),f=[0,1,2].map(k=>q[2][k]-q[0][k]);
      let n=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]];const l=Math.hypot(...n);n=n.map(x=>x/l);
      for(const [spot,w] of SPOTS.entries()){
        const o=[0,1,2].map(k=>q[0][k]*w[0]+q[1][k]*w[1]+q[2][k]*w[2]+n[k]*.001);
        for(let r=0;r<RAYS;r++){
          aroundNormal(n,(r+.5)/RAYS,(radical(r,2)+spot*.23)%1,d);
          if(!trace(bvh,o[0],o[1],o[2],d[0],d[1],d[2],BEYOND,hit)){seen[i]=1;return;}
        }
      }
    });
  }
  return triangles.filter((_,i)=>seen[i]);
}

// ---------------------------------------------------------------- surfaces

/** Lens of a lamp on the nose gear: the forward faces around the places the upstream lights have. */
const NOSE_LENSES=[["nose",[2.962,-2.212,.185],.13],["nose",[3.013,-2.193,-.204],.13],["turnoff",[2.971,-2.744,.21],.1],["turnoff",[2.971,-2.744,-.21],.1]];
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
  const name=t.object,down=t.corners.reduce((s,c)=>s+c.n[1],0)<-1.2;
  if(t.texture==="Static-Elements.png"||/\.Inner$/.test(name)&&t.texture!=="engine-leap1a.png")return 24;
  if(/^(MLG|NLG|SideStay)/.test(name)&&t.texture==="LandingGears.png")return 7.5;
  if(/^Fan/.test(name))return 7;
  if(isVane(name))return 16;
  if(/^(EngineLEAP|Exhaust|Reverser)/.test(name))return /Inner$/.test(name)?30:9;
  if(/^(Pylon|Intake)/.test(name))return 10;
  if(/^(Fuselage|Door|Cargo\d|Rudder)/.test(name))return 10.5;
  if(/^Sharklet/.test(name))return 10;
  if(/^(Hstabs|Elevator)/.test(name))return 15;
  return down?21:13.5;
}
export {partOfObject};
