// SPDX-License-Identifier: GPL-2.0-only
// Makes round things round. The upstream model draws tyres with 20 corners and the engine inlet with 44, which shows
// from a few metres. Here their edges are cut into pieces and the new corners are moved onto the curve. What happens to
// an edge depends on its two ends alone, so neighbouring triangles, also of different objects, never come apart.

/** Largest distance between the straight edges and the true curve, metres: from 3 m a pixel is 2.3 mm (45 degrees over 1080 pixels). */
export const OUTLINE_ERROR=.0022;

/** Cutting stops after so many rounds. Both sides of an edge see it in the same round. */
const DEPTH=4;
const lerp=(a,b,t)=>a+(b-a)*t;
/** Place in the frame of an axis: [along, radius, angle], and the normal as [along, outwards, around]. */
function frame(axis){
  const {at,direction:d}=axis;
  const u=Math.abs(d[1])<.9?[0,1,0]:[1,0,0],k=u[0]*d[0]+u[1]*d[1]+u[2]*d[2],e=u.map((x,i)=>x-k*d[i]),l=Math.hypot(...e),a=e.map(x=>x/l);
  const b=[d[1]*a[2]-d[2]*a[1],d[2]*a[0]-d[0]*a[2],d[0]*a[1]-d[1]*a[0]],dot=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2];
  return {
    into({p,n}){
      const r=p.map((x,i)=>x-at[i]),y=dot(r,a),z=dot(r,b),angle=Math.atan2(z,y),c=Math.cos(angle),s=Math.sin(angle),ny=dot(n,a),nz=dot(n,b);
      return {place:[dot(r,d),Math.hypot(y,z),angle],normal:[dot(n,d),ny*c+nz*s,nz*c-ny*s]};
    },
    out([along,radius,angle],[nd,nr,nt]){
      const c=Math.cos(angle),s=Math.sin(angle),l=Math.hypot(nd,nr,nt)||1;
      return {p:at.map((x,i)=>x+d[i]*along+radius*(a[i]*c+b[i]*s)),n:at.map((_,i)=>(d[i]*nd+a[i]*(nr*c-nt*s)+b[i]*(nr*s+nt*c))/l)};
    }
  };
}
const before=(a,b)=>{for(let k=0;k<3;k++)if(a.p[k]!==b.p[k])return a.p[k]<b.p[k];return true;};

/**
 * axis: {at: a point, direction: unit vector, profile: true if the section through the axis is a smooth curve as well,
 * from: smaller circles than this radius stay as they are}.
 * Returns new triangles; those with short enough edges are passed on unchanged.
 */
export function roundOff(triangles,axis,error=OUTLINE_ERROR){
  const {into,out}=frame(axis),least=Math.max(error,axis.from||0);
  // Where two faces meet at a crease each has a normal of its own; both must see the same straight section there.
  const edge=(a,b)=>[a,b].map(c=>c.p.join()).sort().join("|"),facings=new Map(),creased=new Set();
  if(axis.profile)for(const t of triangles)t.corners.forEach((a,k)=>{
    const b=t.corners[(k+1)%3],id=edge(a,b),n=before(a,b)?[...a.n,...b.n]:[...b.n,...a.n],known=facings.get(id);
    if(!known)facings.set(id,n);else if(n.some((x,i)=>Math.abs(x-known[i])>1e-6))creased.add(id);
  });
  // An edge that crosses a flat end from rim to rim is no part of a circle.
  const faces=new Map(),flat=id=>{const n=faces.get(id);return n&&n.length>1&&n.every(m=>Math.abs(m[0]*n[0][0]+m[1]*n[0][1]+m[2]*n[0][2])>.9999&&Math.abs(m[0]*axis.direction[0]+m[1]*axis.direction[1]+m[2]*axis.direction[2])>.99);};
  for(const {corners:[a,b,c]} of triangles){
    const u=b.p.map((x,i)=>x-a.p[i]),v=c.p.map((x,i)=>x-a.p[i]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n)||1;
    for(const id of [edge(a,b),edge(b,c),edge(c,a)]){if(!faces.has(id))faces.set(id,[]);faces.get(id).push(n.map(x=>x/l));}
  }
  /** For cutEdges(). */
  function between(a,b,inner){
    if(!before(a,b))return between(b,a,inner).reverse();
    const f=into(a),g=into(b);let turn=g.place[2]-f.place[2];turn-=Math.round(turn/(2*Math.PI))*2*Math.PI;
    if(!inner&&flat(edge(a,b)))return [];
    // Within a flat end nothing is bent; only its rim follows the curve, as its neighbour does.
    if(inner&&a.n[0]*b.n[0]+a.n[1]*b.n[1]+a.n[2]*b.n[2]>Math.cos(turn*.3))return [];
    const radius=Math.min(f.place[1],g.place[1]); // a spoke stays straight
    if(Math.abs(turn)>1.5)return []; // across the axis: a flat end, not a curve
    const arc=Math.abs(turn)<1e-6||radius<least?1:Math.ceil(Math.abs(turn)/(2*Math.acos(1-error/radius))-1e-6);
    // The section bulges by an eighth of its length times the turn of its normal, as a parabola does.
    let bulge=0,m=[0,0];
    if(axis.profile&&radius>=least&&!creased.has(edge(a,b))){
      const across=n=>{const l=Math.hypot(n[0],n[1])||1;return [n[0]/l,n[1]/l];},u=across(f.normal),v=across(g.normal),l=Math.hypot(u[0]+v[0],u[1]+v[1])||1;
      bulge=((v[0]-u[0])*(g.place[0]-f.place[0])+(v[1]-u[1])*(g.place[1]-f.place[1]))/8;m=[(u[0]+v[0])/l,(u[1]+v[1])/l];
      if(l<1.4)bulge=0; // a sharp corner
    }
    const pieces=Math.max(arc,Math.ceil(Math.sqrt(Math.abs(bulge)/error)-1e-6),1);
    return Array.from({length:pieces-1},(_,i)=>{
      const t=(i+1)/pieces,h=bulge*4*t*(1-t);
      return {...out([lerp(f.place[0],g.place[0],t)+m[0]*h,lerp(f.place[1],g.place[1],t)+m[1]*h,f.place[2]+turn*t],f.normal.map((x,k)=>lerp(x,g.normal[k],t))),
        uv:a.uv.map((x,k)=>lerp(x,b.uv[k],t))};
    });
  }
  return cutEdges(triangles,between);
}
/**
 * Cuts the edges of triangles and fills them again. between(a, b, inner, triangle) returns the new corners from a to b; inner:
 * an edge made here, within that triangle of the model. For the others its answer may depend on nothing but the two ends, or
 * neighbours come apart.
 */
export function cutEdges(triangles,between){
  const done=[],todo=triangles.map(t=>({t,corners:t.corners,inner:[false,false,false],depth:0}));
  while(todo.length){
    const {t,corners:c,inner,depth}=todo.pop(),cuts=[0,1,2].map(k=>depth<DEPTH?between(c[k],c[(k+1)%3],inner[k],t):[]);
    if(!cuts.some(x=>x.length)){done.push(c===t.corners?t:{...t,corners:c});continue;}
    // Two rails run from the corner opposite the least divided edge to that edge; the strips between them are filled.
    const base=[0,1,2].reduce((a,k)=>cuts[k].length<cuts[a].length?k:a,0),tip=(base+2)%3;
    const right=[...cuts[tip],c[base]],left=[...cuts[(base+1)%3].reverse(),c[(base+1)%3]];
    // Pieces of the three edges keep their kind, everything else is new.
    const lines=[[c[tip],...right],[c[tip],...left],[c[base],...cuts[base],c[(base+1)%3]]],kinds=[inner[tip],inner[(base+1)%3],inner[base]];
    const kind=(a,b)=>{const i=lines.findIndex(l=>Math.abs(l.indexOf(a)-l.indexOf(b))===1&&l.includes(a)&&l.includes(b));return i<0||kinds[i];};
    const add=(...corners)=>todo.push({t,corners,depth:depth+1,inner:corners.map((a,k)=>kind(a,corners[(k+1)%3]))});
    let i=0,j=0;add(c[tip],right[0],left[0]);
    while(i<right.length-1||j<left.length-1){
      const next=j>=left.length-1||i<right.length-1&&(i+1)/right.length<=(j+1)/left.length;
      // The last strip ends on the base with its own corners.
      if(next){add(right[i],right[i+1],left[j]);i++;}else{add(right[i],left[j+1],left[j]);j++;}
    }
    if(cuts[base].length){
      const last=todo.pop(),line=[c[base],...cuts[base],c[(base+1)%3]],apex=last.corners.find(k=>k!==c[base]&&k!==c[(base+1)%3]);
      if(!last.corners.includes(c[base])||!last.corners.includes(c[(base+1)%3]))throw new Error("cutEdges lost an edge");
      for(let k=1;k<line.length;k++)add(apex,line[k-1],line[k]);
    }
  }
  return done;
}
