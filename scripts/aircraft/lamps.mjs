// SPDX-License-Identifier: GPL-2.0-only
// The round lamps of the nose leg and under the wing roots, in place of the upstream ones with ten to sixteen corners.
// Places, directions and sizes are measured on the upstream shapes: the small lamp on the right of the nose leg is the
// taxi lamp, the large one on the left the take-off lamp. What lies behind the glass is by eye (示意).
import {piecesOf} from "./pieces.mjs";
import {add,circle,cross,dot,length,minus,paintOf,rod,unit} from "./shapes.mjs";

const BODY=[[70,73,76],[.42,.7],"lamp body"],RIM=[[168,172,176],[.3,.85],"lamp rim"],GLASS=[.10,.55]; // glass with a mirror behind it
const face=t=>{const [a,b,c]=t.corners.map(k=>k.p),n=cross(minus(b,a),minus(c,a)),l=length(n)||1;return {n:n.map(x=>x/l),area:l/2};};

/** Middle, direction and radius of the largest flat side of a piece that passes `test`. */
function lensOf(list,test){
  const faces=list.map(t=>({t,...face(t)})).filter(f=>test(f.n));let best=null;
  for(const {n} of faces){const area=faces.reduce((s,f)=>s+(dot(f.n,n)>.97?f.area:0),0);if(!best||area>best.area+1e-6)best={area,n};}
  const flat=faces.filter(f=>dot(f.n,best.n)>.97),points=flat.flatMap(f=>f.t.corners.map(c=>c.p)),at=[0,1,2].map(k=>(Math.min(...points.map(p=>p[k]))+Math.max(...points.map(p=>p[k])))/2);
  return {at,n:unit(flat.reduce((s,f)=>add(s,f.n,f.area),[0,0,0])),radius:Math.max(...points.map(p=>length(minus(p,at))))};
}
/** One lamp: a round body, its bright rim and a slightly domed glass. */
function unitOf(object,lamp,{at,n,radius},depth){
  const back=add(at,n,-depth),out=[...rod(object,paintOf(...BODY),back,add(at,n,-.012),[[0,radius*.42],[.22,radius*.80],[.62,radius*.96],[1,radius*.96]],32),
    ...rod(object,paintOf(...RIM),add(at,n,-.014),add(at,n,.001),[[0,radius],[1,radius]],32)];
  const colour=paintOf([190,192,194],GLASS,"lens "+lamp),inner=radius*.9,sides=28;Object.assign(colour,{lamp,lens:{at,radius:inner}});
  const u=unit(cross(n,Math.abs(n[1])<.9?[0,1,0]:[1,0,0])),v=cross(n,u),rise=inner*.10;
  const corner=(p,share)=>({p,n:unit(add(n,minus(p,at),share*.2/inner)),uv:[dot(minus(p,at),u),dot(minus(p,at),v)]});
  const rings=[.55,1].map(share=>circle(add(at,n,.0018+rise*(1-share**2)),n,inner*share,sides).map(p=>corner(p,share))),top=corner(add(at,n,.0018+rise),0);
  const face3=(...corners)=>{const [a,b,c]=corners;return {object,texture:null,colour,corners:dot(cross(minus(b.p,a.p),minus(c.p,a.p)),n)>0?corners:[a,c,b]};};
  for(let k=0;k<sides;k++){const m=(k+1)%sides,[i,o]=rings;out.push(face3(top,i[k],i[m]),face3(i[k],o[k],o[m]),face3(i[k],o[m],i[m]));}
  return out;
}

const NOSE=n=>n[0]<-.5;
/** Which pieces of the nose leg are lamps: by the place of their middle, upstream metres after aircraft-fit.mjs. */
const ON_LEG=[["takeoff",[2.895,-2.213,.185],.10],["taxi",[2.926,-2.193,-.204],.055],["turnoff",[2.897,-2.744,.186],.10],["turnoff",[2.897,-2.744,-.185],.10]];
/** Returns {triangles, made}: the upstream triangles without their lamps, and ours. */
export function lamps(triangles){
  const gone=new Set(),made=[],legs=piecesOf(triangles.filter(t=>t.object==="NLGFitting"));
  for(const [lamp,place,depth] of ON_LEG){
    const piece=legs.find(g=>g.list.length>40&&length(minus(g.low.map((x,k)=>(x+g.high[k])/2),place))<.02);if(!piece)throw new Error("No "+lamp+" lamp at the nose leg");
    for(const t of piece.list)gone.add(t);made.push(...unitOf("NLGFitting",lamp,lensOf(piece.list,NOSE),depth));
  }
  for(const [object,lamp] of [["LightWingL","landingLeft"],["LightWingR","landingRight"]]){
    const list=triangles.filter(t=>t.object===object);if(!list.length)throw new Error("No "+object);
    for(const t of list)gone.add(t);made.push(...unitOf(object,lamp,lensOf(list,n=>n[1]<-.5),.115)); // stowed: the glass looks down
  }
  return {triangles:triangles.filter(t=>!gone.has(t)),made};
}
/** Colour of the glass of such a lamp: the mirror behind it, brighter outwards, with flutes and the bulb in the middle. */
export function lensColour({at,radius},p,out){
  const d=minus(p,at),r=length(d)/radius,flute=.5+.5*Math.cos(d[1]*2*Math.PI/.026),mirror=r<.13?238:r<.21?70:r>.95?52:128+70*r+26*flute;
  out[0]=mirror;out[1]=mirror*1.005;out[2]=mirror*1.02;
}
