// SPDX-License-Identifier: GPL-2.0-only
// What bare metal, rubber and small fittings look like: colour, roughness and metalness of parts for which the upstream
// pictures are of no use, because light and shade are painted into them. dress() hangs a `look` on each such triangle;
// livery.mjs takes its colour, surfaceOf() in model.mjs its finish. Colours after photographs, by eye (示意).
import {FAN} from "./engine.mjs";
import {piecesOf} from "./pieces.mjs";
import {cross,length,minus,split} from "./shapes.mjs";
import {wheelsOf} from "./tyres.mjs";

const clamp=x=>x<0?0:x>1?1:x,smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);},mix=(a,b,t)=>a+(b-a)*t;
const set=(out,c,k=1)=>{for(let i=0;i<3;i++)out[i]=c[i]*k;},blend=(out,c,t)=>{for(let i=0;i<3;i++)out[i]=mix(out[i],c[i],t);};
const middle=t=>[0,1,2].map(k=>(t.corners[0].p[k]+t.corners[1].p[k]+t.corners[2].p[k])/3);
const plain=(finish,colour)=>({finish,paint:(p,n,c,out)=>set(out,colour)});

// ---- engine pylon: bare metal in front and on top, behind it a heat shield above the hot exhaust, grey paint between
const PYLON={metal:FAN[0]+2.95,front:FAN[0]+3.15,rear:15.35,low:-1.42,high:-1.14}; // x of the joints; the upper edge of the shield rises aft
const shieldEdge=p=>p[1]-mix(PYLON.low,PYLON.high,(p[0]-PYLON.front)/(PYLON.rear-PYLON.front));
const joint=(d,aa)=>1-clamp((Math.abs(d)-.003+aa)/(2*aa));
const pylonLook=(zone,finish,colour)=>({finish,paint(p,n,c,out,texel){
  set(out,colour);const aa=texel*.7;
  if(zone==="shield"){
    // The lower edge has been hottest; faint plate joints across.
    const edge=smooth(.05,.42,-shieldEdge(p));blend(out,[104,82,62],.62*edge);
    let k=0;for(const x of [13.35,13.95,14.55])k=Math.max(k,joint(p[0]-x,aa));blend(out,[70,64,58],k*.55);
  }
  blend(out,[58,60,62],.7*Math.max(joint(p[0]-PYLON.metal,aa),zone==="shield"?joint(shieldEdge(p)+.009,aa):0));
}});
const PYLON_LOOK={metal:pylonLook("metal",[.36,.8],[172,175,178]),paint:pylonLook("paint",[.40,0],[152,157,163]),shield:pylonLook("shield",[.48,.7],[134,126,117])};

// ---- wheels
const TREAD=[46,46,48],SIDE=[33,33,35],BRAKE=plain([.65,.55],[74,68,62]),CHROME=plain([.10,1],[205,208,212]);
/** radius: of the tyre and of the rim, width of the tyre; dark: how much darker the rim is than upstream, more towards the middle. */
const WHEELS=[[/^MLGWheels/,{radius:.5842,rim:.27,width:.432,dark:.62,grooves:4}],[/^NLGWheels/,{radius:.381,rim:.215,width:.2235,dark:.92,grooves:3}]];
function wheelLooks({radius,rim,width,dark,grooves},[x,y,z],half){
  const place=p=>({r:Math.hypot(p[0]-x,p[1]-y),across:Math.abs(p[2]-z)-half}),tread=q=>q.r>radius*.925&&Math.abs(q.across)<width*.40;
  const rubber={paint(p,n,c,out,texel){
    const q=place(p),k=smooth(.915,.94,q.r/radius)*(1-smooth(width*.38,width*.43,Math.abs(q.across)));set(out,SIDE);
    // A fine step near the rim and where the shoulder begins.
    for(const at of [.60,.86])blend(out,[52,52,54],.5*joint(q.r-radius*at,texel*.7));
    blend(out,TREAD,k);
    if(k>.5)for(let i=0;i<grooves;i++)blend(out,[17,17,18],1-clamp((Math.abs(q.across-width*.62*((i+.5)/grooves-.5))-.005+texel*.6)/(1.2*texel)));
  }};
  const metal={finish:[.42,.45],paint(p,n,c,out){set(out,c,dark*mix(.55,1,clamp(place(p).r/rim)));}};
  const ground={...rubber,finish:[.90,0]},wall={...rubber,finish:[.65,0]};
  return t=>{const q=place(middle(t));return q.r>rim+.004?tread(q)?ground:wall:metal;};
}
const boxOf=list=>{const p=list.flatMap(t=>t.corners.map(c=>c.p)),low=[0,1,2].map(k=>p.reduce((s,q)=>Math.min(s,q[k]),1e9)),high=[0,1,2].map(k=>p.reduce((s,q)=>Math.max(s,q[k]),-1e9));return {low,high,at:low.map((x,k)=>(x+high[k])/2)};};

// ---- small things on the skin
/** Pitot probes: brown from their heating, darkest at the tip in front. */
const PROBE=at=>({finish:[.46,.35],paint(p,n,c,out){set(out,[116,84,62]);blend(out,[74,48,34],smooth(at[0]+.02,at[0]-.07,p[0]));blend(out,[74,72,84],.45*smooth(.03,0,Math.abs(p[0]-at[0]-.03)));}});
const PROBES={low:[.48,-1.62,1.18],high:[.82,-1.12,1.55]};
const VANE=plain([.35,.95],[178,180,183]),BEACON=plain([.12,0],[178,20,16]);

// ---- the cone behind the tail: bare metal around the outlet of the APU; livery.mjs has its colour
/** Where it begins, metres aft, and how high it reaches: above it is the fin. */
export const CONE=Object.freeze({x:34.25,top:2.4});
const CONE_LOOK={finish:[.44,.7]},behind=p=>p[0]-CONE.x;

/** Cuts pylons and tail where their finish changes. */
export const cutFinishes=triangles=>triangles.flatMap(t=>{
  if(t.object==="Fuselage")return t.texture&&t.corners.every(c=>c.p[1]<CONE.top)?split([t],behind).flat():[t];
  if(!/^Pylon/.test(t.object))return [t];
  const [front,rear]=split([t],p=>p[0]-PYLON.metal);return [...front,...split(rear,shieldEdge).flat()];
});
/** A pylon gets a place of its own on the sheets, seen from the side or from above: upstream, unlike faces of it share one. The
 *  upper edge of the shield runs along the rows of texels there, or it would show their steps. */
function unrolled(t){
  const [a,b,c]=t.corners.map(q=>q.p),n=cross(minus(b,a),minus(c,a)),side=Math.abs(n[2])>.5*length(n);
  return {...t,texture:null,corners:t.corners.map(q=>({...q,uv:side?[q.p[0],shieldEdge(q.p)+(n[2]>0?40:20)]:[q.p[0],q.p[2]+(n[1]>0?80:60)]}))};
}
/** Gives triangles their `look`: {finish: [roughness, metalness], paint(p, n, upstream colour, out, texel)}. */
export function dress(triangles){
  const wheels=new Map(),tubes=new Map(),of=test=>triangles.filter(t=>test.test(t.object));
  for(const [test,size] of WHEELS)for(const object of new Set(of(test).map(t=>t.object))){
    const {low,high,at}=boxOf(triangles.filter(t=>t.object===object));wheels.set(object,wheelLooks(size,at,(high[2]-low[2]-size.width)/2));
    tubes.set(object.replace("Wheels","SlidingTubeAxle"),at);
  }
  const probes=new Map(),near=t=>t.object==="Fuselage"&&t.corners.every(({p})=>p.every((x,k)=>(k===2?Math.abs(x):x)>PROBES.low[k]&&(k===2?Math.abs(x):x)<PROBES.high[k]));
  for(const {list,low,high} of piecesOf(triangles.filter(near)))if(length(minus(high,low))<.24&&list.length>=30){const look=PROBE(low.map((x,k)=>(x+high[k])/2));for(const t of list)probes.set(t,look);}
  const look=t=>{
    const name=t.object;
    if(wheels.has(name))return wheels.get(name)(t);
    if(wheelsOf(name))return wheels.get(wheelsOf(name))(t);
    if(tubes.has(name)){
      const [x,y,z]=tubes.get(name),p=middle(t),r=Math.hypot(p[0]-x,p[1]-y);
      if(p[1]>y+.10&&Math.abs(p[2]-z)<.095&&p[1]>y+(name[0]==="M"?.23:.14))return CHROME;
      return name[0]==="M"&&r<.30&&Math.abs(p[2]-z)>.16?BRAKE:null;
    }
    if(/^Pylon/.test(name)){const p=middle(t);return p[0]<PYLON.metal?PYLON_LOOK.metal:p[0]>PYLON.front&&shieldEdge(p)<0?PYLON_LOOK.shield:PYLON_LOOK.paint;}
    if(/^AOASensor/.test(name))return VANE;
    if(name==="Fuselage"&&t.colour.material==="glass.red")return BEACON;
    if(name==="Fuselage"&&t.texture&&t.corners.every(c=>behind(c.p)>-1e-6&&c.p[1]<CONE.top))return CONE_LOOK;
    return probes.get(t);
  };
  return triangles.map(t=>{const found=look(t);return found?{.../^Pylon/.test(t.object)?unrolled(t):t,look:found}:t;});
}
