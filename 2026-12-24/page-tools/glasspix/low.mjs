const [,,which]=process.argv,{stage}=await import(`./stage-${which}.mjs`),kit=await import("../glass/tests/aircraft-kit.mjs");const s=kit.withBothEngines();s.dome=1;
const st=await stage({width:1120,height:630,state:s,time:12,weather:"scattered",settle:20});
for(const [t,w] of [[12,"scattered"],[18.3,"scattered"],[12,"cloudy"],[21,"scattered"]]){await st.set({time:t,weather:w});await st.wait(6);await st.frame({p:[-5.2,.9,-3.2],t:[-.2,.85,-.2],fov:34},`q-${which}-${t}-${w}.jpg`);}
console.log(which,await st.page.evaluate(()=>{let v;film.three.out.scene.traverse(o=>{if(o.name==="aircraft:glass")v=o.material.uniforms.uPictured.value});return v+" err "+film.three.r.getContext().getError()}));await st.close();
