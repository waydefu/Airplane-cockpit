// SPDX-License-Identifier: GPL-2.0-only
// Aerials, probes, drains and plates stand on the skin as pieces of their own. Where smooth.mjs bends the flat faces under
// them, by up to a centimetre, they move along: they would sink in otherwise, and the thinnest would be gone.
import {piecesOf} from "./pieces.mjs";
import {add,cross,dot,length,minus,unit} from "./shapes.mjs";

const REACH=.15,LEAST=.0005; // metres
/** Way from a point along a direction to the nearest of these faces, forwards or backwards; null without one in reach. */
function wayTo(list,from,way){
  let best=null;
  for(const {corners:[a,b,c]} of list){
    const e=minus(b.p,a.p),f=minus(c.p,a.p),p=cross(way,f),d=dot(e,p);if(Math.abs(d)<1e-12)continue;
    const s=minus(from,a.p),u=dot(s,p)/d;if(u<0||u>1)continue;
    const q=cross(s,e),v=dot(way,q)/d;if(v<0||u+v>1)continue;
    const l=dot(f,q)/d;if(Math.abs(l)<REACH&&(best===null||Math.abs(l)<Math.abs(best)))best=l;
  }
  return best;
}
/** flat, bent: all triangles before and after smoothOut(). object: whose small pieces follow its largest one. */
export function moveAlong(flat,bent,object){
  if(!bent.some(t=>t.object===object))return bent;
  const largest=list=>list.reduce((a,b)=>b.list.length>a.list.length?b:a),was=largest(piecesOf(flat.filter(t=>t.object===object))).list;
  const pieces=piecesOf(bent.filter(t=>t.object===object)),skin=largest(pieces),moved=new Map();
  for(const piece of pieces){
    if(piece===skin)continue;
    const middle=piece.low.map((x,k)=>(x+piece.high[k])/2);let near=null,least=Infinity;
    for(const t of was)for(const c of t.corners){const d=length(minus(c.p,middle));if(d<least){least=d;near=c;}}
    const way=unit(near.n),before=wayTo(was,middle,way),after=wayTo(skin.list,middle,way);
    if(before===null||after===null||Math.abs(after-before)<LEAST)continue;
    for(const t of piece.list)moved.set(t,{...t,corners:t.corners.map(c=>({...c,p:add(c.p,way,after-before)}))});
  }
  return bent.map(t=>moved.get(t)??t);
}
