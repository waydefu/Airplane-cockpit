import {stage} from "./stage-8128.mjs";const kit=await import("../glass/tests/aircraft-kit.mjs");const s=kit.withBothEngines();s.dome=1;
const st=await stage({width:1280,height:720,state:s,time:13,weather:"scattered",settle:14});
for(const time of [13,21]){await st.set({time});await st.wait(6);
for(const [n,p,t,fov] of [["glass fills it",[-1.6,1.0,-2.2],[-.1,.62,-.9],34],["close",[-5.2,.9,-3.2],[-.2,.85,-.2],34],["left front view",[-14,-1.2,13],[6,-1.2,0],50]]){
 const r=await st.page.evaluate(async({p,t,fov})=>{const {out,r,cam,draw}=film.three,gl=r.getContext(),px=new Uint8Array(4);let g;out.scene.traverse(o=>{if(o.name==="aircraft:glass")g=o;});
  const a=g.material,b=a.clone();b.uniforms=a.uniforms;b.fragmentShader=a.fragmentShader.replace(/if\(vLamp==\d+\)c=cockpitGlass/,"if(vLamp==99)c=cockpitGlass");if(b.fragmentShader===a.fragmentShader)throw Error("same");b.needsUpdate=true;
  await film.frame({p,t,fov});const once=m=>{g.material=m;const s=performance.now();draw();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);return performance.now()-s;};
  once(a);once(b);const x=[[],[]];for(let i=0;i<24;i++){x[i%2].push(once(i%2?a:b));}g.material=a;x.forEach(l=>l.sort((q,w)=>q-w));
  const c=()=>{r.info.autoReset=false;r.info.reset();draw();return r.info.render.calls+"/"+r.info.render.triangles;},ca=c();g.material=b;const cb=c();g.material=a;draw();
  const prog=r.properties?.get(a).currentProgram?.program;let samplers=[],vec=0;if(prog){for(let i=0;i<gl.getProgramParameter(prog,gl.ACTIVE_UNIFORMS);i++){const u=gl.getActiveUniform(prog,i);if([gl.SAMPLER_2D,gl.SAMPLER_2D_SHADOW,gl.SAMPLER_CUBE,gl.INT_SAMPLER_2D,gl.UNSIGNED_INT_SAMPLER_2D].includes(u.type))samplers.push(u.name);else vec+=u.size*(u.type===gl.FLOAT_MAT4?4:1);}}
  return {plain:x[0].slice(0,6),deck:x[1].slice(0,6),ca,cb,samplers,vec,max:gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS)};},{p,t,fov});
 console.log(time,n,"plain",r.plain.map(x=>x.toFixed(0)).join(" "),"deck",r.deck.map(x=>x.toFixed(0)).join(" "),r.ca,r.cb,r.samplers.length,r.samplers.join(),r.vec);}}
await st.close();
