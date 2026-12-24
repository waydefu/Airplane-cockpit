import {P,hit,inGlass} from "./port.mjs";import {INSIDE} from "../glass/src/cockpit-glass-logic.mjs";
const u=a=>{const l=Math.hypot(...a);return a.map(x=>x/l);},dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
for(const [n,c] of Object.entries({front:[-7.5,1.6,-1],outFront:[-23.5,-1.6,1.2],outFrontLeft:[-14,-1.2,13],eye:[-7,0,0],high:[-8,3,2]})){let tot=0,under=0;const by={};
 for(const s of [1,-1]){const i=0,N=[P[0].normal[0],P[0].normal[1],P[0].normal[2]*s];const e1=u([-N[2],0,N[0]]),e2=[N[1]*e1[2]-N[2]*e1[1],N[2]*e1[0]-N[0]*e1[2],N[0]*e1[1]-N[1]*e1[0]],m=[P[0].middle[0],P[0].middle[1],P[0].middle[2]*s];
 if(dot(N,c)-P[0].distance<=0)continue;
 for(let a=-.8;a<.8;a+=.01)for(let b=-.8;b<.8;b+=.01){const p=m.map((x,k)=>x+e1[k]*a+e2[k]*b),q=[p[0],p[1],Math.abs(p[2])];if(Math.min(...P[0].edges.map(e=>dot(e,q)+e[3]))<.014)continue;tot++;const d=u(p.map((x,k)=>x-c[k])),h=hit(p,d);if(p[1]<INSIDE.shield.from+INSIDE.shield.rise*p[0]){const k=h.w;by[k]=(by[k]||0)+1;under++;}}}
 console.log(n,"windshield below glareshield plane:",(under/tot*100).toFixed(1)+"%",JSON.stringify(by));}
