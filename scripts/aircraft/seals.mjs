// SPDX-License-Identifier: GPL-2.0-only
// The rubber seal around an opening, just under the skin on both sides of the joint. A real frame has one to keep the
// weather out. Here it also closes the joint from behind: the cover and the skin are placed by two sums, whose rounding
// leaves single points open however well the edges match. Width and depth are by eye (示意).
import {mainEdges} from "./seams.mjs";
import {add,cross,dot,facing,length,minus,mix,paintOf,unit} from "./shapes.mjs";

const RUBBER=paintOf([14,15,16],[.85,0],"rubber"),UNDER=.002,OUTWARDS=.012,INWARDS=.018;
/** How far below the skin where that bends beside the joint: at 2 mm the flat rubber comes through. */
export const DEEPER=.0055;
const key=p=>p.map(x=>Math.round(x*500)).join();
/** Middle of a patch of skin, and the normals at its corners by place: where faces disagree, that of the largest. */
export function patchOf(list){
  const normal=new Map(),centre=[0,0,0];
  for(const t of list){
    const [a,b,c]=t.corners.map(q=>q.p),area=length(cross(minus(b,a),minus(c,a)));
    for(const {p,n} of t.corners){const id=key(p);if(!(normal.get(id)?.area>=area))normal.set(id,{n,area});p.forEach((x,k)=>{centre[k]+=x/list.length/3;});}
  }
  return {centre,normalAt:p=>normal.get(key(p))?.n};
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
/**
 * Where a seal comes through the skin that it lies under: [{object, at, out}], out in metres. triangles: as they are drawn, with
 * tyres and cowls rounded. Something in front of it hides it; skin closely behind it and nothing in front means
 * that it stands out. With neither it lies in an open joint, where it belongs.
 */
export function proudSeals(triangles){
  const REACH=.02,BEHIND=.015,CELL=.2,LEAST=2e-4,cells=new Map(),cell=p=>p.map(x=>Math.floor(x/CELL)),found=[];
  for(const t of triangles)if(t.texture){
    // The skin is what has a picture upstream and is no frame or inner side.
    const face={p:t.corners.map(c=>c.p),skin:t.colour.material!=="Static-Elements"&&!t.object.endsWith(".Inner")};
    const [low,high]=[Math.min,Math.max].map((f,i)=>cell([0,1,2].map(k=>f(...face.p.map(q=>q[k]))+(i?REACH:-REACH))));
    for(let i=low[0];i<=high[0];i++)for(let j=low[1];j<=high[1];j++)for(let k=low[2];k<=high[2];k++){const id=[i,j,k].join();if(!cells.has(id))cells.set(id,[]);cells.get(id).push(face);}
  }
  /** Along n from p to a face, or null beside it. */
  function hit(p,n,[a,b,c]){
    const e=minus(b,a),f=minus(c,a),h=cross(n,f),d=dot(e,h);if(Math.abs(d)<1e-12)return null;
    const s=minus(p,a),u=dot(s,h)/d,q=cross(s,e),v=dot(n,q)/d;return u<-1e-4||v<-1e-4||u+v>1.0001?null:dot(f,q)/d;
  }
  for(const t of triangles)if(t.colour===RUBBER){
    let worst=null;
    for(let i=0;i<=8;i++)for(let j=0;j<=8-i;j++){
      const w=[i/8,j/8,1-(i+j)/8],p=[0,1,2].map(k=>t.corners.reduce((s,c,m)=>s+c.p[k]*w[m],0)),{n}=t.corners[0];let covered=false,out=BEHIND;
      for(const face of cells.get(cell(p).join())||[]){const h=hit(p,n,face.p);if(h===null)continue;if(h>=-LEAST&&h<REACH)covered=true;else if(h<0&&face.skin)out=Math.min(out,-h);}
      if(!covered&&out<BEHIND&&out>(worst?.out??0))worst={object:t.object,at:p,out};
    }
    if(worst)found.push(worst);
  }
  return found.sort((a,b)=>b.out-a.out);
}
