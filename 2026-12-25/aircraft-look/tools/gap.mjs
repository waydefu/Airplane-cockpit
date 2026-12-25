import {M,Earcut,folder,R} from "./base.mjs";const {HATCHES}=await import(R+"src/service-parts.mjs");
const l=M.loadModel(folder,Earcut).triangles.filter(t=>!(/^NLGForewardDoor[LR]$/.test(t.object)&&t.colour.material!=="rubber")&&(/^NLG|^Fuselage|Well/.test(t.object))&&t.corners.some(c=>c.p[0]<3));
const sub=(a,b)=>a.map((x,k)=>x-b[k]),cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],d=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],u=a=>{const n=Math.hypot(...a);return a.map(x=>x/n);};
const K=[[.8933,-2.0274],[1.0922,-2.0471],[1.9245,-2.1164],[2.0839,-2.1221],[2.3056,-2.1295]],row={};
for(const [ey,ez] of [[-2.7,1.6],[-2.7,-1.6],[-2.4,2.5],[-3.2,.6],[-2.9,-3],[-3.9,0]])for(let x=.92;x<2.28;x+=.02)for(const z of [-.0003,.0003,.001]){const i=K.findIndex(k=>k[0]>=x),A=K[i-1],B=K[i],y=A[1]+(B[1]-A[1])*(x-A[0])/(B[0]-A[0]);const eye=[.2,ey,ez],dir=u(sub([x,y,z],eye));let best=null;
 for(const t of l){const [a,b,c]=t.corners.map(q=>q.p),e=sub(b,a),g=sub(c,a),p=cr(dir,g),D=d(e,p);if(D<1e-12)continue;const o=sub(eye,a),m=d(o,p)/D;if(m<0||m>1)continue;const q=cr(o,e),v=d(dir,q)/D;if(v<0||m+v>1)continue;const h=d(g,q)/D;if(h>0&&(!best||h<best[0]))best=[h,t.object+"/"+t.colour.material];}
 const k=ey+","+ez+" "+(best?best[1]:"nothing");row[k]=(row[k]||0)+1;}
console.log(row);
