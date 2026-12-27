// SPDX-License-Identifier: GPL-2.0-only
// Where an outside camera may be. Pure calculations, cockpit metres.
import {STAND} from "./environment-logic.mjs";
import {BUILDING_BOXES,PARKED_AIRCRAFT} from "./outside-solids-logic.mjs";

export const GROUND_LEVEL=STAND.groundY;
const LOWEST=GROUND_LEVEL+.8;        // eye of someone crouching
const CENTRE=[15,0,0],REACH=60;      // the scenery is detailed enough within this distance of the wing
// The aircraft as thick lines: from, to, radius. Read off the upstream model, with room for the near plane.
export const HULL=Object.freeze([
  [[.4,-.35,0],[27,-.05,0],2.5],                                     // fuselage
  [[27,.2,0],[34.5,.9,0],1.7],                                       // tail cone
  [[29.5,3,0],[34.6,8,0],1.0],                                       // fin
  ...[1,-1].flatMap(side=>[
    [[12.5,-1.1,2*side],[15.5,-.75,7*side],1.7],[[15.5,-.75,7*side],[18.6,.1,16.6*side],1.1], // wing
    [[18.3,.6,17*side],[19.4,2.4,17.6*side],.7],                     // wing tip
    [[31.5,.7,1*side],[34.2,1.2,6*side],1.0],                        // tailplane
    [[9.17,-2.24,5.76*side],[14.1,-2.2,5.76*side],1.75]               // engine
  ])
].map(Object.freeze));

/** What a cover takes up in addition while it is open (ids of access-logic.mjs), the same kind of lines. The others stay inside HULL. */
const FULL={left:[[9.4,-2.24,5.76],[11.1,-2.24,5.76],2.75],right:[[9.4,-2.24,-5.76],[11.1,-2.24,-5.76],2.75],well:[[14.1,-3.2,0],[15.8,-3.2,0],1.0]};
const small=(x,y,z,length)=>[[x,y,z],[x-.1,y-length,z],.5]; // hangs from its front edge
const OPEN_HULL=Object.freeze({
  hydGreen:small(16.62,-2.27,1.26,.44),hydYellow:small(16.62,-2.27,-1.26,.44),hydBlue:small(17.67,-2.2,1.26,.44),fuelPort:small(15.14,-.39,-9.83,.24),airLow:small(9.95,-2.14,1.1,.34),
  cowl1L:FULL.left,cowl1R:FULL.left,cowl2L:FULL.right,cowl2R:FULL.right,wells:FULL.well,
  radome:[[-1.3,.9,0],[-.6,.3,0],1.9],rat:[[13.9,-2.5,1.7],[13.9,-3.1,1.7],.9],apuL:[[32.9,-.2,.6],[33.9,.1,.6],1.1],apuR:[[32.9,-.2,-.6],[33.9,.1,-.6],1.1]
});
/** HULL with the covers that are open now; the aircraft drives with none of them open. */
export function hullOf(state){
  const at=state?.access?.at,more=at?Object.keys(OPEN_HULL).filter(id=>at[id]>0).map(id=>OPEN_HULL[id]):[];
  return more.length?[...HULL,...new Set(more)]:HULL;
}

/** Nearest point of a segment to p, as the distance along it from 0 to 1. */
function nearest([ax,ay,az],[bx,by,bz],p){
  const dx=bx-ax,dy=by-ay,dz=bz-az;
  return Math.max(0,Math.min(1,((p[0]-ax)*dx+(p[1]-ay)*dy+(p[2]-az)*dz)/(dx*dx+dy*dy+dz*dz)));
}
const depthInHull=(p,hull=HULL)=>{
  let depth=0;
  for(const [a,b,radius] of hull){
    const k=nearest(a,b,p);
    depth=Math.max(depth,radius-Math.hypot(p[0]-a[0]-(b[0]-a[0])*k,p[1]-a[1]-(b[1]-a[1])*k,p[2]-a[2]-(b[2]-a[2])*k));
  }
  return depth;
};
const ROOM=.5,trial=[0,0,0]; // metres kept free around a vehicle, for the near plane
const NONE=[];
/** Whether p is in one of the boxes, or nearer to it than ROOM. */
function inBoxes(p,boxes){
  for(const {place,size,raisedBy} of boxes){
    const c=Math.cos(place.heading*Math.PI/180),s=Math.sin(place.heading*Math.PI/180),dx=p[0]-place.x,dz=p[2]-place.z;
    if(Math.abs(dx*c+dz*s)<size[0]/2+ROOM-1e-6&&Math.abs(dz*c-dx*s)<size[1]/2+ROOM-1e-6&&p[1]<GROUND_LEVEL+size[2]+raisedBy*place.raise+ROOM-1e-6)return true;
  }
  return false;
}
/**
 * Moves p out of one vehicle by the shortest way that does not lead into the aircraft. box: {place, size, raisedBy} with
 * place = {x, z, heading, raise} as placeVehicle() writes it and size = [length, width, height]. beside: boxes that
 * stand wall to wall with it, so that the way out of one does not lead into the next. hull: from hullOf().
 */
function leaveVehicle(p,{place,size,raisedBy},{beside=NONE,hull=HULL}={}){
  const c=Math.cos(place.heading*Math.PI/180),s=Math.sin(place.heading*Math.PI/180),dx=p[0]-place.x,dz=p[2]-place.z;
  const along=dx*c+dz*s,across=dz*c-dx*s,length=size[0]/2+ROOM,width=size[1]/2+ROOM,up=GROUND_LEVEL+size[2]+raisedBy*place.raise+ROOM-p[1];
  if(Math.abs(along)>=length-1e-6||Math.abs(across)>=width-1e-6||up<=1e-6)return false;
  let best=Infinity,x=p[0],y=p[1],z=p[2];
  for(let way=0;way<5;way++){
    const a=way===0?length-along:way===1?-length-along:0,b=way===2?width-across:way===3?-width-across:0,h=way===4?up:0;
    trial[0]=p[0]+a*c-b*s;trial[1]=p[1]+h;trial[2]=p[2]+a*s+b*c;
    const cost=Math.abs(a)+Math.abs(b)+h+depthInHull(trial,hull)*20+(inBoxes(trial,beside)?1000:0);
    if(cost<best){best=cost;[x,y,z]=trial;}
  }
  p[0]=x;p[1]=y;p[2]=z;return true;
}

/**
 * Moves a camera position [x,y,z] out of the aircraft and the vehicles, off the apron and back into reach.
 * Returns true if it moved. lowest: height of the eye above which the apron leaves it alone. hull: from hullOf().
 */
export function clampOutside(p,vehicles=[],lowest=LOWEST,hull=HULL){
  const x=p[0],y=p[1],z=p[2];
  // Leaving one part can lead into its neighbour, hence a few rounds.
  for(let round=0;round<8;round++){
    let free=true;
    for(const [a,b,radius] of hull){
      const k=nearest(a,b,p);let dx=p[0]-a[0]-(b[0]-a[0])*k,dy=p[1]-a[1]-(b[1]-a[1])*k,dz=p[2]-a[2]-(b[2]-a[2])*k;
      let d=Math.hypot(dx,dy,dz);
      if(d>=radius-1e-6)continue;
      if(d<1e-6){dx=0;dy=0;dz=(a[2]+b[2])>=0?1:-1;d=1;}
      const m=radius/d;free=false;
      p[0]=a[0]+(b[0]-a[0])*k+dx*m;p[1]=a[1]+(b[1]-a[1])*k+dy*m;p[2]=a[2]+(b[2]-a[2])*k+dz*m;
      // Between a part and the apron there is only the way to the side.
      if(p[1]<lowest){
        p[1]=lowest;const gap=p[1]-a[1]-(b[1]-a[1])*k,side=Math.sqrt(Math.max(0,radius*radius-gap*gap)),flat=Math.hypot(dx,dz)||1;
        if(flat===1&&!dx&&!dz)dz=1;
        p[0]=a[0]+(b[0]-a[0])*k+dx/flat*side;p[2]=a[2]+(b[2]-a[2])*k+dz/flat*side;
      }
    }
    if(p[1]<lowest){p[1]=lowest;free=false;}
    for(const box of vehicles)if(leaveVehicle(p,box,{beside:vehicles,hull}))free=false;
    const far=Math.hypot(p[0]-CENTRE[0],p[1]-CENTRE[1],p[2]-CENTRE[2]);
    if(far>REACH+1e-6){for(let i=0;i<3;i++)p[i]=CENTRE[i]+(p[i]-CENTRE[i])*REACH/far;free=false;}
    if(free)break;
  }
  return p[0]!==x||p[1]!==y||p[2]!==z;
}

/** p moved by a matrix of three.js: sixteen numbers, column by column. */
function through(m,p){
  const [x,y,z]=p;for(let i=0;i<3;i++)p[i]=m[i]*x+m[i+4]*y+m[i+8]*z+m[i+12];
}
const before=[0,0,0],NEARBY=90; // metres: farther away no building and no other aircraft can reach the camera
/** Moves p, in the scene, out of the buildings and the parked aircraft on the way to the runway. True if it moved. */
function leaveSolids(p){
  let moved=false;
  for(const box of BUILDING_BOXES)if(Math.abs(p[0]-box.place.x)<NEARBY&&Math.abs(p[2]-box.place.z)<NEARBY&&leaveVehicle(p,box,{beside:BUILDING_BOXES}))moved=true;
  for(const {toShip,toScene} of PARKED_AIRCRAFT){
    if(Math.hypot(p[0]-toScene.elements[12],p[2]-toScene.elements[14])>NEARBY)continue;
    through(toShip.elements,p);if(depthInHull(p)>1e-4&&clampOutside(p))moved=true;through(toScene.elements,p);
  }
  return moved;
}
/**
 * The same for an aircraft that is under way, which also comes past buildings and other aircraft. p is in the frame of the camera, the vehicles and the apron are in the scene. The matrices
 * lead from one frame to the other: camera to scene and back, aircraft to scene and back.
 */
export function clampFollowing(p,vehicles,{toScene,toFrame},ship){
  for(let i=0;i<3;i++)before[i]=p[i];
  through(toScene.elements,p);let moved=false;
  for(let round=0;round<12;round++){
    // How low the eye may be, in the frame of the aircraft: from between an engine and the ground the way leads to the side.
    const above=p[1]-LOWEST;through(ship.toShip.elements,p);const out=clampOutside(p,[],p[1]-above);through(ship.toScene.elements,p);
    let up=LOWEST-p[1]>.002;p[1]=Math.max(p[1],LOWEST);
    for(const box of vehicles||[])if(leaveVehicle(p,box))up=true;
    if(leaveSolids(p))up=true;
    moved||=out||up;if(!up)break;
  }
  if(moved)through(toFrame.elements,p);else for(let i=0;i<3;i++)p[i]=before[i];
  return moved;
}

const TARGET_LOW=[-6,GROUND_LEVEL,-20],TARGET_HIGH=[36,8,20]; // the aircraft and the vehicles around it
/** Keeps the point the camera turns around at the aircraft; the camera moves along. {x,y,z} each; true if it moved. */
export function clampTarget(target,camera){
  let moved=false;
  ["x","y","z"].forEach((k,i)=>{
    const wanted=Math.min(TARGET_HIGH[i],Math.max(TARGET_LOW[i],target[k]));
    if(wanted===target[k])return;
    camera[k]+=wanted-target[k];target[k]=wanted;moved=true;
  });
  return moved;
}

// The outermost points of the aircraft: nose, top of the fin, end of the tail, wing tips, tyres. Read off the upstream model.
const OUTLINE=[[-2.3,-.4,0],[34.9,7.9,0],[35.2,1.2,0],[19.4,2.4,17.9],[19.4,2.4,-17.9],[2.74,-4,0],[15.4,-4,4.5],[15.4,-4,-4.5]];
const FREE_RIM=.94;      // share of the picture the subject may fill
const TALL_FOV=70;       // degrees: the widest vertical angle on a phone held upright, wider looks distorted (示意)

/** The whole aircraft is in the picture of a camera at `eye` that looks at `target`. tan: of half the angles across and up. */
function showsAircraft(eye,target,across,up){
  const f=target.map((x,i)=>x-eye[i]),l=Math.hypot(...f),[x,y,z]=f.map(v=>v/l),flat=Math.hypot(x,z);
  return OUTLINE.every(p=>{
    const d=p.map((v,i)=>v-eye[i]),depth=d[0]*x+d[1]*y+d[2]*z;
    const right=(d[2]*x-d[0]*z)/flat,above=d[1]*flat-(d[0]*x+d[2]*z)*y/flat;
    return depth>1&&Math.abs(right)<=depth*across*FREE_RIM&&Math.abs(above)<=depth*up*FREE_RIM;
  });
}
/**
 * Pose for a view on a screen of the given shape (width/height), written into out as position, target, vertical field of
 * view. A phone held upright gets a wider angle, its own direction if the view has one (`tall`), and moves back until the
 * subject fits: the whole aircraft, or a circle of `radius` around the target. The camera never comes nearer than `p`.
 */
export function fitPose(view,aspect,out){
  const {p,t}=aspect<1&&view.tall||view,rad=Math.PI/180,half=Math.tan(view.f*rad/2);
  const up=aspect<1?Math.min(Math.tan(TALL_FOV*rad/2),half/aspect):half,across=up*aspect;
  const d=p.map((x,i)=>x-t[i]),length=Math.hypot(...d),at=k=>d.map((x,i)=>t[i]+x*k/length);
  let k=Math.max(length,view.radius?view.radius/Math.sin(Math.atan(Math.min(up,across))):0);
  if(!view.radius)while(k<view.orbit.max&&!showsAircraft(at(k),t,across,up))k+=.25;
  at(Math.min(k,view.orbit.max)).forEach((x,i)=>{out[i]=x;});
  clampOutside(out);
  t.forEach((x,i)=>{out[3+i]=x;});out[6]=Math.atan(up)/rad*2;
  return out;
}
