import {stage} from "./stage.mjs";import {blazing} from "./shots97.mjs";import fs from "node:fs";
const [,,tag,times,weather="scattered"]=process.argv;fs.mkdirSync("sc98",{recursive:true});
const T=times.split(",").map(Number),st=await stage({width:960,height:402,state:blazing(),time:T[0],weather,crew:false,settle:12});
const C={low:{p:[-19,-3.42,-2.2],t:[6,.2,0],fov:34},left:{p:[-14.5,-3.3,9.5],t:[4,.4,-1.5],fov:38},right:{p:[-14.5,-3.3,-9.5],t:[4,.4,1.5],fov:38}};
for(const t of T){await st.set({time:t});await st.wait(6);for(const [k,c] of Object.entries(C)){await st.frame({...c,dt:.04},`sc98/${tag}-${t}-${k}.jpg`);}console.log(t);}
await st.close();
