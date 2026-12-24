// node scout.mjs JOB: one page, several places. Each stop: [name, at, seconds to run, poses...]
import {reel} from "./reel.mjs";import fs from "node:fs";
const jobs=JSON.parse(fs.readFileSync(process.argv[2])),r=await reel(jobs.page);
for(const s of jobs.stops){if(s.time!==undefined||s.weather)await r.set(s);if(s.at)await r.go(s.at);await r.p.waitForTimeout(s.wait||2500);await r.hold();
  if(s.run){await r.run();for(let k=0;k<s.run*10;k++)await r.frame(s.poses[0],null,100);}
  let i=0;for(const pose of s.poses){for(let k=0;k<3;k++)await r.frame(pose,null,30);await r.frame(pose,`plan/${s.name}-${i++}.jpg`,30);}
  console.log(s.name,JSON.stringify(await r.where()));await r.free();}
await r.close();
