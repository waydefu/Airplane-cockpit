import {panesOf,INSIDE,PANES} from "../glass/src/cockpit-glass-logic.mjs";import fs from "node:fs";
const t=JSON.parse(fs.readFileSync("../glasspix/panes.json")).flat().map(c=>c.q);
export const P=panesOf(t);const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const inPane=(i,q)=>Math.min(...P[i].edges.map(e=>dot(e,q)+e[3]));
export const inGlass=q0=>{const q=[q0[0],q0[1],Math.abs(q0[2])];let b=-9,p=0;for(let i=0;i<3;i++){const e=inPane(i,q)-2*Math.max(Math.abs(dot(P[i].normal,q)-P[i].distance)-.05,0);if(e>b){b=e;p=i;}}return [b,p];};
export function wayOut(p,d){let t=9,side=false;for(let i=0;i<6;i++){const w=[...P[i%3].normal];if(i>=3)w[2]*=-1;const k=dot(w,d),s=(P[i%3].distance-dot(w,p))/k;if(k>1e-4&&s>.01&&s<t){t=s;side=true;}}
 for(const [n,D] of INSIDE.planes){const k=dot(n,d),s=(D-dot(n,p))/k;if(k>1e-4&&s>0&&s<t){t=s;side=false;}}return [t,side];}
const {shield,panel}=INSIDE;
export function hit(p,d){let [t,side]=wayOut(p,d),w=side?"side":"wall";const t0=t;
 let s=(shield.from+shield.rise*p[0]-p[1])/(d[1]-shield.rise*d[0]);if(s>0&&s<t&&p[0]+d[0]*s<shield.end){t=s;w="shield";}
 s=(panel-p[0])/d[0];if(d[0]<0&&s>0&&s<t){t=s;w="panel";}
 const at=p.map((x,i)=>x+d[i]*t);return {w,at,shieldY:shield.from+shield.rise*at[0],far:p.map((x,i)=>x+d[i]*t0),side};}
const u=a=>{const l=Math.hypot(...a);return a.map(x=>x/l);};
// points over each visible pane from a camera
const cams={aft:[4.2,1.6,-5.5],engine:[4.5,-2.2,11.5],terminal:[2,3,-27],sideabeam:[0,.6,8],fl:[-14,-1.2,13],aft2:[3,1.2,9]};
for(const [n,c] of Object.entries(cams)){const cnt={};let ph=0,phGlass=0,tot=0;
 for(const s of [1,-1])for(let i=0;i<3;i++){const nn=[P[i].normal[0],P[i].normal[1],P[i].normal[2]*s];if(dot(nn,c)-P[i].distance<=0)continue;
  const e1=u([-nn[2],0,nn[0]]),e2=[nn[1]*e1[2]-nn[2]*e1[1],nn[2]*e1[0]-nn[0]*e1[2],nn[0]*e1[1]-nn[1]*e1[0]],m=[P[i].middle[0],P[i].middle[1],P[i].middle[2]*s];
  for(let a=-.8;a<.8;a+=.02)for(let b=-.8;b<.8;b+=.02){const p=m.map((x,k)=>x+e1[k]*a+e2[k]*b);if(inPane(i,[p[0],p[1],Math.abs(p[2])])<.014)continue;const d=u(p.map((x,k)=>x-c[k]));tot++;const h=hit(p,d);cnt[h.w]=(cnt[h.w]||0)+1;if(h.w==="panel"&&h.at[1]>h.shieldY){ph++;if(h.side&&inGlass(h.far)[0]>.02)phGlass++;}}}
 console.log(n,tot,JSON.stringify(cnt),"phantom panel above shield",(ph/tot*100).toFixed(1)+"%","of which hide an opposite window",(phGlass/tot*100).toFixed(1)+"%");}
