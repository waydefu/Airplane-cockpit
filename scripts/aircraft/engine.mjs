// SPDX-License-Identifier: GPL-2.0-only
// What this project adds to the engines of the upstream model, which are open behind the fan: a closed ring of guide
// vanes in the fan duct. Also how light the inside of an engine is. All by eye (示意), not CFM data.
import {COWL} from "../../src/access-parts.mjs";
import {partOfObject} from "../../src/aircraft-parts.mjs";

/** Middle of the left fan: metres aft, up, left. */
export const FAN=partOfObject("FanLEAPL").pivot;
const FRONT=FAN[0]+.98,REAR=FAN[0]+1.24; // metres aft: behind the struts the upstream model has there, before its duct
const INSIDE=.2,OUTSIDE=.995,VANES=40;
/** Sound-absorbing lining in front of the fan: every face of the inside that begins before its end, so that the last ring is of one kind. */
export function isLining({object,corners}){
  if(!/^EngineLEAP[LR]$/.test(object)||Math.min(...corners.map(c=>c.p[0]))>=FAN[0]+.1)return false;
  const [{p,n}]=corners,[,y,z]=COWL.centres[p[2]<0?1:0];return n[1]*(p[1]-y)+n[2]*(p[2]-z)<0;
}
const GREY=Object.assign([.40,.41,.42],{material:"vane"});
export const isVane=object=>object.startsWith("GuideVanes");
export const deepInEngine=object=>isVane(object)||/LEAP.*\.Inner$/.test(object);
/** Parts of an engine where light arrives after several reflections. */
export const insideEngine=object=>isVane(object)||/^(Fan|FanSpinning|EngineLEAP|Intake|Reverser)/.test(object);

/** One folded ring per engine, closed for whoever looks into it, seen from the front and from behind. */
export function guideVanes(){
  const out=[];
  for(const [side,sign] of [["L",1],["R",-1]])for(let i=0;i<VANES;i++){
    const angle=k=>k/VANES*2*Math.PI,at=(k,r,x)=>[x,FAN[1]+Math.sin(angle(k))*r,sign*FAN[2]+Math.cos(angle(k))*r];
    // Each vane is a long slope and a short step back to the front of the next one.
    for(const [from,x,to,y,strip] of [[i,FRONT,i+.8,REAR,0],[i+.8,REAR,i+1,FRONT,1]]){
      const p=[at(from,INSIDE,x),at(from,OUTSIDE,x),at(to,OUTSIDE,y),at(to,INSIDE,y)],uv=[[0,0],[0,1],[.16,1],[.16,0]];
      for(const [a,b,c] of [[0,1,2],[0,2,3]])for(const turned of [false,true]){
        const list=turned?[a,c,b]:[a,b,c],[u,v,w]=list.map(k=>p[k]),e=u.map((q,k)=>v[k]-q),f=u.map((q,k)=>w[k]-q);
        let n=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]];const l=Math.hypot(...n);n=n.map(q=>q/l);
        // All vanes of one kind share a picture: same coordinates, apart for slope and step, front and back.
        out.push({object:"GuideVanes"+side,texture:null,colour:GREY,corners:list.map(k=>({p:p[k],n,uv:[uv[k][0]+strip*.2+(turned?.5:0),uv[k][1]]}))});
      }
    }
  }
  return out;
}

const REFLECTS=.6; // share of light the walls pass on
/** Openness 0 to 255 of a point in an engine, with the light other walls send there: the sum of all reflections. */
export const withReflections=open=>open/(1-REFLECTS*(1-open/255));
/**
 * The blurred disc stands for blades whose edges shine in the light of the sky, which a flat face turned forward does
 * not. So it counts as fully open and is painted lighter: by eye, until a fan keeps its brightness while it spins up.
 * It is dull, because blades that point every way never mirror a floodlight all at once, as a flat face would.
 */
export const DISC={open:255,paint:1.1,roughness:.9,metalness:0};
