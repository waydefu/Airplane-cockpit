// SPDX-License-Identifier: GPL-2.0-only
// The rubber seal around an opening, just under the skin on both sides of the joint. A real frame has one to keep the
// weather out. Here it also closes the joint from behind: the cover and the skin are placed by two sums, whose rounding
// leaves single points open however well the edges match. Width and depth are by eye (示意).
import {mainEdges} from "./seams.mjs";
import {add,cross,dot,facing,length,minus,mix,paintOf,unit} from "./shapes.mjs";

const RUBBER=paintOf([14,15,16],[.85,0],"rubber"),UNDER=.002,OUTWARDS=.012,INWARDS=.018;
const key=p=>p.map(x=>Math.round(x*500)).join();
/** Middle of a patch of skin, and the normals at its corners by place. */
export function patchOf(list){
  const normal=new Map(),centre=[0,0,0];
  for(const t of list)for(const c of t.corners){normal.set(key(c.p),c.n);c.p.forEach((x,k)=>{centre[k]+=x/list.length/3;});}
  return {centre,normalAt:p=>normal.get(key(p))};
}
/** The edges one after the other, each turned to begin where the last one ended, if there is one that does. */
function inOrder(edges){
  const left=new Set(edges),out=[];
  while(left.size){
    const end=out.length&&key(out.at(-1)[1]),next=[...left].find(e=>e.some(p=>key(p)===end))??[...left][0];
    left.delete(next);out.push(key(next[1])===end?[next[1],next[0]]:next);
  }
  return out;
}
/** Seals along the edges of the cover made of these triangles, mitred at the corners. object: function (edge) to what carries it, "" for none. under: how far below the skin; more where that bends beside the joint, or the flat rubber comes through. */
export function seals(cover,object,under=UNDER){
  const {centre,normalAt}=patchOf(cover),out=[],corners=new Map(),ring=inOrder(mainEdges(cover)).filter(([a,b])=>key(a)!==key(b));let run=80;
  for(const [a,b] of ring){
    const v=unit(cross(minus(b,a),normalAt(a))),away=dot(v,minus(mix(a,b,.5),centre))<0?v.map(x=>-x):v;
    for(const p of [a,b])corners.set(key(p),[...(corners.get(key(p))??[]),away]);
  }
  const mitre=p=>{const all=corners.get(key(p)),m=unit(all.reduce((s,v)=>add(s,v,1)));return m.map(x=>x/Math.max(.6,dot(m,all[0])));};
  for(const edge of ring){
    const [a,b]=edge,on=object(edge),l=length(minus(b,a));if(!on)continue;
    const at=(p,d,x)=>({p:add(add(p,normalAt(p),-under),mitre(p),d),n:normalAt(p),uv:[x,d+INWARDS]}),q=[at(a,-INWARDS,run),at(b,-INWARDS,run+l),at(b,OUTWARDS,run+l),at(a,OUTWARDS,run)];
    out.push(...facing([[0,1,2],[0,2,3]].map(f=>({object:on,texture:null,colour:RUBBER,corners:f.map(k=>q[k])})),()=>normalAt(a)));run+=l;
  }
  return out;
}
