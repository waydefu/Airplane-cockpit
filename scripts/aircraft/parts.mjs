// SPDX-License-Identifier: GPL-2.0-only
// Changes to upstream objects before they become triangles: tyres of the published size, and one object for every slat.

/** Tyre radius and width in metres (46×17R20 and 30×8.8R15, Airbus Aircraft Characteristics 7-2-0), and the upstream ones. */
const TYRES={MLGWheels:{radius:.5842,width:.432,was:[.55,.388],rim:.27},NLGWheels:{radius:.381,width:.2235,was:[.376,.224],rim:.215}};
const ease=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
/**
 * Tyres grow, their rims and axles stay: a loaded tyre reaches a little into the apron, which hides the part that a real
 * one presses flat. So the wheel can still turn.
 */
export function roundTyres(objects){
  for(const o of objects){
    const size=TYRES[o.name.replace(/[LR]$/,"")];if(!size||!/Wheels[LR]?$/.test(o.name))continue;
    const range=k=>{const v=o.verts.map(p=>p[k]);return (Math.min(...v)+Math.max(...v))/2;},[x,y,z]=[0,1,2].map(range),{radius,width,was,rim}=size;
    const outer=o.verts.filter(p=>p[2]>z),centre=(Math.min(...outer.map(p=>p[2]))+Math.max(...outer.map(p=>p[2])))/2-z;
    o.verts=o.verts.map(p=>{
      const r=Math.hypot(p[0]-x,p[1]-y),k=r>rim?(rim+(r-rim)*(radius-rim)/(was[0]-rim))/r:1,middle=z+Math.sign(p[2]-z)*centre;
      return [x+(p[0]-x)*k,y+(p[1]-y)*k,middle+(p[2]-middle)*(1+(width/was[1]-1)*ease(rim-.02,rim+.025,r))];
    });
  }
}

const GAP=.005; // metres each slat is shorter at a joint
/**
 * Upstream moves everything outboard of the engine as one slat, but models four closed bodies that touch. Each becomes an
 * object of its own, SlatL2 to SlatL5 from the engine outwards, with its share of the tracks and a gap to its neighbour.
 */
export function splitSlats(objects){
  return objects.flatMap(o=>{
    if(!/^Slat[LR]2$/.test(o.name))return [o];
    const parent=o.verts.map((_,i)=>i),find=i=>{while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i;},key=p=>p.map(x=>Math.round(x*5000)).join();
    for(const f of o.faces)for(const r of f.refs)parent[find(r[0])]=find(f.refs[0][0]);
    const pieces=new Map();
    for(const f of o.faces){const k=find(f.refs[0][0]);if(!pieces.has(k))pieces.set(k,{faces:[],used:new Set()});const q=pieces.get(k);q.faces.push(f);for(const r of f.refs)q.used.add(r[0]);}
    const outwards=q=>{let s=0;for(const i of q.used)s+=Math.abs(o.verts[i][2]);return s/q.used.size;};
    const list=[...pieces.values()].sort((a,b)=>outwards(a)-outwards(b)),bodies=list.filter(q=>q.faces.length>30);
    if(bodies.length!==4)throw new Error(o.name+": four slat bodies expected, not "+bodies.length);
    const mean=points=>[0,1,2].map(k=>points.reduce((s,p)=>s+p[k],0)/points.length),verts=[...o.verts];
    const joints=bodies.slice(1).map((q,i)=>{
      const before=new Set([...bodies[i].used].map(v=>key(o.verts[v]))),shared=[...q.used].filter(v=>before.has(key(o.verts[v])));
      if(shared.length<8)throw new Error(o.name+": slats "+(i+2)+" and "+(i+3)+" do not meet");
      const all=new Set(shared.map(v=>key(o.verts[v])));
      for(const [body,way] of [[bodies[i],-1],[q,1]])for(const v of body.used)if(all.has(key(o.verts[v]))){
        const from=mean(bodies[i].faces.flatMap(f=>f.refs.map(r=>o.verts[r[0]]))),to=mean(q.faces.flatMap(f=>f.refs.map(r=>o.verts[r[0]]))),l=Math.hypot(...to.map((x,k)=>x-from[k]));
        verts[v]=o.verts[v].map((x,k)=>x+(to[k]-from[k])/l*GAP*way);
      }
      return Math.abs(mean(shared.map(v=>o.verts[v]))[2]);
    });
    const faces=[[],[],[],[]];
    for(const q of list)faces[bodies.includes(q)?bodies.indexOf(q):joints.filter(z=>outwards(q)>z).length].push(...q.faces);
    return faces.map((f,i)=>({...o,name:o.name.slice(0,5)+(i+2),verts,faces:f}));
  });
}
