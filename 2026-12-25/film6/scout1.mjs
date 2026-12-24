import {reel} from "./reel.mjs";
const [,,name,at,time,weather,...poses]=process.argv,r=await reel({at,time:Number(time),weather});
await r.hold();
let i=0;for(const q of poses){const pose=JSON.parse(q);for(let k=0;k<3;k++)await r.frame(pose,null,40);await r.frame(pose,`plan/${name}-${i++}.jpg`,40);}
console.log(name,JSON.stringify(await r.where()));await r.close();
