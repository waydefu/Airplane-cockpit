import {P,hit,inGlass} from "./port.mjs";import * as L from "../glass/src/environment-logic.mjs";import fs from "node:fs";
const a=fs.readFileSync("mirror.rgba"),u=v=>{const l=Math.hypot(...v);return v.map(x=>x/l);},dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const alpha=d=>{if(d[1]<0)return 0;const el=Math.asin(d[1])*180/Math.PI;if(el>=16)return 0;const x=Math.floor(L.panoU(Math.atan2(-d[2],-d[0])*180/Math.PI)*2047),y=Math.min(127,Math.floor(el/16*128));return a[(y*2048+x)*4+3]/255;};
const cams={outFrontLeft:[-14,-1.2,13],outFrontLeft_near:[-6,-.4,6],walk_side_below:[-1,-1.5,6],outTerminal_near:[-2,-1,-9],side:[-.9,.9,-5.2],aft_low:[3,-1,8],level_left:[-3,.55,9],level_right_far:[-8,.3,-18],level_near:[-.5,.5,6],terminal_mid:[0,0,-20],fl_level:[-14,.3,13]};
for(const [n,c] of Object.entries(cams)){let tot=0,thru=0,refl=0;
 for(const s of [1,-1])for(let i=0;i<3;i++){const N=[P[i].normal[0],P[i].normal[1],P[i].normal[2]*s];if(dot(N,c)-P[i].distance<=0)continue;
  const e1=u([-N[2],0,N[0]]),e2=[N[1]*e1[2]-N[2]*e1[1],N[2]*e1[0]-N[0]*e1[2],N[0]*e1[1]-N[1]*e1[0]],m=[P[i].middle[0],P[i].middle[1],P[i].middle[2]*s];
  for(let x=-.8;x<.8;x+=.02)for(let y=-.8;y<.8;y+=.02){const p=m.map((q,k)=>q+e1[k]*x+e2[k]*y),q=[p[0],p[1],Math.abs(p[2])];if(Math.min(...P[i].edges.map(e=>dot(e,q)+e[3]))<.014)continue;tot++;
   const d=u(p.map((q,k)=>q-c[k])),h=hit(p,d);if(h.w==="side"&&inGlass(h.at)[0]>.01&&alpha(d)>.5)thru++;const k=2*dot(d,N),r=d.map((q,j)=>q-k*N[j]);if(alpha(r)>.5)refl++;}}
 console.log(n,"pixels of glass",tot,"skyline seen through opposite window",(thru/tot*100).toFixed(1)+"%","skyline mirrored",(refl/tot*100).toFixed(1)+"%");}
