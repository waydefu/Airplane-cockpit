// SPDX-License-Identifier: GPL-2.0-only
// Bends the flat faces of the upstream skin into the curve that their normals describe, so that an outline shows no
// corners from a few metres: nose, belly fairing, tail cone, wing tips. An edge gets the same new corners on both of its
// sides. One that has no neighbour stays straight, or a gap would show there. What else ends on an edge, as the frame of a
// door and its lining do, takes the new corners too: the joint is closed while the door is shut, and stays so when it opens.
import {add,cross,dot,length,minus,unit} from "./shapes.mjs";
import {cutEdges} from "./round.mjs";

/** Largest distance between a straight edge and the curve, metres. */
export const CURVE_ERROR=.0022;
const SHARP=.55; // the cosine between two normals from which an edge crosses a corner of the shape, not a curve
/** How much steeper the middle of a face may become than the flat one. Upstream normals are up to 4 degrees off, which would make a step out of a face that is long and thin. */
const TILT=.2;
const key=p=>p.map(x=>Math.round(x*1e4)).join();
const ON=5e-4; // metres off an edge within which a corner of something else lies on it
const first=(a,b)=>{for(let k=0;k<3;k++)if(a.p[k]!==b.p[k])return a.p[k]<b.p[k];return true;};

/** How far the middle of the curve from a to b lies beside that of the straight line. For an arc this is exact. */
function bulge(a,b){
  if(dot(a.n,b.n)<SHARP)return [0,0,0];
  const way=minus(b.p,a.p),u=dot(way,a.n)/2,v=-dot(way,b.n)/2;
  return [0,1,2].map(k=>-(u*a.n[k]+v*b.n[k])/4);
}
/**
 * test: which triangles take part. error: a number of metres, or a function of the middle of an edge. rims: function of the
 * middle of an edge; true where one without a neighbour may bend all the same, because nothing else ends there, and where the
 * rim of a flat face follows the curve beside it.
 */
export function smoothOut(triangles,test,error=CURVE_ERROR,rims=()=>false){
  const own=triangles.filter(test),edges=new Map(),name=(a,b)=>{const k=key(a.p),l=key(b.p);return k<l?k+"|"+l:l+"|"+k;};
  const allowed=typeof error==="function"?error:()=>error;
  for(const t of own)for(let k=0;k<3;k++){
    const a=t.corners[k],b=t.corners[(k+1)%3],id=name(a,b);if(!edges.has(id))edges.set(id,{middle:add(a.p,minus(b.p,a.p),.5),ends:[a.p,b.p],list:[]});edges.get(id).list.push(Object.assign(bulge(a,b),{n:a.n}));
  }
  // Something else may end on an edge with corners of its own. It could not follow, so that edge stays straight.
  const others=triangles.filter(t=>!test(t)),ends=others.flatMap(t=>t.corners.map(c=>c.p)).sort((a,b)=>a[0]-b[0]);
  const from=x=>{let a=0,b=ends.length;while(a<b){const m=(a+b)>>1;if(ends[m][0]<x)a=m+1;else b=m;}return a;};
  function touched([a,b]){
    const way=minus(b,a),l=length(way),low=a.map((x,k)=>Math.min(x,b[k])-ON),high=a.map((x,k)=>Math.max(x,b[k])+ON);
    for(let i=from(low[0]);i<ends.length&&ends[i][0]<=high[0];i++){
      const p=ends[i];if(p[1]<low[1]||p[1]>high[1]||p[2]<low[2]||p[2]>high[2])continue;
      const off=minus(p,a),u=dot(off,way)/l;if(u>.002&&u<l-.002&&length(add(off,way,-u/l))<ON)return true;
    }
    return false;
  }
  const flatRim=list=>{const [curve,face]=length(list[0])>length(list[1])?list:[list[1],list[0]];return dot(curve.n,face.n)<.95&&length(face)<length(curve)*.2&&add(curve,face.n,-dot(curve,face.n));};
  for(const [id,{list,middle,ends}] of edges)edges.set(id,touched(ends)?null:list.length===2?rims(middle)&&flatRim(list)||list[0].map((x,k)=>(x+list[1][k])/2):list.length===1&&rims(middle)?list[0]:null);
  // Takes from the larger of two curves in a face until they agree. Less curve is always possible, and both sides of an edge see it.
  for(let again=true,round=0;again&&round<20;round++){
    again=false;
    for(const t of own){
      const sides=t.corners.map((a,k)=>{const b=t.corners[(k+1)%3];return {id:name(a,b),way:minus(b.p,a.p)};});
      for(let k=0;k<3;k++){
        const pair=[sides[k],sides[(k+1)%3]],[p,q]=pair.map(e=>edges.get(e.id)||[0,0,0]),[l,m]=pair.map(e=>length(e.way)),apart=length(cross(pair[0].way,pair[1].way))/Math.max(l,m,1e-9)/2;
        const over=length(minus(p,q))-TILT*apart,large=length(p)>length(q)?0:1,size=length(large?q:p);if(over<1e-5||size<1e-5)continue;
        edges.set(pair[large].id,(large?q:p).map(x=>x*Math.max(0,1-over/size)));again=true;
      }
    }
  }
  // Within a face the new corners lie on the one surface that its three edges span: 4uv, 4vw and 4wu times their curves.
  const none=[0,0,0],shares=(t,c)=>{const k=t.corners.indexOf(c);return k<0?c.shares:[0,1,2].map(i=>+(i===k));};
  const onSurface=(t,w)=>t.corners.reduce((p,c,k)=>{const l=(k+1)%3;return add(add(p,c.p,w[k]),edges.get(name(c,t.corners[l]))||none,4*w[k]*w[l]);},none);
  const between=(a,b,inner,t)=>{
    if(!first(a,b))return between(b,a,inner,t).reverse();
    const half=(k,l)=>k.map((x,n)=>(x+l[n])/2),of=[shares(t,a),shares(t,b)];
    const away=inner?minus(onSurface(t,half(...of)),half(a.p,b.p)):edges.get(name(a,b));if(!away)return [];
    const pieces=Math.ceil(Math.sqrt(length(away)/allowed(half(a.p,b.p)))-1e-6);
    return Array.from({length:Math.max(0,pieces-1)},(_,i)=>{
      const u=(i+1)/pieces,h=4*u*(1-u),blend=(k,l)=>k.map((x,n)=>x+(l[n]-x)*u);
      return {p:add(blend(a.p,b.p),away,h),n:unit(blend(a.n,b.n)),uv:blend(a.uv,b.uv),shares:blend(...of)};
    });
  };
  const follows=t=>t.corners.some((a,k)=>edges.get(name(a,t.corners[(k+1)%3])));
  return [...others.filter(t=>!follows(t)),...cutEdges(others.filter(follows),between),...cutEdges(own,between)];
}
