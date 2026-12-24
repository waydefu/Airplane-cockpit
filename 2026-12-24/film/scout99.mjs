import {stage} from "./stage.mjs";import {blazing} from "./shots97.mjs";
const [,,tag,side,times]=process.argv,k=Number(side),T=times.split(",").map(Number),st=await stage({width:960,height:402,state:blazing(),time:T[0],weather:"scattered",crew:false,settle:12});
const at=(deg,r,up,tx,fov)=>({p:[-4-Math.cos(deg*Math.PI/180)*r,up,k*Math.sin(deg*Math.PI/180)*r],t:[tx,.5,0],fov});
const C={c30:at(30,16,-3.4,3,38),c45:at(45,17,-3.35,1,38),c58:at(58,18,-3.3,-1,38)};
for(const t of T){await st.set({time:t});await st.wait(6);for(const [n,c] of Object.entries(C)){await st.frame({...c,dt:.04},`sc98/${tag}-${t}-${n}.jpg`);}console.log(t);}
await st.close();
