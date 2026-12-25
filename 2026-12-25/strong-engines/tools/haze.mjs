// node haze.mjs TAG url places.. : same cameras, day and night
const [tag,url,only,tier="medium"]=process.argv.slice(2);process.env.REEL_URL=url;const {reel}=await import("./reel.mjs");import fs from "node:fs";
const CAM={apu:{p:[43,1.9,14],t:[35.5,2.2,0],fov:36},side:{p:[18.5,-1.9,17],t:[18.5,-2,5.9],fov:44},rear:{p:[42,-1.4,10.5],t:[13.5,-1.9,5.9],fov:20},wide:{p:[34,0,24],t:[17,-1,2],fov:42}};
const SHOTS={stand:["coupling:12",["apu"]],push:["uncoupling:50",["side","rear"]],taxi:["taxi",["side","rear"]],roll:["roll100",["side","rear","wide"]]};
const [place,cams]=SHOTS[only],r=await reel({width:1280,height:720,at:place,time:11,weather:"few",view:"outTail",tier,settle:60});
await r.run();await new Promise(q=>setTimeout(q,1500));
fs.mkdirSync(tag,{recursive:true});
for(const [when,time] of [["day",11],["night",21.5]]){await r.set({time});await new Promise(q=>setTimeout(q,6000));await r.hold();
 for(const c of cams){for(let i=0;i<14;i++)await r.frame({...CAM[c],frame:"ship"},null,40);await r.frame({...CAM[c],frame:"ship"},`${tag}/${only}-${c}-${when}.jpg`,40);
  console.log(tag,only,c,when,JSON.stringify(await r.p.evaluate(()=>{const o=film.stage;return o.haze||null;})),JSON.stringify(await r.where()));}
 await r.free();}
await r.close();
