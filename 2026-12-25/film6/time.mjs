import {reel} from "./reel.mjs";
const r=await reel({width:640,height:268,at:"lineUp",time:5.25});await r.hold();const q={p:[-34,-3.0,-2.4],t:[6,-0.4,0],fov:27};
for(let k=0;k<5;k++)await r.frame(q,null,40);const t=Date.now();for(let k=0;k<20;k++)await r.frame(q,"plan/t.jpg",40);console.log("s/frame",(Date.now()-t)/20000);await r.close();
