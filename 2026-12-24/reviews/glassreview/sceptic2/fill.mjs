// share of a phone picture that is glass, and mirror texels per pixel, for cameras a user can reach
const {panesOf}=await import(process.env.A320_WORK+"/glass/src/cockpit-glass-logic.mjs");const {clampOutside}=await import(process.env.A320_WORK+"/glass/src/outside-logic.mjs");const {outsideViews}=await import(process.env.A320_WORK+"/glass/src/views-outside.mjs");const L=await import(process.env.A320_WORK+"/glass/src/environment-logic.mjs");import fs from "node:fs";
const P=panesOf(JSON.parse(fs.readFileSync(process.env.A320_WORK+"/glasspix/panes.json")).flat().map(c=>c.q));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],sub=(a,b)=>a.map((x,i)=>x-b[i]),cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],u=a=>{const l=Math.hypot(...a);return a.map(x=>x/l);};
function look(name,p,t,fov,W,H){const f=u(sub(t,p)),r=u(cr(f,[0,1,0])),up=cr(r,f),k=Math.tan(fov*Math.PI/360),N=160;let n=0,tot=0,foot=[];
 const M=Math.round(N*W/H);for(let j=0;j<N;j++)for(let i=0;i<M;i++){tot++;const x=((i+.5)/M*2-1)*k*W/H,y=((j+.5)/N*2-1)*k,d=u(f.map((v,c)=>v+r[c]*x+up[c]*y));let best=1e9,hitp=null;
  for(const s of [1,-1])for(let a=0;a<3;a++){const nn=[P[a].normal[0],P[a].normal[1],P[a].normal[2]*s],q=dot(nn,d);if(q>=0)continue;const w=(P[a].distance-dot(nn,p))/q;if(w<0||w>best)continue;const h=p.map((v,c)=>v+d[c]*w),m=[h[0],h[1],h[2]*s];if(Math.min(...P[a].edges.map(e=>dot(e,m)+e[3]))<.014)continue;best=w;hitp={a,s,h,w,nn,q};}
  if(hitp){n++;const px=2*hitp.w*k/H/Math.max(.2,-hitp.q);const ang=px*(1/hitp.w+.26)*180/Math.PI;const R=d.map((v,c)=>v-2*hitp.q*hitp.nn[c]);const el=Math.asin(R[1])*57.3;if(el>0&&el<8)foot.push(ang*10);}}
 foot.sort((a,b)=>a-b);console.log(name,"glass",(n/tot*100).toFixed(1)+"%","mirrored below 8 deg",(foot.length/Math.max(1,n)*100).toFixed(0)+"% of it, median texels per pixel",foot.length?foot[foot.length>>1].toFixed(1):"-");}
for(const [W,H] of [[1700,785],[785,1700]]){
 for(const [id,v] of Object.entries(outsideViews)){let p=W<H&&v.tall?v.tall.p:v.p,t=W<H&&v.tall?v.tall.t:v.t;look(id+" "+W,p,t,v.f*(W<H?1.4:1),W,H);
  if(id==="outFront"||id==="outFrontLeft"||id==="outTerminal")for(const dir of [[-1,.25,.1],[-.6,.35,.7],[-.6,.3,-.7],[-.2,.3,1]]){const q=t.map((x,c)=>x+u(dir)[c]*v.orbit.min);clampOutside(q,[]);look("  nearest "+dir+" at "+q.map(x=>x.toFixed(1)),q,t,v.f,W,H);}}}
