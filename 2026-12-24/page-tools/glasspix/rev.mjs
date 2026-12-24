// rev.mjs PREFIX STAGE JOB...: job = weather-time
const [,,pre,which,...jobs]=process.argv,{stage}=await import(`./stage-${which}.mjs`),kit=await import("../glass/tests/aircraft-kit.mjs");const s=kit.withBothEngines();s.dome=1;
const C={aft:{p:[3,1.2,9],t:[0,.75,.6],fov:14},behind:{p:[4.2,1.6,-5.5],t:[0,.75,-.7],fov:18},front:{p:[-7.5,.6,-1.2],t:[-.2,.72,0],fov:20},head:{p:[-3.4,.95,-.3],t:[0,.68,-.1],fov:30},level:{p:[-3,.55,9],t:[.1,.65,.8],fov:14}};
const only=process.env.CAMS?.split(",")||Object.keys(C),J=jobs.map(j=>j.split("-"));
const st=await stage({width:960,height:540,state:s,time:+J[0][1],weather:J[0][0],settle:13});
st.page.on("console",m=>{if(/THREE\.WebGL/.test(m.text()))console.log("CONSOLE",m.text().slice(0,200));});
for(const [i,[w,t]] of J.entries()){if(i){await st.set({time:+t,weather:w});await st.wait(4);}for(const c of only)await st.frame(C[c],`${pre}-${w}-${t}-${c}.jpg`);}
if(process.env.UNITS)console.log("units",await st.page.evaluate(()=>{const g=film.three.r.getContext();return g.getParameter(g.MAX_TEXTURE_IMAGE_UNITS)}));
await st.close();
