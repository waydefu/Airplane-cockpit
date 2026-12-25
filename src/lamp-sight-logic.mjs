// SPDX-License-Identifier: GPL-2.0-only
// Whether the eye can see a lamp, as a share from 0 to 1. A star is something the lens makes, not a thing in the scene: it is
// drawn over everything, whole or fainter or not at all. So this has to be known before the picture is drawn. Pure, no three.js.
//
// What of the aircraft itself hides one of its lamps never changes, except for flaps and wheels: scripts/bake-lamp-sight.mjs has
// looked from each lamp into every direction. Vehicles and people are boxes; for lamps on them the aircraft is a few round beams.
import {GROUND_LEVEL} from "./outside-logic.mjs";

/** Cells along each side of the square that all directions are folded into. */
export const SIDE=64;
const STEPS=15,NEAR=.25,FACTOR=1.45; // the nearest thing that hides a cell: NEAR*FACTOR^k metres away
const clamp=x=>x<0?0:x>1?1:x,smooth=x=>x*x*(3-2*x);

/** Folds a direction into the square, both from 0 to 1 (an octahedron laid flat). */
export function fold(x,y,z,out){
  const l=Math.abs(x)+Math.abs(y)+Math.abs(z);let u=x/l,v=z/l;
  if(y<0){const a=(1-Math.abs(v))*(u<0?-1:1);v=(1-Math.abs(u))*(v<0?-1:1);u=a;}
  out[0]=u*.5+.5;out[1]=v*.5+.5;return out;
}
/** The way back. */
export function unfold(a,b,out){
  let u=a*2-1,v=b*2-1;const y=1-Math.abs(u)-Math.abs(v);
  if(y<0){const w=(1-Math.abs(v))*(u<0?-1:1);v=(1-Math.abs(u))*(v<0?-1:1);u=w;}
  const l=Math.hypot(u,y,v);out[0]=u/l;out[1]=y/l;out[2]=v/l;return out;
}
/** One byte for a cell: how much of it is free, and how far away the nearest thing in it is. */
export const packCell=(free,near)=>Math.round(free*STEPS)*16+(free>=1?0:Math.max(0,Math.min(STEPS,Math.floor(Math.log(near/NEAR)/Math.log(FACTOR)))));
/** Runs of equal bytes: value, length (1 to 256). */
export function packRuns(cells){
  const out=[];
  for(let i=0;i<cells.length;){let n=1;while(n<256&&i+n<cells.length&&cells[i+n]===cells[i])n++;out.push(cells[i],n-1);i+=n;}
  return Uint8Array.from(out);
}
export function readRuns(text){
  const runs=Uint8Array.from(atob(text),c=>c.charCodeAt(0)),out=new Uint8Array(SIDE*SIDE);let at=0;
  for(let i=0;i<runs.length;i+=2){out.fill(runs[i],at,at+runs[i+1]+1);at+=runs[i+1]+1;}
  if(at!==out.length)throw new Error("The table of the lamps is damaged");
  return out;
}

const spot=[0,0];
/** The free share of one cell for an eye this far away: something behind the eye hides nothing. */
function freeAt(cells,i,j,far){
  // Beyond the rim the square goes on where its folded edges meet: mirrored along that edge.
  if(i<0||i>=SIDE){i=i<0?0:SIDE-1;j=SIDE-1-j;}
  if(j<0||j>=SIDE){j=j<0?0:SIDE-1;i=SIDE-1-i;}
  const cell=cells[j*SIDE+i],free=(cell>>4)/STEPS;
  return free>=1||NEAR*FACTOR**(cell&15)>far?1:free;
}
/** x, y, z: from the lamp to the eye in the frame of the aircraft. cells: from readRuns(). Goes over softly from one cell to the next. */
export function freeOfAircraft(cells,x,y,z){
  const far=Math.hypot(x,y,z);if(far<1e-6)return 1;
  fold(x,y,z,spot);
  const u=spot[0]*SIDE-.5,v=spot[1]*SIDE-.5,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
  return (freeAt(cells,i,j,far)*(1-a)+freeAt(cells,i+1,j,far)*a)*(1-b)+(freeAt(cells,i,j+1,far)*(1-a)+freeAt(cells,i+1,j+1,far)*a)*b;
}

/** Metres over which something passes in front of a lamp. */
const SOFT=.12;
/** How deep the line from a to b goes into an upright box, in metres, negative beside it: {place: {x, z, heading, raise}, size: [length, width, height], raisedBy}. */
function depthInBox(a,b,{place,size,raisedBy=0}){
  const h=place.heading*Math.PI/180,c=Math.cos(h),s=Math.sin(h),ax=a[0]-place.x,az=a[2]-place.z,bx=b[0]-place.x,bz=b[2]-place.z;
  const tall=(size[2]+raisedBy*(place.raise||0))/2,middle=GROUND_LEVEL+(place.y||0)+tall;
  const from=[ax*c+az*s,a[1]-middle,az*c-ax*s],way=[bx*c+bz*s-from[0],b[1]-middle-from[1],bz*c-bx*s-from[2]],half=[size[0]/2,tall,size[1]/2];
  // The point of the line that lies deepest: the depth is concave along it, so a few steps of a search find that.
  const depth=t=>Math.min(...half.map((r,i)=>r-Math.abs(from[i]+way[i]*t)));
  let low=0,high=1;
  for(let i=0;i<22;i++){const p=low+(high-low)*.382,q=low+(high-low)*.618;if(depth(p)>depth(q))high=q;else low=p;}
  return depth((low+high)/2);
}
/** The share of a lamp at a that the eye at b sees past boxes in the scene; own: the box that carries the lamp. */
export function freeOfBoxes(a,b,boxes,own=null){
  let free=1;const dx=b[0]-a[0],dz=b[2]-a[2],long=dx*dx+dz*dz||1e-9;
  for(const box of boxes){
    if(box===own||box.hidden)continue;
    // Seen from above, how near the line comes to the middle: most are far off.
    const {place,size}=box,t=clamp(((place.x-a[0])*dx+(place.z-a[2])*dz)/long),reach=Math.hypot(size[0],size[1])/2+SOFT;
    if((a[0]+dx*t-place.x)**2+(a[2]+dz*t-place.z)**2>reach*reach)continue;
    free*=1-smooth(clamp(depthInBox(a,b,box)/SOFT));if(free<=0)return 0;
  }
  return free;
}

/** The aircraft for lamps that are not its own: from, to, radius in metres; wing, tailplane and fin are rows of thin ones. Read off the model. */
const row=(count,from,to,ends)=>Array.from({length:count},(_,i)=>{const k=i/(count-1);return [0,1].map(e=>from[e].map((v,c)=>v+(to[e][c]-v)*k)).concat(ends);});
const BEAMS=[
  [[-.3,-.35,0],[27,.05,0],1.9],[[27,.4,0],[34,1.2,0],.9],
  ...[1,-1].flatMap(s=>[[[9.4,-2.25,5.75*s],[13,-2.2,5.75*s],1.15],
    ...row(5,[[12.2,-1.1,2.5*s],[18,-1,2.5*s]],[[18,.35,16*s],[19,.35,16*s]],.22),...row(3,[[29.5,1,1.3*s],[31.6,1.2,1.3*s]],[[32.4,1.4,5.6*s],[34,1.4,5.6*s]],.15)]),
  ...row(5,[[28.5,2.4,0],[34.4,2.2,0]],[[33.2,7.6,0],[34.7,7.6,0]],.7)
];
/** The share of a lamp at a that the eye at b sees past the aircraft; both in its frame. */
export function freeBeyondAircraft(a,b){
  let free=1;
  for(const [p,q,radius] of BEAMS){
    // The least distance between the two lines.
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=q[0]-p[0],vy=q[1]-p[1],vz=q[2]-p[2],wx=a[0]-p[0],wy=a[1]-p[1],wz=a[2]-p[2];
    const uu=ux*ux+uy*uy+uz*uz||1e-9,uv=ux*vx+uy*vy+uz*vz,vv=vx*vx+vy*vy+vz*vz||1e-9,uw=ux*wx+uy*wy+uz*wz,vw=vx*wx+vy*wy+vz*wz,d=uu*vv-uv*uv;
    let s=d>1e-9?clamp((uv*vw-vv*uw)/d):0;const t=clamp((uv*s+vw)/vv);s=clamp((uv*t-uw)/uu);
    const off=Math.hypot(wx+ux*s-vx*t,wy+uy*s-vy*t,wz+uz*s-vz*t);
    free*=smooth(clamp((off-radius)/SOFT));if(free<=0)return 0;
  }
  return free;
}
