// SPDX-License-Identifier: GPL-2.0-only
// Cuts the radome, the APU doors and the covers of the ground service points out of the upstream skin, and makes what is
// behind them. Places and sizes of the connections are published (src/service-parts.mjs); all shapes are by eye (示意).
import {HATCHES,RADOME,bayId,hatchId} from "../../src/service-parts.mjs";
import {PALE,RED,STEEL} from "./cowls.mjs";
import {mend} from "./mend.mjs";
import {piecesOf} from "./pieces.mjs";
import {DEEPER,patchOf,seals} from "./seals.mjs";
import {mainEdges,outline,rings} from "./seams.mjs";
import {BELOW,add,circle,cross,dot,facing,length,loft,minus,mix,paintOf,pipe,rod,solid,split,unit} from "./shapes.mjs";

const PRIMER=paintOf([143,146,118],[.62,0],"primer"),EDGE=paintOf([150,153,156],[.45,.3],"cover edge"),CAST=paintOf([150,152,152],[.48,.85],"cast"),PLATE=paintOf([94,98,102],[.5,.1],"panel"),
  DARK=paintOf([30,31,32],[.8,0],"rubber"),BRASS=paintOf([176,146,92],[.38,.95],"brass"),HOT=paintOf([122,112,102],[.46,.85],"hot metal"),WHITE=paintOf([206,207,204],[.5,0],"white"),SHELL=paintOf([188,184,168],[.6,0],"composite"),
  GLASS=paintOf([18,22,24],[.12,0],"gauge"),LAMP=paintOf([188,120,30],[.3,0],"amber"),BLUE=paintOf([50,84,140],[.5,0],"blue"),GREEN=paintOf([54,112,70],[.5,0],"green"),YELLOW=paintOf([196,164,52],[.5,0],"yellow"),
    WIRE=paintOf([60,58,54],[.78,0],"harness");
const middle=t=>t.corners.reduce((s,c)=>add(s,c.p,1/3),[0,0,0]);

/** Skin of the same shape, further in, seen from inside; and a band along the edge from the outer to the inner one. */
function innerSide(object,cover,thick,paint){
  // Without the small things that stand on it: their inner sides would stand outside.
  const {list}=piecesOf(cover).reduce((a,b)=>b.list.length>a.list.length?b:a);
  const at=c=>add(c.p,c.n,-thick),out=list.map(t=>({object,texture:null,colour:paint,corners:[t.corners[0],t.corners[2],t.corners[1]].map(c=>({p:at(c),n:c.n.map(x=>-x),uv:[c.p[0],c.p[2]+c.p[1]*.01]}))}));
  const {centre,normalAt}=patchOf(list);
  // A drain pipe goes through one of the doors: its hole is closed on the inside.
  for(const hole of rings(outline(list)).slice(1)){
    const m=hole.map(([a,b])=>mix(a,b,.5)).reduce((s,p)=>add(s,p,1/hole.length),[0,0,0]),n=normalAt(hole[0][0]),q=p=>add(p,n,-thick);
    out.push(...facing(hole.map(([a,b])=>({object,texture:null,colour:CAST,corners:[m,a,b].map(p=>({p:q(p),n:n.map(x=>-x),uv:[p[0],p[2]]}))})),()=>n.map(x=>-x)));
  }
  let run=20;
  for(const [a,b] of mainEdges(list)){
    const na=normalAt(a),nb=normalAt(b),l=length(minus(b,a)),q=[[add(a,na,-BELOW),0,0],[add(b,nb,-BELOW),l,0],[add(b,nb,-thick),l,thick],[add(a,na,-thick),0,thick]],n=unit(cross(minus(b,a),na)),way=dot(n,minus(mix(a,b,.5),centre))<0?n.map(x=>-x):n;
    out.push(...facing([[0,1,2],[0,2,3]].map(f=>({object,texture:null,colour:EDGE,corners:f.map(k=>({p:q[k][0],n:way,uv:[run+q[k][1],q[k][2]]}))})),()=>way));run+=l+.01;
  }
  return out;
}
/** The space behind a cover: walls straight in from its edge, and a flat floor. Returns also a frame on the floor. */
function box(object,list,depth){
  const n=unit(list.flatMap(t=>t.corners.map(c=>c.n)).reduce((s,v)=>add(s,v,1),[0,0,0])),centre=list.map(middle).reduce((s,p)=>add(s,p,1/list.length),[0,0,0]);
  const deepest=Math.min(...list.flatMap(t=>t.corners.map(c=>dot(c.p,n))))-depth,down=p=>add(p,n,deepest-dot(p,n)),out=[];
  const u=unit(add([1,0,0],n,-n[0])),v=cross(n,u),flat=p=>[dot(p,u),dot(p,v)];
  out.push(...list.map(t=>({object,texture:null,colour:PRIMER,corners:t.corners.map(c=>({p:down(c.p),n,uv:flat(c.p)}))})));
  let run=40;
  for(const [a,b] of mainEdges(list)){
    const l=length(minus(b,a)),q=[[a,0,0],[b,l,0],[down(b),l,depth],[down(a),0,depth]],m=unit(cross(minus(b,a),n)),way=dot(m,minus(centre,a))<0?m.map(x=>-x):m;
    out.push(...facing([[0,1,2],[0,2,3]].map(f=>({object,texture:null,colour:PRIMER,corners:f.map(k=>({p:q[k][0],n:way,uv:[run+q[k][1],q[k][2]]}))})),()=>way));run+=l+.01;
  }
  const o=down(centre);
  return {faces:out,at:(x,z,h=0)=>add(add(add(o,u,x),v,z),n,h)};
}

/** Small things on the floor of such a space; at(x, z, h) as from box(). */
const tools=(object,at)=>{
  const stick=(paint,x,z,h0,h1,radii,sides=14)=>rod(object,paint,at(x,z,h0),at(x,z,h1),radii,sides);
  const block=(paint,[x0,x1],[z0,z1],[h0,h1])=>solid(object,paint,[h0,h1].map(h=>[at(x0,z0,h),at(x1,z0,h),at(x1,z1,h),at(x0,z1,h)]));
  /** Coupling with a flange and bolts, closed by a cap with a grip. */
  const port=(x,z,r,h,cap=CAST,sides=18)=>{
    const out=[...stick(STEEL,x,z,0,h,[[0,r*1.5],[.22,r*1.5],[.23,r*1.08],[1,r*1.08]],sides),...stick(cap,x,z,h-.004,h+.012,[[0,r*1.16],[.7,r*1.16],[1,r*1.06]],sides),...block(cap,[x-r*.8,x+r*.8],[z-r*.1,z+r*.1],[h+.010,h+.024])];
    for(let k=0;k<6;k++){const f=k/6*2*Math.PI;out.push(...stick(CAST,x+Math.cos(f)*r*1.31,z+Math.sin(f)*r*1.31,h*.2,h*.22+.006,[[0,r*.1+.002],[1,r*.1+.002]],6));}
    return out;
  };
  const gauge=(x,z,r,h)=>[...stick(CAST,x,z,0,h,[[0,r],[1,r]]),...stick(WHITE,x,z,h-.001,h+.001,[[0,r*.86],[1,r*.86]]),...block(DARK,[x-.0015,x+r*.7],[z-.0015,z+.0015],[h+.001,h+.003])];
  const line=(paint,size,points,sides=6)=>pipe(object,paint,points.map(p=>at(...p)),size,sides,.05);
  return {stick,block,port,gauge,line};
};
const BEHIND={
  fuelPanel:({block,stick})=>[
    ...block(PLATE,[-.165,.165],[-.112,.112],[.012,.022]),
    ...[-.105,0,.105].flatMap(x=>[...block(GLASS,[x-.040,x+.040],[.045,.085],[.022,.025]),...block(WHITE,[x-.030,x+.030],[.033,.038],[.022,.0228]),
      ...stick(STEEL,x,-.01,.022,.046,[[0,.009],[.4,.009],[.45,.0045],[1,.0045]],8),...stick(LAMP,x+.028,-.01,.022,.027,[[0,.006],[1,.005]],8)]),
    ...block(GLASS,[-.145,-.055],[-.085,-.050],[.022,.025]),...stick(STEEL,-.02,-.068,.022,.044,[[0,.010],[.4,.010],[.45,.005],[1,.005]],8),...stick(DARK,.04,-.068,.022,.040,[[0,.014],[1,.012]],12),
      ...stick(RED,.11,-.068,.022,.030,[[0,.013],[1,.011]],12),
    ...[[-.155,-.1],[.155,-.1],[-.155,.1],[.155,.1]].flatMap(([x,z])=>stick(STEEL,x,z,.022,.025,[[0,.005],[1,.004]],6))],
  fuelPort:({port,line,block,stick})=>[...port(.015,0,.047,.060,CAST,20),...[0,1,2].flatMap(k=>{const f=k/3*2*Math.PI+.4;return stick(STEEL,.015+Math.cos(f)*.058,Math.sin(f)*.058,.03,.056,[[0,.009],[1,.009]],8);}),
    ...line(STEEL,.003,[[.06,.03,.066],[.085,.05,.05],[.09,.075,.02],[.085,.085,0]],5),...block(YELLOW,[-.105,-.06],[-.09,-.02],[0,.002])],
  airLow:({stick,block})=>[...stick(CAST,0,0,0,.075,[[0,.135],[.18,.135],[.19,.112],[.9,.112],[.92,.118],[1,.118]],28),...stick(DARK,0,0,.0755,.077,[[0,.1015],[1,.1015]],28),...block(STEEL,[-.1,.1],[-.004,.004],[.076,.086]),
    ...[-1,1].flatMap(k=>block(CAST,[-.07,.07],[k*.05-.003,k*.05+.003],[.076,.081]))],
  airHigh:({port,block})=>[...port(0,0,.038,.055),...block(RED,[-.08,-.055],[-.07,.07],[0,.002])],
  water:({port,stick,block,line})=>[...port(-.09,.02,.0125,.045,BLUE,12),...port(-.02,.02,.0125,.045,CAST,12),...stick(CAST,.075,.02,0,.030,[[0,.022],[1,.020]],12),...block(BLUE,[.045,.125],[.013,.027],[.030,.042]),
    ...block(WHITE,[-.13,.02],[-.095,-.065],[0,.002]),...line(STEEL,.006,[[-.09,.09,.02],[0,.10,.022],[.10,.09,.02]])],
  toilet:({port,stick,block,line})=>[...port(-.075,0,.052,.060,CAST,20),...port(.075,.055,.014,.045,CAST,12),...stick(CAST,.10,-.055,0,.030,[[0,.024],[1,.022]],12),...block(RED,[.065,.150],[-.062,-.048],[.030,.042]),
    ...line(CAST,.012,[[.0,.11,.02],[.06,.115,.025],[.14,.105,.02]],8)],
  oxygen:({port,gauge,block})=>[...port(-.045,0,.010,.034,BRASS,12),...gauge(.035,0,.026,.022),...block(GREEN,[-.08,.08],[-.062,-.046],[0,.002])]
};
const hydraulic=(paint,pump)=>({port,gauge,stick,block,line})=>[
  ...port(-.155,.02,.020,.050,paint,14),...port(-.085,.02,.0145,.050,paint,14),...port(-.030,.045,.009,.036,CAST,10),...gauge(.045,.03,.030,.026),...block(paint,[-.19,-.05],[-.085,-.068],[0,.002]),
  ...line(STEEL,.006,[[-.19,.085,.02],[-.08,.095,.022],[.06,.09,.02],[.19,.08,.02]]),...line(STEEL,.005,[[-.19,-.045,.015],[-.02,-.05,.018],[.10,-.045,.018],[.19,-.055,.015]]),
  ...(pump?[...stick(CAST,.135,.02,0,.05,[[0,.030],[1,.028]],12),...block(STEEL,[.05,.20],[.012,.028],[.050,.062]),...block(RED,[.17,.205],[.008,.032],[.046,.066])]:[...stick(CAST,.135,.015,0,.055,[[0,.036],[.8,.036],[1,.026]],14)])
];
Object.assign(BEHIND,{hydGreen:hydraulic(GREEN),hydYellow:hydraulic(YELLOW,true),hydBlue:hydraulic(BLUE)});

/** The APU between its fire walls. */
function apuBay(edges){
  const o="BayApu",[x0,x1]=HATCHES.apuL.x,wide=.5,top=1.0,out=[],run=(paint,size,points,sides=6)=>out.push(...pipe(o,paint,points,size,sides,.08)),along=(paint,y,z,from,to,radii,sides=20)=>out.push(...rod(o,paint,[from,y,z],[to,y,z],radii,sides));
  // Walls go straight up from the edge of the opening: the skin itself is uneven.
  const up=p=>[p[0],top,p[2]];let at=60;
  for(const [a,b] of edges){
    if(Math.abs(a[2])<.01&&Math.abs(b[2])<.01)continue; // where the two doors meet
    const l=length(minus(b,a)),way=Math.abs(b[0]-a[0])<Math.abs(b[2]-a[2])?[a[0]<(x0+x1)/2?1:-1,0,0]:[0,0,-Math.sign(a[2])];
    out.push(...facing(loft(o,Math.abs(way[0])?CAST:PRIMER,[[a,up(a)],[b,up(b)]],{from:at}),()=>way));at+=l+.01;
  }
  out.push(...facing(loft(o,PRIMER,[x0,x1].map(x=>[[x,top,-wide],[x,top,wide]])),()=>[0,-1,0]));
  const y=.56;
  along(CAST,y,0,32.80,33.06,[[0,.13],[.05,.19],[.95,.20],[1,.17]],16);                                    // gearbox
  along(CAST,y,0,33.05,33.34,[[0,.17],[.1,.225],[.85,.225],[1,.18]],24);                                     // plenum, fed by the intake flap
  along(STEEL,y,0,33.33,33.62,[[0,.17],[.08,.205],[.10,.215],[.16,.215],[.18,.20],[.9,.195],[1,.16]],24);     // combustor
  along(HOT,y,0,33.61,34.09,[[0,.16],[.1,.165],[.12,.18],[.2,.18],[.22,.15],[1,.135]],24);                   // turbine and exhaust
  along(CAST,y-.20,.13,32.72,32.98,[[0,.05],[.1,.075],[.8,.078],[.82,.09],[1,.09]],16);                      // generator
  along(CAST,y-.21,-.12,32.74,32.95,[[0,.04],[.1,.055],[.8,.055],[.82,.068],[1,.068]],14);                   // starter
  along(CAST,y-.19,-.02,33.02,33.24,[[0,.05],[.1,.07],[.9,.07],[1,.05]],14);                                 // oil tank
  out.push(...rod(o,BRASS,[33.12,y-.27,-.02],[33.12,y-.245,-.02],[[0,.018],[1,.022]],10));
  out.push(...solid(o,CAST,[32.70,33.0].map(x=>circle([x,.62,.36],[1,0,0],.05,10))));
  along(RED,.44,-.38,32.86,33.14,[[0,.03],[.12,.075],[.88,.075],[1,.03]],16);                                // fire bottle
  for(const [a,b] of [[[33.0,y+.1,.18],[32.9,top,.42]],[[33.0,y+.1,-.18],[32.9,top,-.42]],[[33.1,y+.1,.2],[33.35,top,.45]],[[33.1,y+.1,-.2],[33.35,top,-.45]],[[33.58,y+.08,.18],[33.7,top,.42]],
    [[33.58,y+.08,-.18],[33.7,top,-.42]],[[32.84,y+.14,0],[32.72,top,0]]])out.push(...rod(o,STEEL,a,b,[[0,.022],[.08,.012],[.92,.012],[1,.022]],8));
  run(PALE,.034,[[33.30,y+.05,.22],[33.22,y-.04,.30],[33.0,y-.02,.36],[32.67,y,.40]],10);                     // bleed air
  run(STEEL,.010,[[32.68,.30,-.22],[32.95,.24,-.24],[33.25,.32,-.22],[33.42,.38,-.12]]);run(STEEL,.008,[[33.40,.37,.12],[33.45,.40,.17],[33.46,.56,.215],[33.45,.72,.14]]);
  run(WIRE,.012,[[32.68,.36,.02],[32.85,.30,-.02],[33.05,.29,.10],[33.3,.33,.12],[33.6,.40,.12],[33.7,.42,.04]]);run(WIRE,.008,[[32.74,.36,.13],[32.70,.44,.24],[32.72,.6,.30]]);run(WIRE,.008,[[33.0,.44,-.38],[33.12,.36,-.30],[33.2,.35,-.18]]);
  return out;
}
/** Bulkhead and weather radar behind the radome; `rim`: the edges of the skin at the joint. */
function radarBay(rim){
  const o="BayRadome",x=RADOME.x,y=(RADOME.top+RADOME.bottom)/2,out=[],run=(paint,size,points)=>out.push(...pipe(o,paint,points,size,6,.08));
  const wall=rim.map(([a,b])=>({object:o,texture:null,colour:PRIMER,corners:[[x+.03,y,0],a,b].map((p,k)=>({p:k?add(p,unit([0,y-p[1],-p[2]]),.004):p,n:[-1,0,0],uv:[p[2],p[1]]}))}));
  out.push(...facing(wall,()=>[-1,0,0]));
  for(const z of [-.45,-.15,.15,.45])out.push(...solid(o,PRIMER,[-.62,.62].map(h=>[[x+.03,-.018],[x-.03,-.018],[x-.03,.018],[x+.03,.018]].map(([a,d])=>[a,y+h*Math.sqrt(1-(z/.95)**2),z+d])),{}));
  const c=[-1.70,y+.02,0],way=unit([-1,.08,0]),face=(r,d)=>circle(add(c,way,d),way,r,32);
  out.push(...solid(o,WHITE,[face(.355,-.018),face(.365,-.012),face(.365,.004),face(.355,.010)]));
  // Rows of slots on the plate.
  const side=[0,0,1],up=cross(way,side).map(v=>v*Math.sign(cross(way,side)[1]));
  for(let k=-7;k<=7;k++){const h=k*.044,w=Math.sqrt(Math.max(0,.335**2-h*h));if(w>.05)out.push(...solid(o,PLATE,[-w,w].map(z=>[[-.003,.008],[-.003,.0125],[.003,.0125],[.003,.008]].map(([d,e])=>add(add(add(c,up,h+d),way,e),side,z)))));}
  out.push(...rod(o,CAST,add(c,way,-.018),[-1.50,y+.02,0],[[0,.10],[.3,.10],[.32,.055],[1,.055]],16),...solid(o,CAST,[-.11,.11].map(z=>[[-1.55,-.10],[-1.55,.14],[-1.29,.17],[-1.29,-.13]].map(([a,h])=>[a,y+h,z]))));
  out.push(...solid(o,WHITE,[-.32,.32].map(z=>[[-1.52,-.47],[-1.52,-.43],[-1.44,-.43],[-1.44,-.47]].map(([a,h])=>[a,y+h,z]))),...[-.2,.2].flatMap(z=>rod(o,CAST,[-1.46,y-.45,z],[-1.29,y-.42,z],[[0,.014],[1,.014]],8)));
  run(WIRE,.010,[[-1.48,y+.08,.09],[-1.42,y+.20,.16],[-1.34,y+.30,.26],[-1.30,y+.34,.34]]);run(WIRE,.008,[[-1.46,y-.44,.05],[-1.38,y-.36,.08],[-1.30,y-.30,.08]]);
  return out;
}

/** The upstream triangles with the covers as objects of their own, and everything behind them. */
export function cutHatches(triangles){
  const extra=[],apu=[];let list=triangles;
  // The radome first: everything of the skin in front of the joint.
  const nose=t=>t.object==="Fuselage"&&t.corners.some(c=>c.p[0]<RADOME.x);
  list=list.flatMap(t=>{if(!nose(t))return [t];const [front,rear]=split([t],p=>p[0]-RADOME.x);return [...front.map(q=>({...q,object:"Radome"})),...rear];});
  const cap=list.filter(t=>t.object==="Radome"),rim=outline(cap).filter(e=>e.every(p=>Math.abs(p[0]-RADOME.x)<1e-6));
  if(rim.length<20)throw new Error("No joint at the radome");
  extra.push(...innerSide("Radome.Inner",cap,.018,SHELL),...seals(cap,e=>e.every(p=>Math.abs(p[0]-RADOME.x)<1e-6)&&"Fuselage"),...radarBay(rim));
  // Around the front doors of the nose gear, or its lamps shine through the joints at night. The left one carries the one
  // between them. None behind them: that edge lies free while the gear is down.
  const along=([a,b])=>Math.abs(b[0]-a[0])>Math.abs(b[2]-a[2]);
  for(const side of ["L","R"])extra.push(...seals(list.filter(t=>t.object==="NLGForewardDoor"+side),e=>
    e.every(p=>Math.abs(p[2])<.012)?side==="L"&&"NLGForewardDoorL":(e.every(p=>p[0]<.7)||along(e)&&e.every(p=>Math.abs(p[2])>.3))&&"Fuselage",DEEPER));
  // Upstream their inner sides end level with the skin there, and the two flicker through each other. They go behind the seal.
  const joint=c=>Math.abs(c.p[2])<.003?{...c,p:add(c.p,[0,1,0],.006)}:c;
  list=list.map(t=>/^NLGForewardDoor[LR]\.Inner$/.test(t.object)?{...t,corners:t.corners.map(joint)}:t);
  for(const [id,{x,z,hinge,depth,on}] of Object.entries(HATCHES)){
    const [[,y0],[,y1]]=hinge,low=Math.min(y0,y1)-.35,high=Math.max(y0,y1)+.35;
    const across=(t,k,from,to)=>Math.min(...t.corners.map(q=>q.p[k]))<to&&Math.max(...t.corners.map(q=>q.p[k]))>from;
    const near=t=>t.object===on&&across(t,0,...x)&&across(t,1,low-1,high)&&across(t,2,...z);
    const planes=[p=>p[0]-x[0],p=>x[1]-p[0],p=>p[2]-z[0],p=>z[1]-p[2]],patch=[];
    list=list.flatMap(t=>{
      if(!near(t))return [t];
      const rest=[];let own=[t];for(const side of planes){const [out,inside]=split(own,side);rest.push(...out);own=inside;}
      const c=own.length&&middle(own[0]);if(!own.length||c[1]<low||c[1]>high)return [t];
      own=own.map(q=>({...q,object:hatchId(id)}));patch.push(...own);return [...rest,...own];
    });
    // Where the two doors of the APU meet, the left one carries it.
    extra.push(...seals(patch,e=>depth||e.some(p=>Math.abs(p[2])>.01)?on:id==="apuL"&&hatchId(id),depth?undefined:DEEPER));
    const corners=patch.flatMap(t=>t.corners.map(c=>c.p));
    for(const h of hinge){const off=Math.min(...corners.map(p=>length(minus(p,h))));if(!(off<.012))throw new Error(id+": no corner of the cover at its hinge, nearest "+off.toFixed(3)+" m");}
    extra.push(...innerSide(hatchId(id)+".Inner",patch.filter(t=>t.corners.every(c=>c.n[1]<-.3)),depth?.010:.02,PRIMER));
    if(!depth)apu.push(...mainEdges(patch));
    if(depth){const {faces,at}=box(bayId(id),patch.filter(t=>t.corners.every(c=>c.n[1]<-.3)),depth);extra.push(...faces,...BEHIND[id](tools(bayId(id),at)));}
  }
  return [...mend(list,triangles),...extra,...apuBay(apu)];
}
