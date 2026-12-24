// SPDX-License-Identifier: GPL-2.0-only
// Draws the edges of what opens in the skin: a dark gap around every door, hatch and cover, and the band around the exits
// for people that shows rescuers from outside where to open. Its width of 2 inches and that it must stand out from the
// paint are a rule (CS 25.811(f)); its colours are ours. Outlines come from the shapes themselves.
import {COWL,OIL_DOOR} from "../../src/access-parts.mjs";

const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x,smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const blend=(c,d,t)=>{for(let k=0;k<3;k++)c[k]+=(d[k]-c[k])*t;};
const BAND=.0508,GAP=[38,40,42],BAND_ON_LIGHT=[128,134,140],BAND_ON_DARK=[206,209,211],SCUFF=[126,124,120];
/** Overwing exits, Airbus Aircraft Characteristics 2-7-0: 0.51 by 1.02 m. `down`: how far the window lies above the middle, from the upstream picture. */
const EXIT={width:.51,height:1.02,round:.10,down:.065};

/** Edges that belong to one triangle only: [a, b] in metres. */
export function outline(triangles){
  const edges=new Map(),key=p=>p.map(x=>Math.round(x*500)).join();
  for(const t of triangles)for(let k=0;k<3;k++){
    const a=t.corners[k].p,b=t.corners[(k+1)%3].p,id=[key(a),key(b)].sort().join("|");
    edges.set(id,edges.has(id)?null:[a,b]);
  }
  return [...edges.values()].filter(Boolean);
}
export function distanceTo(segments,p){
  let best=1e9;
  for(const [a,b] of segments){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],t=clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy+(p[2]-a[2])*dz)/(dx*dx+dy*dy+dz*dz||1));
    best=Math.min(best,(p[0]-a[0]-dx*t)**2+(p[1]-a[1]-dy*t)**2+(p[2]-a[2]-dz*t)**2);
  }
  return Math.sqrt(best);
}
/** The edges as rings, the largest first: handles, stickers and holes on a door have small ones of their own. */
export function rings(edges){
  const key=p=>p.map(x=>Math.round(x*500)).join(),parent=new Map(),find=k=>{while(parent.get(k)!==k)k=parent.get(k);return k;};
  for(const [a,b] of edges){for(const p of [a,b])if(!parent.has(key(p)))parent.set(key(p),key(p));parent.set(find(key(a)),find(key(b)));}
  const found=new Map(),size=l=>{const v=l.flat();return [0,1,2].reduce((s,k)=>s+Math.max(...v.map(p=>p[k]))-Math.min(...v.map(p=>p[k])),0);};
  for(const e of edges){const k=find(key(e[0]));if(!found.has(k))found.set(k,[]);found.get(k).push(e);}
  return [...found.values()].sort((a,b)=>size(b)-size(a));
}
/** The edge of a cover itself, without those of small things that stand on it, such as a drain mast. */
export const mainEdges=list=>rings(outline(list))[0]??[];
const roundBox=(dx,dy,{width,height,round})=>{const x=Math.abs(dx)-width/2+round,y=Math.abs(dy)-height/2+round;return Math.hypot(Math.max(x,0),Math.max(y,0))+Math.min(Math.max(x,y),0)-round;};

const CABIN=/^Door[LR][14]$/,HATCH=/^(Cargo[123]|GPUServiceDoor|AvionicsVentDoor|RatDoor[LR]|ApuFlap|Radome|Hatch\w+)$/;
/** Returns seams(triangle, p, out, texel): paints over `out`. windows: those of findWindows(). */
export function createSeams(triangles,windows){
  const doors=[],byObject=new Map();
  for(const t of triangles)if(CABIN.test(t.object)||HATCH.test(t.object)){if(!byObject.has(t.object))byObject.set(t.object,[]);byObject.get(t.object).push(t);}
  for(const [id,list] of byObject){
    const edges=rings(outline(list))[0];if(!edges)continue; // a body that is closed all around shows its own gap
    const points=edges.flat(),low=[0,1,2].map(k=>Math.min(...points.map(p=>p[k]))),high=[0,1,2].map(k=>Math.max(...points.map(p=>p[k])));
    doors.push({id,edges,low,high,band:CABIN.test(id)});
  }
  const exits=windows.filter(w=>w.exit);
  const gap=(d,wide,aa)=>1-smooth(wide-aa,wide+aa,Math.abs(d));
  return (t,p,out,texel)=>{
    const aa=texel*.7,own=t.object,light=out[0]+out[1]+out[2]>390,tint=light?BAND_ON_LIGHT:BAND_ON_DARK;
    for(const {id,edges,low,high,band} of doors){
      if(p.some((x,k)=>x<low[k]-.2||x>high[k]+.2))continue;
      const d=distanceTo(edges,p),inside=own===id;
      if(band){
        if(!inside)blend(out,tint,(1-smooth(BAND-aa,BAND+aa,d))*.92);
        // Shoes and trolleys on the sill, hands around the handle.
        const below=low[1]-p[1];if(!inside&&below>0&&below<.12)blend(out,SCUFF,.28*(1-below/.12)*(.5+.5*Math.sin(p[0]*61)*Math.sin(p[0]*23+1)));
      }
      blend(out,GAP,gap(d,.0045,aa)*(inside?.75:.85));
    }
    if(own==="Fuselage")for(const w of exits){
      if(Math.abs(p[0]-w.x)>.5||p[2]*w.side<0)continue;
      const d=roundBox(p[0]-w.x,p[1]-w.y+EXIT.down,EXIT);if(d>.15||d<-.2&&Math.abs(d)>.2)continue;
      blend(out,tint,smooth(-aa,aa,d)*(1-smooth(BAND-aa,BAND+aa,d))*.92);blend(out,GAP,gap(d,.0035,aa)*.85);
    }
  };
}
/** Gaps on the nacelle, painted because the cut edges themselves are only seen when a cover is open. */
export function cowlSeams(t,p,out,texel){
  if(!/^(EngineLEAP[LR]|FanCowl\d[LR]|OilDoor\d|ReverserLDoorLEAP|ReverserRDoorLEAP)$/.test(t.object))return;
  const [,cy,cz]=COWL.centres[p[2]<0?1:0],y=p[1]-cy,z=p[2]-cz,r=Math.hypot(y,z);if(r<1.1)return;
  const aa=texel*.7,degrees=Math.atan2(z,y)*180/Math.PI,arc=a=>Math.abs((degrees-a)*Math.PI/180*r),line=d=>1-smooth(.0035-aa,.0035+aa,Math.abs(d));
  let k=Math.max(line(p[0]-COWL.front),line(p[0]-COWL.rear));
  if(p[0]>COWL.front&&p[0]<COWL.rear)k=Math.max(k,line(arc(COWL.hinge)),line(arc(-COWL.hinge)),line(arc(degrees<0?-180:180)));
  const {front,rear,top,bottom}=OIL_DOOR;
  if(p[0]>front-.01&&p[0]<rear+.01&&degrees<top+.4&&degrees>bottom-.4)k=Math.max(k,line(p[0]-front),line(p[0]-rear),line(arc(top)),line(arc(bottom)));
  blend(out,GAP,k*.8);
}
