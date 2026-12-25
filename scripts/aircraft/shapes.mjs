// SPDX-License-Identifier: GPL-2.0-only
// Shapes made by script: skins between sections, tubes, boxes and rings. nose.mjs, cowls.mjs and accessories.mjs build with it.
export const add=(p,d,k)=>p.map((x,i)=>x+d[i]*k),minus=(p,q)=>p.map((x,i)=>x-q[i]),dot=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2];
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],length=v=>Math.hypot(...v),unit=v=>{const l=length(v);return v.map(x=>x/l);};
export const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
/** Colour as the painter reads it (colour*170+20 in sRGB), with roughness and metalness. */
export const colour=(rgb,finish,material)=>Object.assign(rgb,{material,finish});

/**
 * Faces between neighbouring sections, each a list of points in the same order. round: the last section joins the first.
 * closed: the last point of a section joins its first. smooth: no creases from one section to the next, only between the
 * strips; soft: none between the strips either, as on a tube. Neighbours then share their corners. Texture coordinates are
 * metres on the unrolled shape.
 */
export function loft(object,paint,sections,{round=false,closed=false,smooth=false,soft=false,from=0}={}){
  const out=[],rows=round?[...sections,sections[0]]:sections,columns=rows[0].length+(closed?1:0);let u=from;
  const count=rows.length-1,face=(i,k)=>{const a=rows[i-1],b=rows[i],n=a.length;return unit(cross(minus(b[k%n],a[k-1]),minus(b[k-1],a[k%n])));};
  const between=(i,k)=>{const j=round?(i-1+count)%count+1:Math.max(1,Math.min(count,i));return face(j,k);}; // the face before section i-1 of a ring is the last one
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i],n=a.length,wide=a.reduce((s,p,k)=>s+length(minus(b[k],p)),0)/n;let v=0;
    for(let k=1;k<columns;k++){
      const q=[a[k-1],a[k%n],b[k%n],b[k-1]],high=length(minus(q[1],q[0])),uv=[[u,v],[u,v+high],[u+wide,v+high],[u+wide,v]];v+=high;
      // The corners of this face: at section i-1 or i, on the side of strip k-1 or k+1.
      const around=(j,m)=>soft?unit(add(between(j,k),between(j,(m-1+n)%n+1),1)):between(j,k);
      const normals=[[-1,-1],[-1,1],[1,1],[1,-1]].map(([along,m])=>smooth?unit(add(around(i,k+m),around(i+along,k+m),1)):around(i,k+m));
      for(const list of [[0,1,2],[0,2,3]]){
        if(length(cross(minus(q[list[1]],q[list[0]]),minus(q[list[2]],q[list[0]])))<1e-9)continue;
        out.push({object,texture:null,colour:paint,corners:list.map(c=>({p:q[c],n:normals[c],uv:uv[c]}))});
      }
    }
    u+=wide;
  }
  return out;
}
/** Metres: the side of a cover begins this far below the skin, behind its seal (seals.mjs), or its bright edge would show in the closed joint. */
export const BELOW=.0036;
/** Shapes are described from outside; this turns faces that look inwards. */
export const facing=(list,outwards)=>list.map(t=>{
  const [a,b,c]=t.corners,n=cross(minus(b.p,a.p),minus(c.p,a.p));
  const out=dot(n,outwards(t))>=0,right=k=>({...k,n:dot(k.n,n)>=0===out?k.n:k.n.map(x=>-x)});
  return {...t,corners:(out?[a,b,c]:[a,c,b]).map(right)};
});

/** A colour of our own, sRGB 0 to 255, instead of one of the upstream model. */
export const paintOf=(rgb,finish,material)=>Object.assign(rgb.map(x=>x/255),{rgb,material,finish});
/** Cuts triangles where side(p), a linear function, is 0: [those below, those above]. Neighbours get the same new corners. */
export function split(triangles,side){
  const out=[[],[]],first=(a,b)=>{for(let k=0;k<3;k++)if(a.p[k]!==b.p[k])return a.p[k]<b.p[k];return true;};
  const between=(a,b)=>{
    if(!first(a,b))return between(b,a);
    const f=side(a.p),t=f/(f-side(b.p)),blend=k=>a[k].map((x,i)=>x+(b[k][i]-x)*t);return {p:blend("p"),n:unit(blend("n")),uv:blend("uv")};
  };
  for(const t of triangles){
    const value=t.corners.map(c=>{const v=side(c.p);return Math.abs(v)<1e-6?0:v;});
    if(value.every(v=>v<=0)||value.every(v=>v>=0)){out[value.some(v=>v>0)?1:0].push(t);continue;}
    for(const [i,sign] of [[0,-1],[1,1]]){
      const polygon=[];
      t.corners.forEach((a,k)=>{const b=t.corners[(k+1)%3],u=value[k],v=value[(k+1)%3];if(u*sign>=0)polygon.push(a);if(u*v<0)polygon.push(between(a,b));});
      for(let k=1;k<polygon.length-1;k++)out[i].push({...t,corners:[polygon[0],polygon[k],polygon[k+1]]});
    }
  }
  return out;
}
const spine=sections=>sections.map(s=>s.reduce((q,x)=>add(q,x,1/s.length),[0,0,0]));
/** A closed body through sections that go around it, with flat ends. */
export function solid(object,paint,sections,options={}){
  const middles=spine(sections),last=sections.length-1;
  const away=t=>{
    const p=t.corners.reduce((s,c)=>add(s,c.p,1/3),[0,0,0]);let best=null,near=1e9;
    for(let i=1;i<=last;i++){const d=minus(middles[i],middles[i-1]),k=Math.max(0,Math.min(1,dot(minus(p,middles[i-1]),d)/dot(d,d))),q=add(middles[i-1],d,k),l=length(minus(p,q));if(l<near){near=l;best=q;}}
    return minus(p,best);
  };
  const cap=(s,way)=>{
    const n=unit(way),u=unit(minus(s[1],s[0])),v=cross(n,u),uv=p=>[10+dot(minus(p,s[0]),u),dot(minus(p,s[0]),v)];
    return facing(s.slice(2).map((_,k)=>({object,texture:null,colour:paint,corners:[s[0],s[k+1],s[k+2]].map(p=>({p,n,uv:uv(p)}))})).filter(t=>length(cross(minus(t.corners[1].p,t.corners[0].p),minus(t.corners[2].p,t.corners[0].p)))>1e-9),()=>way);
  };
  return [...facing(loft(object,paint,sections,{closed:true,...options}),away),...cap(sections[0],minus(middles[0],middles[1])),...cap(sections[last],minus(middles[last],middles[last-1]))];
}
/** Points around `at`, square to the direction `way`. */
export function circle(at,way,radius,sides){
  const w=unit(way),u=unit(cross(w,Math.abs(w[1])<.9?[0,1,0]:[1,0,0])),v=cross(w,u);
  return Array.from({length:sides},(_,k)=>{const f=(k+.5)/sides*2*Math.PI;return add(add(at,u,Math.cos(f)*radius),v,Math.sin(f)*radius);});
}
const FACET=.0012; // metres that a side of a bar may be off the round
/** Round bar from a to b; radii at shares of the way: [[share, radius], ...]. `sides` at most, fewer on thin ones. */
export function rod(object,paint,a,b,radii,sides=10){
  const widest=Math.max(...radii.map(([,r])=>r)),enough=Math.max(6,Math.ceil(Math.PI/Math.acos(Math.max(0,1-FACET/widest))));
  return solid(object,paint,radii.map(([k,r])=>circle(mix(a,b,k),minus(b,a),r,Math.min(sides,enough))),{soft:true});
}
/** The points without those that lie on the straight line between their neighbours, closer than `off`. */
function bends(line,off){
  const keep=[line[0]];
  for(let from=0,i=2;i<=line.length;i++){
    const a=line[from],way=i<line.length&&unit(minus(line[i],a));
    if(!way||line.slice(from+1,i).some(p=>{const v=minus(p,a);return length(add(v,way,-dot(v,way)))>off;})){from=i-1;keep.push(line[from]);}
  }
  return keep;
}
/** Smooth pipe through points. */
export function pipe(object,paint,points,radius,sides=6,step=.09){
  let line=[];const n=points.length;
  for(let i=1;i<n;i++){
    const [a,b,c,d]=[points[Math.max(0,i-2)],points[i-1],points[i],points[Math.min(n-1,i+1)]],pieces=Math.max(1,Math.round(length(minus(c,b))/step));
    for(let k=i===1?0:1;k<=pieces;k++){const t=k/pieces,t2=t*t,t3=t2*t;line.push([0,1,2].map(q=>.5*(2*b[q]+(c[q]-a[q])*t+(2*a[q]-5*b[q]+4*c[q]-d[q])*t2+(3*b[q]-a[q]-3*c[q]+d[q])*t3)));}
  }
  line=bends(line,.0015);let u=null;
  const sections=line.map((p,i)=>{
    const way=unit(minus(line[Math.min(line.length-1,i+1)],line[Math.max(0,i-1)]));u=u?unit(add(u,way,-dot(u,way))):unit(cross(way,Math.abs(way[0])<.9?[1,0,0]:[0,1,0]));const v=cross(way,u);
    return Array.from({length:sides},(_,k)=>{const f=k/sides*2*Math.PI;return add(add(p,u,Math.cos(f)*radius),v,Math.sin(f)*radius);});
  });
  return solid(object,paint,sections,{smooth:true,soft:true});
}
