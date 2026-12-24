// default outside views PREFIX PORT
const [,,pre,port]=process.argv,{stage}=await import(`./stage-${port}.mjs`),kit=await import("../glass/tests/aircraft-kit.mjs");const s=kit.withBothEngines();s.dome=1;
const st=await stage({width:1120,height:630,state:s,time:12,weather:"few",settle:15});
const V={fl:{p:[-14,-1.2,13],t:[6,-1.2,0],fov:50},fr:{p:[-23.5,-1.6,1.2],t:[8,-.6,0],fov:48},near:{p:[-8.5,1.2,6.5],t:[.5,.2,0],fov:40}};
for(const [t,w] of [[12,"few"],[12,"scattered"],[12,"cloudy"],[12,"rain"],[18.3,"scattered"],[5.3,"scattered"],[21,"scattered"]]){await st.set({time:t,weather:w});await st.wait(6);for(const c in V)await st.frame(V[c],`${pre}-${w}-${t}-${c}.jpg`);}
await st.close();
