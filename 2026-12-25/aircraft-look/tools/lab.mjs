import {M,Earcut,folder,raw,R} from "./base.mjs";const {trace}=await import(R+"scripts/raytrace.mjs");import fs from "node:fs";
const eye=[-.4,.6,4.4],tg=[2.62,.3,1.95],U=a=>{const l=Math.hypot(...a);return a.map(v=>v/l);},X=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const f=U(tg.map((v,k)=>v-eye[k])),r=U(X(f,[0,1,0])),u=X(r,f),T=Math.tan(10*Math.PI/180),open={...M.POSES.closed,doors:{...M.POSES.closed.doors,L1:1}};
const names=new Map();for(const [n,list] of [["flat",raw()],["bent",M.loadModel(folder,Earcut).triangles]]){const b=M.posedBvh(list,open),h={},W=350,H=300,buf=Buffer.alloc(W*H*3),cnt={};let key;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const a=((950+x+.5)/2000*2-1)*T*2000/1280,c=(1-(150+y+.5)/1280*2)*T,d=U(f.map((v,k)=>v+r[k]*a+u[k]*c));const t=trace(b,...eye,...d,40,h);if(t){key??=Object.keys(h);const i=h.id??h.index??h.triangle;const q=list[i],id=q.object+"/"+q.colour.material;if(!names.has(id))names.set(id,names.size+1);const k=names.get(id);cnt[id]=(cnt[id]||0)+1;buf.set([k*83%256,k*151%256,k*47%200+30],(y*W+x)*3);}}
 console.log(n,key,cnt);fs.writeFileSync(process.env.S+"/lab-"+n+".rgb",buf);}
