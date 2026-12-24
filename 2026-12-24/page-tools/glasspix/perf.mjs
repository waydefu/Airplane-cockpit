import {stage} from "./stage-8128.mjs";const kit=await import("../glass/tests/aircraft-kit.mjs");
const st=await stage({width:1280,height:720,state:kit.withBothEngines(),time:13,weather:"clear",settle:14});
for(const [n,p,t,fov] of [["glass fills it",[-1.6,1.0,-2.2],[-.1,.62,-.9],34],["close",[-5.2,.9,-3.2],[-.2,.85,-.2],34],["left front view",[-14,-1.2,13],[6,-1.2,0],50]]){
 const r=await st.page.evaluate(async({p,t,fov})=>{const {out,r,cam,draw}=film.three,gl=r.getContext(),px=new Uint8Array(4);let g;out.scene.traverse(o=>{if(o.name==="aircraft:glass")g=o;});
  const a=g.material,b=a.clone();b.uniforms=a.uniforms;b.fragmentShader=a.fragmentShader.replace("if(vLamp==13)c=","if(vLamp==99)c=");b.needsUpdate=true;
  await film.frame({p,t,fov});const once=m=>{g.material=m;const s=performance.now();draw();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);return performance.now()-s;};
  once(a);once(b);const x=[[],[]];for(let i=0;i<24;i++){x[i%2].push(once(i%2?a:b));}g.material=a;x.forEach(l=>l.sort((q,w)=>q-w));
  r.info.autoReset=false;r.info.reset();draw();return {plain:x[0].slice(0,6),deck:x[1].slice(0,6),calls:r.info.render.calls,tri:r.info.render.triangles};},{p,t,fov});
 console.log(n,"plain",r.plain.map(x=>x.toFixed(0)).join(" "),"deck",r.deck.map(x=>x.toFixed(0)).join(" "),r.calls,r.tri);}
await st.frame({p:[-1.6,1.0,-2.2],t:[-.1,.62,-.9],fov:34},"fill.jpg");await st.close();
