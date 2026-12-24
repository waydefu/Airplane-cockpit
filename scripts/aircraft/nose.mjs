// SPDX-License-Identifier: GPL-2.0-only
// Shapes of our own around the flight deck windows: a raised frame for each of the six panes, and the wipers. Upstream
// has flat panes with nothing around them and two thin sticks. Places and lengths follow the upstream model; widths,
// heights and the form of the wipers are by eye (示意): Airbus does not publish them.
import {partOfObject} from "../../src/aircraft-parts.mjs";
import {buildBvh,trace} from "../raytrace.mjs";
import {add,colour,cross,dot,facing,length,loft,minus,mix,unit} from "./shapes.mjs";

const FRAME=colour([.20,.215,.235],[.42,.35],"frame"),LIP=colour([.02,.02,.025],[.92,0],"seal"),METAL=colour([.30,.31,.33],[.40,.55],"wiper"),RUBBER=colour([.02,.02,.025],[.85,0],"wiper");

// ---------------------------------------------------------------- frames

const WIDTH=.044,HIGH=.0035,OVER=.005,CORNER=.035,PIECE=.2; // metres: width, height, share that covers the glass, rounding, longest straight piece
/** Outline of each pane: the edges of the glass that belong to one triangle only, in order. */
function panes(glass){
  const key=p=>p.map(x=>Math.round(x*2000)).join(),next=new Map(),point=new Map(),edges=new Set();
  for(const t of glass)t.corners.forEach((c,k)=>{point.set(key(c.p),c.p);edges.add(key(c.p)+"|"+key(t.corners[(k+1)%3].p));});
  for(const e of edges){const [a,b]=e.split("|");if(!edges.has(b+"|"+a))next.set(a,b);}
  const out=[];
  while(next.size){
    const loop=[];let k=next.keys().next().value;
    while(next.has(k)){loop.push(point.get(k));const n=next.get(k);next.delete(k);k=n;}
    out.push(loop);
  }
  return out;
}
const toSegment=(p,a,b)=>{const d=minus(b,a),t=Math.max(0,Math.min(1,dot(minus(p,a),d)/dot(d,d)));return length(minus(p,add(a,d,t)));};
const toLoop=(p,loop)=>Math.min(...loop.map((a,k)=>toSegment(p,a,loop[(k+1)%loop.length])));

/** glass: the triangles of the windscreen; skin: everything around it that a frame can lie on. */
export function windowFrames(glass,skin){
  const bvh=buildBvh(Float32Array.from([...glass,...skin].flatMap(t=>t.corners.flatMap(c=>c.p)))),hit={},all=panes(glass),out=[];
  if(all.length!==6)throw new Error("Six flight deck windows expected, not "+all.length);
  for(const loop of all){
    const middle=loop.reduce((s,p)=>add(s,p,1/loop.length),[0,0,0]);
    const n=unit(loop.reduce((s,p,k)=>add(s,cross(minus(p,middle),minus(loop[(k+1)%loop.length],middle)),1),[0,0,0]));
    // Round corners, and enough points along the edges to follow the fuselage.
    const line=[];
    loop.forEach((p,k)=>{
      const a=loop.at(k-1),b=loop[(k+1)%loop.length],cut=q=>mix(p,q,Math.min(CORNER,length(minus(q,p))*.45)/length(minus(q,p))),s=cut(a),e=cut(b);
      for(const t of [0,.5,1])line.push(mix(mix(s,p,t),mix(p,e,t),t));
      const f=mix(b,p,Math.min(CORNER,length(minus(p,b))*.45)/length(minus(p,b))),pieces=Math.ceil(length(minus(f,e))/PIECE);
      for(let i=1;i<pieces;i++)line.push(mix(e,f,i/pieces));
    });
    const others=all.filter(l=>l!==loop);
    /** The skin or glass below or above a point, seen along the normal of the pane. */
    const settle=(p,height)=>add(p,n,trace(bvh,...add(p,n,.12),...n.map(x=>-x),.3,hit)?.12-hit.t+height:height);
    // Two frames share the space between their panes; the width changes slowly along the edge.
    const room=line.map(p=>Math.min(WIDTH,Math.min(...others.map(l=>toLoop(p,l)))/2-.0015));
    for(let k=0;k<line.length*2;k++)for(const [i,j] of [[k,k+1],[-k,-k-1]].map(q=>q.map(x=>((x%line.length)+line.length)%line.length)))
      room[j]=Math.min(room[j],room[i]+.1*length(minus(line[j],line[i])));
    const sections=line.map((p,k)=>{
      const along=unit(minus(line[(k+1)%line.length],line.at(k-1))),side=unit(cross(along,n)); // away from the glass
      const wide=room[k];
      return [settle(add(p,side,-OVER),.0004),settle(add(p,side,-OVER+.002),HIGH),settle(add(p,side,wide-.004),HIGH),settle(add(p,side,wide),-.0015)];
    });
    // The step down to the glass is 3 mm wide: in the grey of the frame it shone as a dashed line at night. It is a black seal, with a chart of its own.
    const lip=sections.map(s=>s.slice(0,2)),face=sections.map(s=>s.slice(1));
    for(const [paint,strip,from] of [[LIP,lip,40],[FRAME,face,0]])out.push(...facing(loft("WindowFrames",paint,strip,{round:true,smooth:true,from}),()=>n));
  }
  return out;
}

// ---------------------------------------------------------------- wipers

// Upstream: blade from tip to tip and its middle, at the left wiper.
const BLADE=[[-.827,.3935,.304],[-.502,.4290,.843]];
const SPREAD=.028; // metres between the arm and the thin rod beside it that keeps the blade parallel
/** Both wipers at rest, just below the glass. below: everything they lie on, triangles. */
export function wipers(below){
  const bvh=buildBvh(Float32Array.from(below.flatMap(t=>t.corners.flatMap(c=>c.p)))),hit={},out=[];
  for(const [name,sign] of [["WindshildWiperL",1],["WindshildWiperR",-1]]){
    const {pivot,axis}=partOfObject(name),up=axis.map(x=>-x),flat=v=>add(v,up,-dot(v,up));
    /** `side` metres beside and `height` metres above the glass at a point of the wiper's plane. */
    const [a,b]=BLADE.map(p=>[p[0],p[1],p[2]*sign]),middle=mix(a,b,.5),run=unit(flat(minus(b,a))),beside=cross(up,run);
    const ground=p=>{
      const start=add(p,up,.1),t=trace(bvh,...start,...axis,.3,hit)?hit.t:null;
      return t===null?null:.1-t+dot(minus(p,middle),up);
    };
    const base=Math.max(...[.12,.3,.5,.7,.88].map(t=>ground(mix(a,b,t))).filter(x=>x!==null)); // height of what lies below the blade, above the plane through the blade
    const place=(p,along,side,height,way=run,off=beside)=>add(add(add(p,way,along),off,side),up,height-dot(minus(p,middle),up)+base);
    const half=length(minus(b,a))/2,box=(p,along,side,w,low,high,way,off)=>[[-w/2,low],[-w/2,high],[w/2,high],[w/2,low]].map(([x,h])=>place(p,along,side+x,h,way,off));
    const solid=(paint,sections)=>{
      const m=sections.flat().reduce((s,p)=>add(s,p,1/sections.flat().length),[0,0,0]);
      const tube=loft(name,paint,sections,{closed:true}),end=s=>[0,1].map(k=>({object:name,texture:null,colour:paint,corners:[0,k+1,k+2].map(c=>({p:s[c],n:up,uv:[c===0||c===3?3:3.01,c<2?.5:.51]}))}));
      const centre=t=>{ // the middle of the shape beside this face: the nearest point of the line through all sections
        const p=mix(mix(t.corners[0].p,t.corners[1].p,.5),t.corners[2].p,1/3);let best=m,near=1e9;
        const spine=sections.map(s=>s.reduce((q,x)=>add(q,x,1/s.length),[0,0,0]));
        for(let i=1;i<spine.length;i++){const d=minus(spine[i],spine[i-1]),k=Math.max(0,Math.min(1,dot(minus(p,spine[i-1]),d)/dot(d,d))),q=add(spine[i-1],d,k),l=length(minus(p,q));if(l<near){near=l;best=q;}}
        return minus(p,best);
      };
      const ends=sections[0].length===4?[...end(sections[0]).map(t=>[t,minus(sections[0][0],sections[1][0])]),...end(sections.at(-1)).map(t=>[t,minus(sections.at(-1)[0],sections.at(-2)[0])])]:[];
      out.push(...facing(tube,centre),...ends.flatMap(([t,way])=>facing([t],()=>way)));
    };
    // The rubber lip, wider at the top, in the metal strip that holds it.
    solid(RUBBER,[-half,-half/2,0,half/2,half].map(x=>[[-.002,.001],[-.0045,.014],[.0045,.014],[.002,.001]].map(([s,h])=>place(middle,x,s,h))));
    solid(METAL,[-half+.012,0,half-.012].map((x,i)=>box(middle,x,0,i===1?.013:.009,.014,i===1?.020:.017)));
    // Bridge that spreads the force of the arm.
    solid(METAL,[-.17,-.06,.06,.17].map((x,i)=>box(middle,x,0,.011,i===0||i===3?.016:.022,i===0||i===3?.022:.031)));
    // Arm and rod from the spindle to the bridge.
    const foot=add(pivot,up,dot(minus(middle,pivot),up)),reach=flat(minus(middle,foot)),far=length(reach),way=unit(reach),off=cross(up,way);
    solid(METAL,[[-.02,.020,.020,.031],[.05,.026,.022,.035],[far*.55,.019,.027,.038],[far+.012,.013,.026,.035]].map(([x,w,low,high])=>box(foot,x,0,w,low,high,way,off)));
    const lift=SPREAD*sign;
    solid(METAL,[[0,.022],[far*.55,.028],[far-.03,.026]].map(([x,h],i)=>[0,1,2,3].map(k=>{const f=k/4*2*Math.PI;return place(foot,x,(i===2?.4:1)*lift+Math.cos(f)*.0035,h+Math.sin(f)*.0035,way,off);})));
    // Spindle: a short round post through the skin.
    const ring=(r,h)=>Array.from({length:12},(_,k)=>{const f=k/12*2*Math.PI;return add(add(place(foot,0,0,h,way,off),way,Math.cos(f)*r),off,Math.sin(f)*r);});
    const post=loft(name,METAL,[ring(.021,-.03),ring(.021,.030),ring(.015,.036),ring(.0001,.036)],{closed:true,from:4});
    const heart=place(foot,0,0,.02,way,off);out.push(...facing(post,t=>minus(mix(t.corners[0].p,t.corners[2].p,.5),heart)));
  }
  return out;
}
