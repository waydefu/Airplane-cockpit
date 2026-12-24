// the panes as clear holes: what mirrored() gives straight on must be the sky behind
import {stage} from "./stage.mjs";const kit=await import("../glass/tests/aircraft-kit.mjs");
const st=await stage({width:900,height:506,state:kit.withBothEngines(),time:13,weather:"scattered",settle:20});
st.page.on("console",m=>console.log("C",m.text().slice(0,600)));
const n=await st.page.evaluate(()=>{let k=0;film.three.out.scene.traverse(o=>{const m=o.material;if(o.name==="aircraft:glass"){const s=m.fragmentShader,t=s.replace(/if\(vLamp==\d+\)c=cockpitGlass\([^;]*;/,"if(vLamp>0&&vWorld.x<2.&&vWorld.x>-1.){skyBlur=0.;c=mirrored(-v,groundColor);dist=0.;}");if(t!==s)k++;m.fragmentShader=t;m.needsUpdate=true;}});return k;});console.log("patched",n);
const P={p:[-3.6,-1.9,-1.6],t:[-.1,.95,.1],fov:46},Q={p:[-3.2,-1.6,3.2],t:[-.1,1.1,.3],fov:46};
const jobs=(process.argv[2]||"clear-13,few-9,scattered-13,broken-17.8,cloudy-12,rain-12,fog-12,scattered-18.3,broken-5.3,scattered-21,clear-21").split(",");
for(const j of jobs){const [w,t]=j.split("-");await st.set({weather:w,time:+t});await st.wait(6);await st.frame(P,`see-${j}-a.jpg`);await st.frame(Q,`see-${j}-b.jpg`);
 console.log(j,JSON.stringify(await st.page.evaluate(()=>{const m=[];film.three.out.scene.traverse(o=>{if(o.name==="aircraft:glass")m.push(o.material.uniforms)});return {pic:m[0].uPictured.value,fade:m[0].uFade.value,err:film.three.r.getContext().getError()}})));}
// in the middle of a change
await st.set({weather:"broken",time:13});for(let i=0;i<40;i++){await st.wait(.4);const f=await st.page.evaluate(()=>{let v=0;film.three.out.scene.traverse(o=>{if(o.name==="aircraft:glass")v=o.material.uniforms.uFade.value});return v});if(f>.25&&f<.85){await st.frame(P,"see-fade-a.jpg");await st.frame(Q,"see-fade-b.jpg");console.log("fade",f);break;}}
await st.close();
